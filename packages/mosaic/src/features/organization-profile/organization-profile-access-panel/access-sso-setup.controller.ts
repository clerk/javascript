import type { FlowDirection } from '../../../components/flow';
import { useForm } from '../../../components/form';
import type { ErrorDescription } from '../../../localization';
import { useErrorText, useMessages } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { DoneInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import { isOidcProvider, isSsoMetadataValid, ssoProviderLabel } from './access-connection-setup.utils';
import type {
  ConnectionTestRun,
  OrganizationEnterpriseConnectionProvider,
  SsoCreatedConnection,
  SsoMetadataMode,
  SsoSetupModel,
  SsoSetupValues,
} from './organization-profile-access-panel.types';

export type SsoSetupState =
  | 'provider'
  | 'configure'
  | 'creating'
  | 'samlApp'
  | 'attributes'
  | 'assignment'
  | 'metadata'
  | 'saving'
  | 'startingTest'
  | 'test'
  | 'testing'
  | 'enabling'
  | 'saved'
  | 'done';

interface SsoSetupContext {
  direction: FlowDirection;
  configured: SsoCreatedConnection | null;
  testUrl: string;
  runs: ConnectionTestRun[];
  selectedRunId: string | null;
  saveError?: ErrorDescription;
  testError?: ErrorDescription;
  getValues: () => SsoSetupValues;
  onCreate: SsoSetupModel['onCreate'];
  onSaveMetadata: SsoSetupModel['onSaveMetadata'];
  onStartTest: SsoSetupModel['onStartTest'];
  onGetTestRuns: SsoSetupModel['onGetTestRuns'];
  onEnable: SsoSetupModel['onEnable'];
}

type SsoSetupEvent =
  | { type: 'SUBMIT'; valid: boolean; isOidc: boolean }
  | { type: 'BACK'; isOidc: boolean }
  | { type: 'REFRESH_TEST' }
  | { type: 'SELECT_RUN'; runId: string };

const { createMachine, assign, fromPromise } = setup<SsoSetupContext, SsoSetupEvent>();

const ssoSetupMachine = createMachine({
  id: 'accessSsoSetup',
  initial: 'provider',
  context: {
    direction: 1,
    configured: null,
    testUrl: '',
    runs: [],
    selectedRunId: null,
    getValues: () => {
      throw new Error('getValues not initialized');
    },
    onCreate: () => Promise.reject(new Error('onCreate not initialized')),
    onSaveMetadata: () => Promise.reject(new Error('onSaveMetadata not initialized')),
    onStartTest: () => Promise.reject(new Error('onStartTest not initialized')),
    onGetTestRuns: () => Promise.reject(new Error('onGetTestRuns not initialized')),
    onEnable: () => Promise.reject(new Error('onEnable not initialized')),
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
        SUBMIT: [
          {
            guard: (ctx, e) => e.valid && ctx.configured === null,
            target: 'creating',
            actions: assign(() => ({ direction: 1, saveError: undefined })),
          },
          {
            guard: (_, e) => e.valid && e.isOidc,
            target: 'metadata',
            actions: assign(() => ({ direction: 1, saveError: undefined })),
          },
          {
            guard: (_, e) => e.valid,
            target: 'samlApp',
            actions: assign(() => ({ direction: 1, saveError: undefined })),
          },
        ],
      },
    },
    creating: {
      invoke: fromPromise(
        ctx => {
          const { provider, name, domain } = ctx.getValues();
          return ctx.onCreate({ provider, name: name.trim(), domain });
        },
        {
          onDone: [
            {
              guard: ctx => isOidcProvider(ctx.getValues().provider),
              target: 'metadata',
              actions: assign<DoneInvokeEvent<SsoCreatedConnection>>((_, e) => ({
                configured: e.output,
                saveError: undefined,
              })),
            },
            {
              target: 'samlApp',
              actions: assign<DoneInvokeEvent<SsoCreatedConnection>>((_, e) => ({
                configured: e.output,
                saveError: undefined,
              })),
            },
          ],
          onError: {
            target: 'configure',
            actions: assign((_, e) => ({ saveError: toLocalizableError(e.error) })),
          },
        },
      ),
    },
    samlApp: {
      on: {
        BACK: {
          target: 'configure',
          actions: assign(() => ({ direction: -1, saveError: undefined })),
        },
        SUBMIT: {
          target: 'attributes',
          actions: assign(() => ({ direction: 1 })),
        },
      },
    },
    attributes: {
      on: {
        BACK: {
          target: 'samlApp',
          actions: assign(() => ({ direction: -1 })),
        },
        SUBMIT: {
          target: 'assignment',
          actions: assign(() => ({ direction: 1 })),
        },
      },
    },
    assignment: {
      on: {
        BACK: {
          target: 'attributes',
          actions: assign(() => ({ direction: -1 })),
        },
        SUBMIT: {
          target: 'metadata',
          actions: assign(() => ({ direction: 1 })),
        },
      },
    },
    metadata: {
      on: {
        BACK: [
          {
            guard: (_, e) => e.isOidc,
            target: 'configure',
            actions: assign(() => ({ direction: -1, saveError: undefined })),
          },
          {
            target: 'assignment',
            actions: assign(() => ({ direction: -1, saveError: undefined })),
          },
        ],
        SUBMIT: {
          guard: (ctx, e) => e.valid && ctx.configured !== null,
          target: 'saving',
          actions: assign(() => ({ direction: 1, saveError: undefined, testError: undefined })),
        },
      },
    },
    saving: {
      invoke: fromPromise(
        ctx => {
          if (!ctx.configured) {
            return Promise.reject(new Error('Connection not created'));
          }
          return ctx.onSaveMetadata(ctx.configured.id, ctx.getValues());
        },
        {
          onDone: {
            target: 'startingTest',
            actions: assign<DoneInvokeEvent<SsoCreatedConnection>>((_, e) => ({
              configured: e.output,
              runs: [],
              selectedRunId: null,
              saveError: undefined,
            })),
          },
          onError: {
            target: 'metadata',
            actions: assign((_, e) => ({ saveError: toLocalizableError(e.error) })),
          },
        },
      ),
    },
    startingTest: {
      invoke: fromPromise(
        ctx => {
          if (!ctx.configured) {
            return Promise.reject(new Error('Connection not created'));
          }
          return ctx.onStartTest(ctx.configured.id);
        },
        {
          onDone: {
            target: 'test',
            actions: assign<DoneInvokeEvent<string>>((_, e) => ({ testUrl: e.output, testError: undefined })),
          },
          onError: {
            target: 'test',
            actions: assign((_, e) => ({ testError: toLocalizableError(e.error) })),
          },
        },
      ),
    },
    test: {
      on: {
        BACK: {
          target: 'metadata',
          actions: assign(() => ({ direction: -1, saveError: undefined, testError: undefined })),
        },
        REFRESH_TEST: [
          {
            guard: ctx => ctx.configured !== null && !ctx.testUrl,
            target: 'startingTest',
            actions: assign(() => ({ testError: undefined })),
          },
          {
            guard: ctx => ctx.configured !== null,
            target: 'testing',
            actions: assign(() => ({ testError: undefined })),
          },
        ],
        SELECT_RUN: {
          actions: assign((_, e) => ({ selectedRunId: e.runId })),
        },
        SUBMIT: {
          guard: ctx => ctx.configured !== null && ctx.runs.some(run => run.status === 'success'),
          target: 'enabling',
          actions: assign(() => ({ direction: 1, saveError: undefined })),
        },
      },
    },
    testing: {
      invoke: fromPromise(
        ctx => {
          if (!ctx.configured) {
            return Promise.reject(new Error('Connection not created'));
          }
          return ctx.onGetTestRuns(ctx.configured.id);
        },
        {
          onDone: {
            target: 'test',
            actions: assign<DoneInvokeEvent<ConnectionTestRun[]>>((ctx, e) => {
              const runs = e.output;
              const latestChanged = runs[0]?.id !== ctx.runs[0]?.id;
              const selectedRunId =
                !latestChanged && runs.some(run => run.id === ctx.selectedRunId)
                  ? ctx.selectedRunId
                  : (runs[0]?.id ?? null);
              return { runs, selectedRunId, testError: undefined };
            }),
          },
          onError: {
            target: 'test',
            actions: assign((_, e) => ({ testError: toLocalizableError(e.error) })),
          },
        },
      ),
    },
    enabling: {
      invoke: fromPromise(
        ctx => {
          if (!ctx.configured) {
            return Promise.reject(new Error('Connection not created'));
          }
          return ctx.onEnable(ctx.configured.id);
        },
        {
          onDone: {
            target: 'saved',
            actions: assign(() => ({ saveError: undefined })),
          },
          onError: {
            target: 'test',
            actions: assign((_, e) => ({ saveError: toLocalizableError(e.error) })),
          },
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

const PENDING_STATES: ReadonlySet<SsoSetupState> = new Set([
  'creating',
  'saving',
  'startingTest',
  'testing',
  'enabling',
]);

function stepProgressFor(state: SsoSetupState, isOidc: boolean): { stepIndex: number; stepTotal: number } {
  if (isOidc) {
    const stepTotal = 4;
    switch (state) {
      case 'provider':
        return { stepIndex: 1, stepTotal };
      case 'configure':
      case 'creating':
        return { stepIndex: 2, stepTotal };
      case 'samlApp':
      case 'attributes':
      case 'assignment':
      case 'metadata':
      case 'saving':
      case 'startingTest':
        return { stepIndex: 3, stepTotal };
      case 'test':
      case 'testing':
      case 'enabling':
      case 'saved':
      case 'done':
        return { stepIndex: 4, stepTotal };
    }
  }

  const stepTotal = 7;
  switch (state) {
    case 'provider':
      return { stepIndex: 1, stepTotal };
    case 'configure':
    case 'creating':
      return { stepIndex: 2, stepTotal };
    case 'samlApp':
      return { stepIndex: 3, stepTotal };
    case 'attributes':
      return { stepIndex: 4, stepTotal };
    case 'assignment':
      return { stepIndex: 5, stepTotal };
    case 'metadata':
    case 'saving':
    case 'startingTest':
      return { stepIndex: 6, stepTotal };
    case 'test':
    case 'testing':
    case 'enabling':
    case 'saved':
    case 'done':
      return { stepIndex: 7, stepTotal };
  }
}

export function useSsoSetupController({
  model,
  onComplete,
  onClose,
}: {
  model: SsoSetupModel;
  onComplete?: () => void;
  onClose: () => void;
}) {
  const m = useMessages('organizationProfile').access.setup;
  const errorText = useErrorText();

  const form = useForm<SsoSetupValues>({
    initialValues: {
      provider: 'saml_okta',
      name: m.providers.samlOkta,
      domain: model.eligibleDomains[0] ?? '',
      mode: 'metadata',
      metadataUrl: '',
      metadataFile: null,
      signOnUrl: '',
      tokenUrl: '',
      userInfoUrl: '',
      issuer: '',
      certificate: '',
      clientId: '',
      clientSecret: '',
    },
    onSubmit: () => Promise.resolve(),
  });

  const [snapshot, send, actor] = useMachine(ssoSetupMachine, {
    context: {
      getValues: () => form.values,
      onCreate: model.onCreate,
      onSaveMetadata: model.onSaveMetadata,
      onStartTest: model.onStartTest,
      onGetTestRuns: model.onGetTestRuns,
      onEnable: model.onEnable,
    },
    onDone: () => {
      onComplete?.();
      onClose();
    },
  });

  const state = snapshot.value;
  const { configured, direction, runs, selectedRunId, saveError, testError, testUrl } = snapshot.context;
  const isOidc = isOidcProvider(form.values.provider);
  const pending = PENDING_STATES.has(state);
  const isConfigureValid = Boolean(form.values.name.trim() && form.values.domain);
  const isMetadataValid = isSsoMetadataValid(form.values);

  const stepValid = state === 'configure' ? isConfigureValid : state === 'metadata' ? isMetadataValid : true;

  const submitEvent: SsoSetupEvent = { type: 'SUBMIT', valid: stepValid, isOidc };
  const backEvent: SsoSetupEvent = { type: 'BACK', isOidc };

  const selectProvider = (provider: OrganizationEnterpriseConnectionProvider) => {
    const previousDefault = ssoProviderLabel(form.values.provider, m.providers);
    form.setValue('provider', provider);
    if (!form.values.name.trim() || form.values.name === previousDefault) {
      form.setValue('name', ssoProviderLabel(provider, m.providers));
    }
    if (isOidcProvider(provider) && form.values.mode === 'file') {
      form.setValue('mode', 'metadata');
    }
  };

  const selectMode = (mode: SsoMetadataMode) => {
    form.setValue('mode', mode);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && !pending) {
      onClose();
    }
  };

  return {
    form,
    state,
    direction,
    configured,
    isOidc,
    eligibleDomains: model.eligibleDomains,
    ...stepProgressFor(state, isOidc),
    isSaved: state === 'saved' || state === 'done',
    pending,
    isSaving: state === 'creating' || state === 'saving' || state === 'startingTest' || state === 'enabling',
    isRefreshing: state === 'testing' || state === 'startingTest',
    canBack: actor.can(backEvent),
    canContinue: !pending && actor.can(submitEvent),
    testUrl,
    runs,
    selectedRunId,
    error: saveError ? errorText(saveError, m.saveError) : undefined,
    testError: testError ? errorText(testError, m.testError) : undefined,
    selectProvider,
    selectMode,
    onOpenChange: handleOpenChange,
    onBack: () => send(backEvent),
    onSubmit: (event: { preventDefault: () => void }) => {
      event.preventDefault();
      send(submitEvent);
    },
    onRefreshTest: () => send({ type: 'REFRESH_TEST' }),
    onSelectRun: (runId: string) => send({ type: 'SELECT_RUN', runId }),
    onDone: () => send(submitEvent),
  };
}

export type SsoSetupController = ReturnType<typeof useSsoSetupController>;
