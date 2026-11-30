import type { FormEvent } from 'react';

import { useForm } from '../../../components/form';
import type { ErrorDescription } from '../../../localization';
import { useErrorText, useMessages } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { DoneInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import type {
  AccessConnection,
  AccessProvider,
  AccessSsoSetupData,
  ConnectionConfiguration,
  ConnectionTestResult,
} from './access.types';
import { isConnectionConfigured, newConnection } from './access.utils';

export type SsoSetupVisualStep = 'provider' | 'configure' | 'attributes' | 'assignment' | 'metadata' | 'test' | 'saved';

interface SsoSetupContext {
  direction: 1 | -1;
  configured: AccessConnection | null;
  saved: AccessConnection | null;
  testUrl: string;
  result: ConnectionTestResult | null;
  saveError: ErrorDescription | undefined;
  testError: ErrorDescription | undefined;
  createConnection: () => Promise<AccessConnection | undefined>;
  saveConnection: (id: string) => Promise<AccessConnection | undefined>;
  startTest: ((id: string) => Promise<string>) | undefined;
  runTest: (id: string) => Promise<ConnectionTestResult | undefined>;
  enableConnection: ((id: string) => Promise<AccessConnection>) | undefined;
  onComplete: (connection: AccessConnection) => void;
}

type SsoSetupEvent =
  | { type: 'SUBMIT'; valid: boolean }
  | { type: 'BACK' }
  | { type: 'START_TEST' }
  | { type: 'RUN_TEST' }
  | { type: 'RESET' };

const { createMachine, assign, fromPromise } = setup<SsoSetupContext, SsoSetupEvent>();

const initialContext: SsoSetupContext = {
  direction: 1,
  configured: null,
  saved: null,
  testUrl: '',
  result: null,
  saveError: undefined,
  testError: undefined,
  createConnection: () => Promise.resolve(undefined),
  saveConnection: () => Promise.resolve(undefined),
  startTest: undefined,
  runTest: () => Promise.resolve(undefined),
  enableConnection: undefined,
  onComplete: () => undefined,
};

const ssoSetupMachine = createMachine({
  initial: 'provider',
  context: initialContext,
  states: {
    provider: {
      on: {
        RESET: {
          actions: assign(() => ({
            direction: 1 as const,
            configured: null,
            saved: null,
            testUrl: '',
            result: null,
            saveError: undefined,
            testError: undefined,
          })),
        },
        SUBMIT: {
          target: 'configure',
          actions: assign(() => ({ direction: 1 as const, saveError: undefined, testError: undefined })),
        },
      },
    },
    configure: {
      on: {
        BACK: {
          guard: context => !context.configured,
          target: 'provider',
          actions: assign(() => ({ direction: -1 as const, saveError: undefined, testError: undefined })),
        },
        SUBMIT: [
          {
            guard: context => Boolean(context.configured),
            target: 'attributes',
            actions: assign(() => ({ direction: 1 as const, saveError: undefined })),
          },
          {
            guard: (_, event) => event.type === 'SUBMIT' && event.valid,
            target: 'creating',
            actions: assign(() => ({ direction: 1 as const, saveError: undefined })),
          },
        ],
      },
    },
    creating: {
      invoke: fromPromise(context => context.createConnection(), {
        onDone: {
          target: 'attributes',
          actions: assign<DoneInvokeEvent<AccessConnection | undefined>>((_, event) => ({
            configured: event.output ?? null,
            saveError: undefined,
          })),
        },
        onError: {
          target: 'configure',
          actions: assign((_, event) => ({ saveError: toLocalizableError(event.error) })),
        },
      }),
    },
    attributes: {
      on: {
        BACK: {
          target: 'configure',
          actions: assign(() => ({ direction: -1 as const, saveError: undefined })),
        },
        SUBMIT: {
          target: 'assignment',
          actions: assign(() => ({ direction: 1 as const })),
        },
      },
    },
    assignment: {
      on: {
        BACK: {
          target: 'attributes',
          actions: assign(() => ({ direction: -1 as const })),
        },
        SUBMIT: {
          target: 'metadata',
          actions: assign(() => ({ direction: 1 as const, saveError: undefined })),
        },
      },
    },
    metadata: {
      on: {
        BACK: {
          target: 'assignment',
          actions: assign(() => ({ direction: -1 as const, saveError: undefined })),
        },
        SUBMIT: {
          guard: (context, event) => Boolean(context.configured) && event.type === 'SUBMIT' && event.valid,
          target: 'saving',
          actions: assign(() => ({ direction: 1 as const, saveError: undefined })),
        },
      },
    },
    saving: {
      invoke: fromPromise(
        context => (context.configured ? context.saveConnection(context.configured.id) : Promise.resolve(undefined)),
        {
          onDone: {
            target: 'test',
            actions: assign<DoneInvokeEvent<AccessConnection | undefined>>((_, event) => ({
              configured: event.output ?? null,
              saveError: undefined,
              testError: undefined,
              result: null,
            })),
          },
          onError: {
            target: 'metadata',
            actions: assign((_, event) => ({ saveError: toLocalizableError(event.error) })),
          },
        },
      ),
    },
    test: {
      on: {
        BACK: {
          target: 'metadata',
          actions: assign(() => ({
            direction: -1 as const,
            result: null,
            saveError: undefined,
            testError: undefined,
          })),
        },
        START_TEST: {
          guard: context => Boolean(context.configured && context.startTest),
          target: 'startingTest',
          actions: assign(() => ({ result: null, testError: undefined })),
        },
        RUN_TEST: {
          guard: context => Boolean(context.configured),
          target: 'testing',
          actions: assign(() => ({ testError: undefined })),
        },
        SUBMIT: [
          {
            guard: context => Boolean(context.configured && context.result?.success && context.enableConnection),
            target: 'enabling',
            actions: assign(() => ({ direction: 1 as const, saveError: undefined })),
          },
          {
            guard: context => Boolean(context.configured && context.result?.success && !context.enableConnection),
            target: 'saved',
            actions: assign(context => ({ direction: 1 as const, saved: context.configured, saveError: undefined })),
          },
        ],
      },
    },
    startingTest: {
      invoke: fromPromise(
        context =>
          context.configured && context.startTest ? context.startTest(context.configured.id) : Promise.resolve(''),
        {
          onDone: {
            target: 'test',
            actions: assign<DoneInvokeEvent<string>>((_, event) => ({ testUrl: event.output, testError: undefined })),
          },
          onError: {
            target: 'test',
            actions: assign((_, event) => ({ testError: toLocalizableError(event.error) })),
          },
        },
      ),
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
    enabling: {
      invoke: fromPromise(
        context =>
          context.configured && context.enableConnection
            ? context.enableConnection(context.configured.id)
            : Promise.resolve(context.configured),
        {
          onDone: {
            target: 'saved',
            actions: assign<DoneInvokeEvent<AccessConnection | null>>((_, event) => ({
              configured: event.output,
              saved: event.output,
              saveError: undefined,
            })),
          },
          onError: {
            target: 'test',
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

type SsoSetupStateValue = SsoSetupVisualStep | 'creating' | 'saving' | 'startingTest' | 'testing' | 'enabling' | 'done';

const ssoVisualSteps: Record<SsoSetupStateValue, SsoSetupVisualStep> = {
  provider: 'provider',
  configure: 'configure',
  creating: 'configure',
  attributes: 'attributes',
  assignment: 'assignment',
  metadata: 'metadata',
  saving: 'metadata',
  test: 'test',
  startingTest: 'test',
  testing: 'test',
  enabling: 'test',
  saved: 'saved',
  done: 'saved',
};

function toSsoStepState(stateValue: SsoSetupStateValue) {
  const visualStep = ssoVisualSteps[stateValue];
  const isSaving = stateValue === 'creating' || stateValue === 'saving' || stateValue === 'enabling';
  const isTesting = stateValue === 'testing' || stateValue === 'startingTest';
  const progress = visualStep === 'provider' ? 1 : visualStep === 'test' || visualStep === 'saved' ? 3 : 2;
  return {
    visualStep,
    isSaving,
    isTesting,
    pending: isSaving || isTesting,
    progress,
  };
}

function isValidForSsoStep(step: SsoSetupVisualStep, values: ConnectionConfiguration) {
  if (step === 'configure') {
    return Boolean(values.name.trim() && values.domains?.length);
  }
  if (step === 'metadata') {
    return isConnectionConfigured(values);
  }
  return true;
}

export function useAccessSsoSetupController({
  data,
  onComplete,
  onClose,
}: {
  data: AccessSsoSetupData;
  onComplete: (connection: AccessConnection) => void;
  onClose: () => void;
}) {
  const m = useMessages('organizationProfile').access;
  const errorText = useErrorText();

  const form = useForm<ConnectionConfiguration>({
    initialValues: {
      ...newConnection(),
      name: m.providers.okta,
      domains: data.eligibleSsoDomains?.slice(0, 1),
    },
    onSubmit: () => Promise.resolve(),
  });

  const [state, send, actor] = useMachine(ssoSetupMachine, {
    context: {
      createConnection: () => data.onSaveSso?.(form.values) ?? Promise.resolve(undefined),
      saveConnection: id => data.onSaveSso?.(form.values, id) ?? Promise.resolve(undefined),
      startTest: data.onStartSsoTest,
      runTest: id => data.onTestSso?.(id) ?? Promise.resolve(undefined),
      enableConnection: data.onEnableSso,
      onComplete,
    },
  });

  const { visualStep, isSaving, isTesting, pending, progress } = toSsoStepState(state.value);
  const validForStep = isValidForSsoStep(visualStep, form.values);
  const canContinue = !pending && actor.can({ type: 'SUBMIT', valid: validForStep });
  const canBack = !pending && actor.can({ type: 'BACK' });
  const canSave = visualStep === 'test' && Boolean(state.context.result?.success);
  const saveError = state.context.saveError ? errorText(state.context.saveError, m.saveError) : undefined;
  const testError = state.context.testError ? errorText(state.context.testError, m.testError) : undefined;

  const continueIfAllowed = () => {
    if (canContinue) {
      send({ type: 'SUBMIT', valid: validForStep });
    }
  };

  return {
    data,
    form,
    step: visualStep,
    direction: state.context.direction,
    progress,
    configured: state.context.configured,
    result: state.context.result,
    testUrl: state.context.testUrl,
    pending,
    isSaving,
    isTesting,
    canContinue,
    canBack,
    canSave,
    canChangeProvider: !state.context.configured,
    saveError,
    testError,
    onProvider: (provider: AccessProvider) => {
      if (provider === form.values.provider || pending) {
        return;
      }
      send({ type: 'RESET' });
      form.reset({
        ...newConnection(),
        provider,
        name: m.providers[provider],
        domains: data.eligibleSsoDomains?.slice(0, 1),
      });
    },
    onModeChange: (value: ConnectionConfiguration['mode']) => {
      form.setValue('mode', value);
    },
    onStartTest:
      state.context.configured && data.onStartSsoTest
        ? () => {
            if (!pending) {
              send({ type: 'START_TEST' });
            }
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
    onOpenChange: (open: boolean) => {
      if (!open && !pending) {
        onClose();
      }
    },
  };
}

export type AccessSsoSetupController = ReturnType<typeof useAccessSsoSetupController>;
