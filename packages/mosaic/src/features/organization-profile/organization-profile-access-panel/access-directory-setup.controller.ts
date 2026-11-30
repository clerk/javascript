import type { FormEvent } from 'react';

import { useForm } from '../../../components/form';
import { usePendingAction } from '../../../hooks/use-pending-action';
import type { ErrorDescription } from '../../../localization';
import { useErrorText, useMessages } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { DoneInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import type {
  AccessConnection,
  AccessDirectorySetupData,
  AccessProvider,
  ConnectionConfiguration,
  ConnectionTestResult,
} from './access.types';
import { isDirectoryConfigured, isServiceAccountFile, newConnection } from './access.utils';

export type DirectorySetupVisualStep =
  | 'provider'
  | 'configure'
  | 'instructions'
  | 'attributes'
  | 'test'
  | 'roles'
  | 'saved';

interface DirectorySetupContext {
  configured: AccessConnection | null;
  saved: AccessConnection | null;
  token: string;
  result: ConnectionTestResult | null;
  saveError: ErrorDescription | undefined;
  testError: ErrorDescription | undefined;
  configureDirectory: () => Promise<AccessConnection | undefined>;
  saveConnection: (id: string) => Promise<AccessConnection | undefined>;
  runTest: (id: string) => Promise<ConnectionTestResult | undefined>;
  onComplete: (connection: AccessConnection) => void;
}

type DirectorySetupEvent =
  | { type: 'SUBMIT'; valid: boolean; isGoogle: boolean }
  | { type: 'CONFIGURE'; valid: boolean }
  | { type: 'BACK' }
  | { type: 'RUN_TEST' }
  | { type: 'TOKEN_ROTATED'; token: string }
  | { type: 'RESET' };

const { createMachine, assign, fromPromise } = setup<DirectorySetupContext, DirectorySetupEvent>();

const initialContext: DirectorySetupContext = {
  configured: null,
  saved: null,
  token: '',
  result: null,
  saveError: undefined,
  testError: undefined,
  configureDirectory: () => Promise.resolve(undefined),
  saveConnection: () => Promise.resolve(undefined),
  runTest: () => Promise.resolve(undefined),
  onComplete: () => undefined,
};

const directorySetupMachine = createMachine({
  initial: 'provider',
  context: initialContext,
  states: {
    provider: {
      on: {
        RESET: {
          actions: assign(() => ({
            configured: null,
            saved: null,
            token: '',
            result: null,
            saveError: undefined,
            testError: undefined,
          })),
        },
        SUBMIT: {
          guard: (_, event) => event.type === 'SUBMIT' && event.valid,
          target: 'configure',
          actions: assign(() => ({ saveError: undefined, testError: undefined })),
        },
      },
    },
    configure: {
      on: {
        BACK: {
          guard: context => !context.configured,
          target: 'provider',
          actions: assign(() => ({ saveError: undefined, testError: undefined })),
        },
        CONFIGURE: {
          guard: (context, event) => !context.configured && event.type === 'CONFIGURE' && event.valid,
          target: 'configuring',
          actions: assign(() => ({ saveError: undefined })),
        },
        SUBMIT: [
          {
            guard: context => Boolean(context.configured),
            target: 'attributes',
            actions: assign(() => ({ saveError: undefined })),
          },
          {
            guard: (context, event) => !context.configured && event.type === 'SUBMIT' && event.isGoogle && event.valid,
            target: 'configuring',
            actions: assign(() => ({ saveError: undefined })),
          },
        ],
      },
    },
    configuring: {
      invoke: fromPromise(context => context.configureDirectory(), {
        onDone: [
          {
            guard: (_, event) => event.output?.configuration.provider === 'google',
            target: 'attributes',
            actions: assign<DoneInvokeEvent<AccessConnection | undefined>>((_, event) => ({
              configured: event.output ?? null,
              token: event.output?.token ?? '',
              saveError: undefined,
            })),
          },
          {
            target: 'instructions',
            actions: assign<DoneInvokeEvent<AccessConnection | undefined>>((_, event) => ({
              configured: event.output ?? null,
              token: event.output?.token ?? '',
              saveError: undefined,
            })),
          },
        ],
        onError: {
          target: 'configure',
          actions: assign((_, event) => ({ saveError: toLocalizableError(event.error) })),
        },
      }),
    },
    instructions: {
      on: {
        TOKEN_ROTATED: {
          actions: assign((_, event) => ({ token: event.token })),
        },
        SUBMIT: {
          target: 'attributes',
          actions: assign(() => ({ saveError: undefined })),
        },
      },
    },
    attributes: {
      on: {
        BACK: [
          {
            guard: context => context.configured?.configuration.provider !== 'google',
            target: 'instructions',
            actions: assign(() => ({ saveError: undefined })),
          },
          {
            target: 'configure',
            actions: assign(() => ({ saveError: undefined })),
          },
        ],
        SUBMIT: {
          target: 'test',
          actions: assign(() => ({ testError: undefined })),
        },
      },
    },
    test: {
      on: {
        BACK: {
          target: 'attributes',
          actions: assign(() => ({ result: null, testError: undefined })),
        },
        RUN_TEST: {
          guard: context => Boolean(context.configured),
          target: 'testing',
          actions: assign(() => ({ testError: undefined })),
        },
        SUBMIT: {
          guard: context => Boolean(context.result?.success),
          target: 'roles',
          actions: assign(() => ({ saveError: undefined })),
        },
      },
    },
    testing: {
      invoke: fromPromise(
        context => (context.configured ? context.runTest(context.configured.id) : Promise.resolve(undefined)),
        {
          onDone: {
            target: 'test',
            actions: assign<DoneInvokeEvent<ConnectionTestResult | undefined>>((_, event) => ({
              result: event.output ?? null,
              testError: undefined,
            })),
          },
          onError: {
            target: 'test',
            actions: assign((_, event) => ({ testError: toLocalizableError(event.error) })),
          },
        },
      ),
    },
    roles: {
      on: {
        BACK: {
          target: 'test',
          actions: assign(() => ({ saveError: undefined })),
        },
        SUBMIT: {
          guard: context => Boolean(context.configured),
          target: 'saving',
          actions: assign(() => ({ saveError: undefined })),
        },
      },
    },
    saving: {
      invoke: fromPromise(
        context => (context.configured ? context.saveConnection(context.configured.id) : Promise.resolve(undefined)),
        {
          onDone: {
            target: 'saved',
            actions: assign<DoneInvokeEvent<AccessConnection | undefined>>((_, event) => ({
              configured: event.output ?? null,
              saved: event.output ?? null,
              saveError: undefined,
            })),
          },
          onError: {
            target: 'roles',
            actions: assign((_, event) => ({ saveError: toLocalizableError(event.error) })),
          },
        },
      ),
    },
    saved: {
      on: {
        SUBMIT: {
          target: 'done',
          actions: context => {
            if (context.saved) {
              context.onComplete(context.saved);
            }
          },
        },
      },
    },
    done: { type: 'final' },
  },
});

type DirectorySetupStateValue = DirectorySetupVisualStep | 'configuring' | 'testing' | 'saving' | 'done';

const directoryVisualSteps: Record<DirectorySetupStateValue, DirectorySetupVisualStep> = {
  provider: 'provider',
  configure: 'configure',
  configuring: 'configure',
  instructions: 'instructions',
  attributes: 'attributes',
  test: 'test',
  testing: 'test',
  roles: 'roles',
  saving: 'roles',
  saved: 'saved',
  done: 'saved',
};

function toDirectoryStepState(stateValue: DirectorySetupStateValue) {
  const visualStep = directoryVisualSteps[stateValue];
  const directoryStep =
    visualStep === 'configure' || visualStep === 'instructions'
      ? 1
      : visualStep === 'attributes'
        ? 2
        : visualStep === 'test'
          ? 3
          : 4;
  return {
    visualStep,
    directoryStep,
    isSaving: stateValue === 'configuring' || stateValue === 'saving',
    isTesting: stateValue === 'testing',
  };
}

function findMatchingSsoConnections(
  connections: AccessConnection[],
  provider: AccessProvider,
  configuredSsoId: string | undefined,
) {
  return connections.filter(
    connection =>
      connection.kind === 'sso' &&
      (connection.configuration.provider === provider ||
        (provider === 'saml' && connection.configuration.provider === 'oidc')) &&
      (connection.id === configuredSsoId ||
        !connections.some(
          item =>
            item.kind === 'directory' &&
            item.configuration.ssoConnectionId === connection.id &&
            item.status === 'active',
        )),
  );
}

function formatDirectoryRoleOptions(
  data: AccessDirectorySetupData,
  roleNames: Record<string, string>,
  noneLabel: string,
) {
  const roles = [
    ...(data.roles ?? []).map(role => ({
      value: role.key,
      label: roleNames[role.key] ?? role.name,
    })),
    { value: 'none', label: noneLabel },
  ];

  const defaultRoleLabel = data.defaultRoleKey
    ? (roleNames[data.defaultRoleKey] ??
      data.roles?.find(role => role.key === data.defaultRoleKey)?.name ??
      data.defaultRoleKey)
    : undefined;

  return { roles, defaultRoleLabel };
}

export function useAccessDirectorySetupController({
  data,
  onComplete,
  onClose,
}: {
  data: AccessDirectorySetupData;
  onComplete: (connection: AccessConnection) => void;
  onClose: () => void;
}) {
  const m = useMessages('organizationProfile').access;
  const roleNames = useMessages('roles');
  const errorText = useErrorText();
  const rotateToken = usePendingAction<'rotate'>({ errorFallback: m.rotateTokenError });

  const form = useForm<ConnectionConfiguration>({
    initialValues: {
      ...newConnection(),
      name: m.providers.okta,
    },
    fields: {
      serviceAccountFile: {
        validateAsync: async file =>
          file && !(await isServiceAccountFile(file)) ? { type: 'error', message: m.invalidKey } : undefined,
      },
    },
    onSubmit: () => Promise.resolve(),
  });

  const [state, send, actor] = useMachine(directorySetupMachine, {
    context: {
      configureDirectory: () => data.onConfigureDirectory?.(form.values) ?? Promise.resolve(undefined),
      saveConnection: id => data.onSaveDirectory?.(form.values, id) ?? Promise.resolve(undefined),
      runTest: id => data.onTestDirectory?.(form.values, id) ?? Promise.resolve(undefined),
      onComplete,
    },
  });

  const { visualStep, directoryStep, isSaving, isTesting } = toDirectoryStepState(state.value);
  const isRotating = rotateToken.pendingKey === 'rotate';
  const pending = isSaving || isTesting || isRotating;

  const matchingSsoConnections = findMatchingSsoConnections(
    data.connections,
    form.values.provider,
    state.context.configured?.configuration.ssoConnectionId,
  );

  const isGoogle = form.values.provider === 'google';
  const fileInvalid = form.fields.serviceAccountFile.isValidating || Boolean(form.fields.serviceAccountFile.feedback);
  const configuredValid = isDirectoryConfigured(form.values) && (!isGoogle || !fileInvalid);
  const validForStep =
    visualStep === 'provider' ? matchingSsoConnections.length > 0 : visualStep === 'configure' ? configuredValid : true;

  const canContinue = !pending && actor.can({ type: 'SUBMIT', valid: validForStep, isGoogle });
  const canBack = !pending && actor.can({ type: 'BACK' });
  const canConfigure =
    !pending &&
    !state.context.configured &&
    Boolean(data.onConfigureDirectory) &&
    actor.can({ type: 'CONFIGURE', valid: configuredValid });
  const canRotateToken =
    !pending &&
    Boolean(state.context.configured && data.onRotateDirectoryToken) &&
    data.directoryReadyToRotate !== false &&
    !state.context.token;

  const { roles, defaultRoleLabel } = formatDirectoryRoleOptions(data, roleNames, m.none);
  const saveError =
    (state.context.saveError ? errorText(state.context.saveError, m.saveError) : undefined) ?? rotateToken.error;
  const testError = state.context.testError ? errorText(state.context.testError, m.testError) : undefined;

  const continueIfAllowed = () => {
    if (!canContinue) {
      return;
    }
    if (visualStep === 'provider' && matchingSsoConnections.length === 1 && !form.values.ssoConnectionId) {
      form.setValue('ssoConnectionId', matchingSsoConnections[0]?.id ?? '');
    }
    send({ type: 'SUBMIT', valid: validForStep, isGoogle });
  };

  return {
    data,
    form,
    step: visualStep,
    directoryStep,
    matchingSsoConnections,
    configured: state.context.configured,
    token: state.context.token,
    result: state.context.result,
    roles,
    defaultRoleLabel,
    canManageDirectoryRoles: Boolean(data.canManageDirectoryRoles),
    pending,
    isSaving,
    isTesting,
    isRotating,
    canContinue,
    canBack,
    canSave: visualStep === 'roles',
    canConfigure,
    canRotateToken,
    canChangeProvider: !state.context.configured,
    saveError,
    testError,
    onProvider: (provider: AccessProvider) => {
      if (provider === form.values.provider || pending) {
        return;
      }
      rotateToken.reset();
      send({ type: 'RESET' });
      form.reset({
        ...newConnection(),
        provider,
        name: provider === 'saml' ? m.customDirectory : m.providers[provider],
      });
    },
    onConfigure: () => {
      if (canConfigure) {
        send({ type: 'CONFIGURE', valid: configuredValid });
      }
    },
    onRotateToken:
      state.context.configured && data.onRotateDirectoryToken
        ? () => {
            const rotate = data.onRotateDirectoryToken;
            const directoryId = state.context.configured?.id;
            if (!rotate || !directoryId || pending) {
              return;
            }
            void rotateToken.run('rotate', async () => {
              const nextToken = await rotate(directoryId);
              send({ type: 'TOKEN_ROTATED', token: nextToken });
            });
          }
        : undefined,
    onTest: () => {
      if (!pending) {
        send({ type: 'RUN_TEST' });
      }
    },
    onBack: () => {
      if (canBack) {
        send({ type: 'BACK' });
      }
    },
    onContinue: continueIfAllowed,
    onSubmit: (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      continueIfAllowed();
    },
    onCancel: () => {
      if (!pending) {
        onClose();
      }
    },
  };
}

export type AccessDirectorySetupController = ReturnType<typeof useAccessDirectorySetupController>;
