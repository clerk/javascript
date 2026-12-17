import type { FlowDirection } from '../../../components/flow';
import { useForm } from '../../../components/form';
import { usePendingAction } from '../../../hooks/use-pending-action';
import type { ErrorDescription } from '../../../localization';
import { useErrorText, useMessages } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { DoneInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import {
  directoryProviderLabel,
  findMatchingSsoConnections,
  isDirectoryConfigValid,
  isServiceAccountFile,
} from './access-connection-setup.utils';
import type {
  AccessConnection,
  ConnectionTestRun,
  DirectoryCreatedConnection,
  DirectoryGroupRoleMapping,
  DirectorySetupModel,
  DirectorySetupValues,
  DirectorySyncProvider,
} from './organization-profile-access-panel.types';

export type DirectorySetupState =
  | 'provider'
  | 'configure'
  | 'configuring'
  | 'attributes'
  | 'test'
  | 'testing'
  | 'roles'
  | 'saving'
  | 'saved'
  | 'done';

interface DirectorySetupContext {
  direction: FlowDirection;
  configured: DirectoryCreatedConnection | null;
  token: string | null;
  run: ConnectionTestRun | null;
  saveError?: ErrorDescription;
  testError?: ErrorDescription;
  getValues: () => DirectorySetupValues;
  canManageRoles: boolean;
  onConfigure: DirectorySetupModel['onConfigure'];
  onTest: DirectorySetupModel['onTest'];
  onSave: DirectorySetupModel['onSave'];
  onApplyRoleMappings: (roleMappings: DirectoryGroupRoleMapping[]) => void;
}

type DirectorySetupEvent =
  | { type: 'SUBMIT'; valid: boolean }
  | { type: 'CONFIGURE'; valid: boolean }
  | { type: 'BACK' }
  | { type: 'REFRESH_TEST' }
  | { type: 'SET_TOKEN'; token: string };

const { createMachine, assign, fromPromise } = setup<DirectorySetupContext, DirectorySetupEvent>();

const directorySetupMachine = createMachine({
  id: 'accessDirectorySetup',
  initial: 'provider',
  context: {
    direction: 1,
    configured: null,
    token: null,
    run: null,
    getValues: () => {
      throw new Error('getValues not initialized');
    },
    canManageRoles: false,
    onConfigure: () => Promise.reject(new Error('onConfigure not initialized')),
    onTest: () => Promise.reject(new Error('onTest not initialized')),
    onSave: () => Promise.reject(new Error('onSave not initialized')),
    onApplyRoleMappings: () => undefined,
  },
  states: {
    provider: {
      on: {
        SUBMIT: {
          guard: (_, e) => e.valid,
          target: 'configure',
          actions: assign(() => ({ direction: 1, saveError: undefined })),
        },
      },
    },
    configure: {
      on: {
        BACK: {
          guard: ctx => ctx.configured === null,
          target: 'provider',
          actions: assign(() => ({ direction: -1, saveError: undefined })),
        },
        CONFIGURE: {
          guard: (ctx, e) => e.valid && ctx.configured === null,
          target: 'configuring',
          actions: assign(() => ({ saveError: undefined })),
        },
        SET_TOKEN: {
          actions: assign((_, e) => ({ token: e.token })),
        },
        SUBMIT: [
          {
            guard: (ctx, e) => e.valid && ctx.configured === null && ctx.getValues().provider === 'google',
            target: 'configuring',
            actions: assign(() => ({ direction: 1, saveError: undefined })),
          },
          {
            guard: (ctx, e) => e.valid && ctx.configured !== null,
            target: 'attributes',
            actions: assign(() => ({ direction: 1, saveError: undefined })),
          },
        ],
      },
    },
    configuring: {
      invoke: fromPromise(ctx => ctx.onConfigure(ctx.getValues()), {
        onDone: [
          {
            guard: ctx => ctx.getValues().provider === 'google',
            target: 'attributes',
            actions: assign<DoneInvokeEvent<DirectoryCreatedConnection>>((_, e) => ({
              configured: e.output,
              token: e.output.apiKey,
              saveError: undefined,
            })),
          },
          {
            target: 'configure',
            actions: assign<DoneInvokeEvent<DirectoryCreatedConnection>>((_, e) => ({
              configured: e.output,
              token: e.output.apiKey,
              saveError: undefined,
            })),
          },
        ],
        onError: {
          target: 'configure',
          actions: assign((_, e) => ({ saveError: toLocalizableError(e.error) })),
        },
      }),
    },
    attributes: {
      on: {
        BACK: {
          target: 'configure',
          actions: assign(() => ({ direction: -1, saveError: undefined })),
        },
        SUBMIT: {
          target: 'test',
          actions: assign(() => ({ direction: 1, testError: undefined })),
        },
      },
    },
    test: {
      on: {
        BACK: {
          target: 'attributes',
          actions: assign(() => ({ direction: -1, saveError: undefined, testError: undefined })),
        },
        REFRESH_TEST: {
          guard: ctx => ctx.configured !== null,
          target: 'testing',
          actions: assign(() => ({ testError: undefined })),
        },
        SUBMIT: [
          {
            guard: ctx => ctx.configured !== null && ctx.run?.status === 'success' && ctx.canManageRoles,
            target: 'roles',
            actions: assign(() => ({ direction: 1, saveError: undefined })),
          },
          {
            guard: ctx => ctx.configured !== null && ctx.run?.status === 'success',
            target: 'saving',
            actions: assign(() => ({ direction: 1, saveError: undefined })),
          },
        ],
      },
    },
    testing: {
      invoke: fromPromise(
        ctx => {
          if (!ctx.configured) {
            return Promise.reject(new Error('Directory not configured'));
          }
          return ctx.onTest(ctx.configured.enterpriseConnectionId);
        },
        {
          onDone: {
            target: 'test',
            actions: [
              assign<DoneInvokeEvent<ConnectionTestRun>>((_, e) => ({ run: e.output, testError: undefined })),
              (ctx, e) => {
                if (e.output.roleMappings && e.output.roleMappings.length > 0) {
                  ctx.onApplyRoleMappings(e.output.roleMappings);
                }
              },
            ],
          },
          onError: {
            target: 'test',
            actions: assign((_, e) => ({ testError: toLocalizableError(e.error) })),
          },
        },
      ),
    },
    roles: {
      on: {
        BACK: {
          target: 'test',
          actions: assign(() => ({ direction: -1, saveError: undefined })),
        },
        SUBMIT: {
          guard: ctx => ctx.configured !== null,
          target: 'saving',
          actions: assign(() => ({ direction: 1, saveError: undefined })),
        },
      },
    },
    saving: {
      invoke: fromPromise(
        ctx => {
          if (!ctx.configured) {
            return Promise.reject(new Error('Directory not configured'));
          }
          return ctx.onSave(ctx.configured.enterpriseConnectionId, ctx.getValues());
        },
        {
          onDone: {
            target: 'saved',
            actions: assign(() => ({ saveError: undefined })),
          },
          onError: [
            {
              guard: ctx => ctx.canManageRoles,
              target: 'roles',
              actions: assign((_, e) => ({ saveError: toLocalizableError(e.error) })),
            },
            {
              target: 'test',
              actions: assign((_, e) => ({ saveError: toLocalizableError(e.error) })),
            },
          ],
        },
      ),
    },
    saved: {
      on: {
        SUBMIT: 'done',
      },
    },
    done: {
      type: 'final',
    },
  },
});

const PENDING_STATES: ReadonlySet<DirectorySetupState> = new Set(['configuring', 'testing', 'saving']);

function stepProgressFor(state: DirectorySetupState, includeRoles: boolean): { stepIndex: number; stepTotal: number } {
  const stepTotal = includeRoles ? 5 : 4;
  switch (state) {
    case 'provider':
      return { stepIndex: 1, stepTotal };
    case 'configure':
    case 'configuring':
      return { stepIndex: 2, stepTotal };
    case 'attributes':
      return { stepIndex: 3, stepTotal };
    case 'test':
    case 'testing':
      return { stepIndex: 4, stepTotal };
    case 'roles':
    case 'saving':
    case 'saved':
    case 'done':
      return { stepIndex: stepTotal, stepTotal };
  }
}

export function useDirectorySetupController({
  model,
  connections,
  initialProvider = 'okta',
  onComplete,
  onClose,
}: {
  model: DirectorySetupModel;
  connections: AccessConnection[];
  initialProvider?: DirectorySyncProvider;
  onComplete?: () => void;
  onClose: () => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const errorText = useErrorText();
  const initialMatches = findMatchingSsoConnections(connections, initialProvider);

  const form = useForm<DirectorySetupValues>({
    initialValues: {
      provider: initialProvider,
      name: directoryProviderLabel(initialProvider, m.providers),
      enterpriseConnectionId: initialMatches.length === 1 ? (initialMatches[0]?.id ?? '') : '',
      subjectEmail: '',
      serviceAccountFile: null,
      syncGroups: false,
      roleMappings: [],
    },
    fields: {
      serviceAccountFile: {
        validateAsync: async file => {
          if (!file) {
            return undefined;
          }
          return (await isServiceAccountFile(file)) ? undefined : { type: 'error', message: m.invalidServiceAccount };
        },
      },
    },
    onSubmit: () => Promise.resolve(),
  });

  const rotateAction = usePendingAction<'rotate'>({ errorFallback: m.saveError });

  const [snapshot, send, actor] = useMachine(directorySetupMachine, {
    context: {
      getValues: () => form.values,
      canManageRoles: model.canManageRoles && model.roles.length > 0,
      onConfigure: model.onConfigure,
      onTest: model.onTest,
      onSave: model.onSave,
      onApplyRoleMappings: roleMappings => {
        if (form.values.roleMappings.length === 0) {
          form.setValue('roleMappings', roleMappings);
        }
      },
    },
    onDone: () => {
      onComplete?.();
      onClose();
    },
  });

  const state = snapshot.value;
  const { configured, direction, run, saveError, testError, token } = snapshot.context;
  const matchingSsoConnections = findMatchingSsoConnections(
    connections,
    form.values.provider,
    configured?.enterpriseConnectionId,
  );
  const isMissingSso = !model.isSsoOptional && matchingSsoConnections.length === 0;
  const serviceAccountInvalid = form.fields.serviceAccountFile.feedback?.type === 'error';
  const isConfigValid =
    isDirectoryConfigValid(form.values, { requiresSso: !model.isSsoOptional || matchingSsoConnections.length > 0 }) &&
    !serviceAccountInvalid &&
    !form.fields.serviceAccountFile.isValidating;
  const stepValid = state === 'provider' ? !isMissingSso : state === 'configure' ? isConfigValid : true;

  const submitEvent: DirectorySetupEvent = { type: 'SUBMIT', valid: stepValid };
  const configureEvent: DirectorySetupEvent = { type: 'CONFIGURE', valid: isConfigValid };
  const backEvent: DirectorySetupEvent = { type: 'BACK' };
  const pending = PENDING_STATES.has(state) || rotateAction.isPending;

  const selectProvider = (provider: DirectorySyncProvider) => {
    const previousDefault = directoryProviderLabel(form.values.provider, m.providers);
    const nextMatches = findMatchingSsoConnections(connections, provider, configured?.enterpriseConnectionId);
    form.setValue('provider', provider);
    if (!form.values.name.trim() || form.values.name === previousDefault) {
      form.setValue('name', directoryProviderLabel(provider, m.providers));
    }
    form.setValue('enterpriseConnectionId', nextMatches.length === 1 ? (nextMatches[0]?.id ?? '') : '');
  };

  const setGroupRole = (groupId: string, roleKey: string) => {
    const current = form.values.roleMappings;
    if (!roleKey) {
      form.setValue(
        'roleMappings',
        current.filter(mapping => mapping.groupId !== groupId),
      );
      return;
    }
    const exists = current.some(mapping => mapping.groupId === groupId);
    form.setValue(
      'roleMappings',
      exists
        ? current.map(mapping => (mapping.groupId === groupId ? { ...mapping, roleKey } : mapping))
        : [...current, { groupId, roleKey }],
    );
  };

  const moveGroupRole = (from: number, to: number) => {
    const current = form.values.roleMappings;
    if (from === to || from < 0 || to < 0 || from >= current.length || to >= current.length) {
      return;
    }
    const next = current.slice();
    const [moved] = next.splice(from, 1);
    if (!moved) {
      return;
    }
    next.splice(to, 0, moved);
    form.setValue('roleMappings', next);
  };

  const handleRotateToken = () => {
    if (!configured) {
      return;
    }
    void rotateAction.run('rotate', async () => {
      const nextToken = await model.onRotateToken(configured.enterpriseConnectionId);
      send({ type: 'SET_TOKEN', token: nextToken });
    });
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && !pending) {
      onClose();
    }
  };

  const canShowRoles = model.canManageRoles && model.roles.length > 0;
  const displayStep = state === 'saving' && !canShowRoles ? 'test' : state;

  return {
    form,
    state,
    displayStep,
    direction,
    configured,
    token,
    run,
    roles: model.roles,
    defaultRoleName: model.defaultRoleName,
    matchingSsoConnections,
    isMissingSso,
    ...stepProgressFor(state, canShowRoles),
    isSaved: state === 'saved' || state === 'done',
    pending,
    isSaving: state === 'configuring' || state === 'saving',
    isRefreshing: state === 'testing',
    isRotating: rotateAction.isPending,
    canBack: actor.can(backEvent),
    canContinue: !pending && actor.can(submitEvent),
    canGenerateToken: !pending && actor.can(configureEvent),
    submitLabel: state === 'roles' ? m.save : m.continue,
    error: (saveError ? errorText(saveError, m.saveError) : undefined) ?? rotateAction.error,
    testError: testError ? errorText(testError, m.testError) : undefined,
    selectProvider,
    setGroupRole,
    moveGroupRole,
    onOpenChange: handleOpenChange,
    onBack: () => send(backEvent),
    onGenerateToken: () => send(configureEvent),
    onRotateToken: handleRotateToken,
    onRefreshTest: () => send({ type: 'REFRESH_TEST' }),
    onSubmit: (event: { preventDefault: () => void }) => {
      event.preventDefault();
      send(submitEvent);
    },
    onDone: () => send(submitEvent),
  };
}

export type DirectorySetupController = ReturnType<typeof useDirectorySetupController>;
