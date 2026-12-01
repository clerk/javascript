import { useState } from 'react';

import type { UseFormResult } from '../../../components/form';
import { useForm } from '../../../components/form';
import type { ErrorDescription } from '../../../localization';
import { useErrorText, useMessages } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { DoneInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import type {
  EnterpriseConnectionConfiguration,
  EnterpriseConnectionKind,
  EnterpriseConnectionProtocol,
  EnterpriseConnectionProviderOption,
  EnterpriseConnectionSetup,
  EnterpriseConnectionTestRun,
  OrganizationAccessCallbacks,
} from './organization-profile-access-panel.types';
import type { ConnectionSetupStep } from './organization-profile-access-panel.utils';
import { connectionSetupSteps, isHttpsUrl } from './organization-profile-access-panel.utils';

export type ConnectionSetupConfigMode = 'metadata' | 'manual';

export interface ConnectionSetupValues {
  provider: string | null;
  configMode: ConnectionSetupConfigMode;
  metadataUrl: string;
  idpSsoUrl: string;
  idpEntityId: string;
  idpCertificate: string;
  discoveryUrl: string;
  clientId: string;
  clientSecret: string;
}

export type ConnectionSetupEffects = Pick<
  OrganizationAccessCallbacks,
  'onStartConnection' | 'onConfigureConnection' | 'onTestConnection' | 'onFinishConnection'
>;

export type ConnectionSetupViewStep = ConnectionSetupStep | 'saved';

interface SetupContext {
  kind: EnterpriseConnectionKind;
  provider: EnterpriseConnectionProviderOption | null;
  setup: EnterpriseConnectionSetup | null;
  configuration: EnterpriseConnectionConfiguration | null;
  testRuns: EnterpriseConnectionTestRun[];
  error: ErrorDescription | null;
  direction: 1 | -1;
  start: (kind: EnterpriseConnectionKind, provider: string) => Promise<EnterpriseConnectionSetup>;
  configure: (connectionId: string, configuration: EnterpriseConnectionConfiguration) => Promise<void>;
  test: (kind: EnterpriseConnectionKind, connectionId: string) => Promise<EnterpriseConnectionTestRun[]>;
}

type SetupEvent =
  | { type: 'NEXT'; provider: EnterpriseConnectionProviderOption | null; values: ConnectionSetupValues }
  | { type: 'BACK' }
  | { type: 'REFRESH' }
  | { type: 'FINISHED' };

const { createMachine, assign, fromPromise } = setup<SetupContext, SetupEvent>();

const forward = { direction: 1 as const, error: null };
const backward = { direction: -1 as const, error: null };

const protocolOf = (context: SetupContext): EnterpriseConnectionProtocol | null => context.provider?.protocol ?? null;

export function toConfiguration(
  protocol: EnterpriseConnectionProtocol | null,
  values: ConnectionSetupValues,
): EnterpriseConnectionConfiguration | null {
  if (protocol === 'oidc') {
    return isHttpsUrl(values.discoveryUrl) && values.clientId.trim() !== '' && values.clientSecret.trim() !== ''
      ? {
          protocol,
          discoveryUrl: values.discoveryUrl.trim(),
          clientId: values.clientId.trim(),
          clientSecret: values.clientSecret.trim(),
        }
      : null;
  }
  if (protocol !== 'saml') {
    return null;
  }
  if (values.configMode === 'metadata') {
    return isHttpsUrl(values.metadataUrl) ? { protocol, metadataUrl: values.metadataUrl.trim() } : null;
  }
  return isHttpsUrl(values.idpSsoUrl) && values.idpEntityId.trim() !== '' && values.idpCertificate.trim() !== ''
    ? {
        protocol,
        idpSsoUrl: values.idpSsoUrl.trim(),
        idpEntityId: values.idpEntityId.trim(),
        idpCertificate: values.idpCertificate.trim(),
      }
    : null;
}

const connectionSetupMachine = createMachine({
  id: 'connectionSetup',
  initial: 'provider',
  context: {
    kind: 'sso',
    provider: null,
    setup: null,
    configuration: null,
    testRuns: [],
    error: null,
    direction: 1,
    start: () => Promise.reject(new Error('start is not seated')),
    configure: () => Promise.reject(new Error('configure is not seated')),
    test: () => Promise.resolve([]),
  },
  states: {
    provider: {
      on: {
        NEXT: [
          {
            target: 'createApp',
            guard: (context, event) =>
              event.provider !== null &&
              context.setup !== null &&
              context.provider?.provider === event.provider.provider,
            actions: assign(() => forward),
          },
          {
            target: 'starting',
            guard: (_, event) => event.provider !== null,
            actions: assign((_, event) => ({ ...forward, provider: event.provider, setup: null, testRuns: [] })),
          },
        ],
      },
    },
    starting: {
      invoke: fromPromise(context => context.start(context.kind, context.provider?.provider ?? ''), {
        onDone: {
          target: 'createApp',
          actions: assign<DoneInvokeEvent<EnterpriseConnectionSetup>>((_, event) => ({ setup: event.output })),
        },
        onError: {
          target: 'provider',
          actions: assign((_, event) => ({ error: toLocalizableError(event.error) })),
        },
      }),
    },
    createApp: {
      on: {
        NEXT: [
          { target: 'configure', guard: context => protocolOf(context) === 'oidc', actions: assign(() => forward) },
          { target: 'attributes', actions: assign(() => forward) },
        ],
        BACK: { target: 'provider', actions: assign(() => backward) },
      },
    },
    attributes: {
      on: {
        NEXT: { target: 'assign', actions: assign(() => forward) },
        BACK: { target: 'createApp', actions: assign(() => backward) },
      },
    },
    assign: {
      on: {
        NEXT: [
          { target: 'testing', guard: context => protocolOf(context) === 'scim', actions: assign(() => forward) },
          { target: 'configure', actions: assign(() => forward) },
        ],
        BACK: { target: 'attributes', actions: assign(() => backward) },
      },
    },
    configure: {
      on: {
        NEXT: {
          target: 'configuring',
          guard: (context, event) => toConfiguration(protocolOf(context), event.values) !== null,
          actions: assign((context, event) => ({
            ...forward,
            configuration: toConfiguration(protocolOf(context), event.values),
          })),
        },
        BACK: [
          { target: 'createApp', guard: context => protocolOf(context) === 'oidc', actions: assign(() => backward) },
          { target: 'assign', actions: assign(() => backward) },
        ],
      },
    },
    configuring: {
      invoke: fromPromise(
        context =>
          context.setup && context.configuration
            ? context.configure(context.setup.connectionId, context.configuration)
            : Promise.reject(new Error('The connection has no configuration to save')),
        {
          onDone: { target: 'testing' },
          onError: {
            target: 'configure',
            actions: assign((_, event) => ({ error: toLocalizableError(event.error) })),
          },
        },
      ),
    },
    testing: {
      invoke: fromPromise(
        context => (context.setup ? context.test(context.kind, context.setup.connectionId) : Promise.resolve([])),
        {
          onDone: {
            target: 'test',
            actions: assign<DoneInvokeEvent<EnterpriseConnectionTestRun[]>>((_, event) => ({
              testRuns: event.output,
            })),
          },
          onError: {
            target: 'test',
            actions: assign((_, event) => ({ error: toLocalizableError(event.error) })),
          },
        },
      ),
    },
    test: {
      on: {
        REFRESH: { target: 'testing', actions: assign(() => ({ error: null })) },
        FINISHED: { target: 'saved', actions: assign(() => forward) },
        BACK: [
          { target: 'assign', guard: context => protocolOf(context) === 'scim', actions: assign(() => backward) },
          { target: 'configure', actions: assign(() => backward) },
        ],
      },
    },
    saved: { type: 'final' },
  },
});

type SetupState = keyof typeof connectionSetupMachine.states;

function viewStep(state: SetupState): ConnectionSetupViewStep {
  switch (state) {
    case 'starting':
      return 'provider';
    case 'configuring':
      return 'configure';
    case 'testing':
      return 'test';
    case 'provider':
    case 'createApp':
    case 'attributes':
    case 'assign':
    case 'configure':
    case 'test':
    case 'saved':
      return state;
  }
}

export interface ConnectionSetupControllerOptions {
  kind: EnterpriseConnectionKind;
  providers: readonly EnterpriseConnectionProviderOption[];
  effects: ConnectionSetupEffects;
  onSaved: (connectionId: string) => void;
  onClose: () => void;
}

export interface ConnectionSetupController {
  kind: EnterpriseConnectionKind;
  step: ConnectionSetupViewStep;
  direction: 1 | -1;
  stepNumber: number;
  stepCount: number;
  form: UseFormResult<ConnectionSetupValues>;
  providers: readonly EnterpriseConnectionProviderOption[];
  provider: EnterpriseConnectionProviderOption | null;
  setup: EnterpriseConnectionSetup | null;
  testRuns: EnterpriseConnectionTestRun[];
  selectedRun: EnterpriseConnectionTestRun | null;
  errorMessage: string | undefined;
  isPending: boolean;
  isRefreshing: boolean;
  canContinue: boolean;
  canClose: boolean;
  onProviderChange: (provider: string) => void;
  onConfigModeChange: (mode: ConnectionSetupConfigMode) => void;
  onSubmit: (event: { preventDefault: () => void }) => void;
  onBack: () => void;
  onRefresh: () => void;
  onSelectRun: (runId: string) => void;
  onDone: () => void;
  onOpenChange: (open: boolean) => void;
}

export function useConnectionSetupController({
  kind,
  providers,
  effects,
  onSaved,
  onClose,
}: ConnectionSetupControllerOptions): ConnectionSetupController {
  const m = useMessages('organizationProfile').access.setup;
  const errorText = useErrorText();
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [snapshot, send, actor] = useMachine(connectionSetupMachine, {
    context: {
      kind,
      start: (setupKind, provider) => effects.onStartConnection(setupKind, provider).then(fillSavedSettings),
      configure: effects.onConfigureConnection,
      test: effects.onTestConnection,
    },
  });
  const { context } = snapshot;
  const form = useForm<ConnectionSetupValues, void>({
    initialValues: {
      provider: null,
      configMode: 'metadata',
      metadataUrl: '',
      idpSsoUrl: '',
      idpEntityId: '',
      idpCertificate: '',
      discoveryUrl: '',
      clientId: '',
      clientSecret: '',
    },
    fields: {
      metadataUrl: { validate: url => (url !== '' && !isHttpsUrl(url) ? invalidUrl() : undefined) },
      idpSsoUrl: { validate: url => (url !== '' && !isHttpsUrl(url) ? invalidUrl() : undefined) },
      discoveryUrl: { validate: url => (url !== '' && !isHttpsUrl(url) ? invalidUrl() : undefined) },
    },
    errorFallback: m.error,
    onSubmit: () =>
      context.setup
        ? effects.onFinishConnection(kind, context.setup.connectionId)
        : Promise.reject(new Error('The connection was not started')),
    onSuccess: () => send({ type: 'FINISHED' }),
  });

  function invalidUrl() {
    return { type: 'error' as const, message: m.configure.invalidUrl };
  }

  function fillSavedSettings(started: EnterpriseConnectionSetup) {
    if (started.protocol === 'saml') {
      form.setValue('metadataUrl', started.metadataUrl);
      form.setValue('idpSsoUrl', started.idpSsoUrl);
      form.setValue('idpEntityId', started.idpEntityId);
      form.setValue('idpCertificate', started.idpCertificate);
    }
    if (started.protocol === 'oidc') {
      form.setValue('discoveryUrl', started.discoveryUrl);
      form.setValue('clientId', started.clientId);
      form.setValue('clientSecret', started.clientSecret);
    }
    return started;
  }

  const selectedProvider = providers.find(option => option.provider === form.values.provider) ?? null;
  const next = { type: 'NEXT', provider: selectedProvider, values: form.values } as const;
  const state = snapshot.value;
  const step = viewStep(state);
  const sharedProtocol = providers.every(option => option.protocol === providers[0]?.protocol)
    ? (providers[0]?.protocol ?? null)
    : null;
  const steps = connectionSetupSteps(context.provider?.protocol ?? selectedProvider?.protocol ?? sharedProtocol);
  const isBusy = state === 'starting' || state === 'configuring' || form.isSubmitting;

  return {
    kind,
    step,
    direction: context.direction,
    stepNumber: step === 'saved' ? steps.length : steps.indexOf(step) + 1,
    stepCount: steps.length,
    form,
    providers,
    provider: context.provider,
    setup: context.setup,
    testRuns: context.testRuns,
    selectedRun: context.testRuns.find(run => run.id === selectedRunId) ?? context.testRuns[0] ?? null,
    errorMessage: context.error ? errorText(context.error, m.error) : form.error,
    isPending: isBusy,
    isRefreshing: state === 'testing',
    canContinue: state === 'test' ? !form.isSubmitting : actor.can(next),
    canClose: !isBusy,
    onProviderChange: provider => form.setValue('provider', provider),
    onConfigModeChange: mode => form.setValue('configMode', mode),
    onSubmit: event => {
      if (state === 'test') {
        form.handleSubmit(event);
        return;
      }
      event.preventDefault();
      send(next);
    },
    onBack: () => send({ type: 'BACK' }),
    onRefresh: () => send({ type: 'REFRESH' }),
    onSelectRun: setSelectedRunId,
    onDone: () => {
      if (context.setup) {
        onSaved(context.setup.connectionId);
      }
      onClose();
    },
    onOpenChange: open => {
      if (open || isBusy) {
        return;
      }
      if (state === 'saved' && context.setup) {
        onSaved(context.setup.connectionId);
      }
      onClose();
    },
  };
}
