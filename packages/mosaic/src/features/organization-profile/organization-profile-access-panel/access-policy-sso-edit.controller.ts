import type { FormEvent } from 'react';

import { useForm } from '../../../components/form';
import type { ErrorDescription } from '../../../localization';
import { useErrorText, useMessages } from '../../../localization';
import { setup } from '../../../machine/setup';
import type { DoneInvokeEvent } from '../../../machine/types';
import { useMachine } from '../../../machine/use-machine';
import { toLocalizableError } from '../../../utils/errors';
import type { AccessConnection, AccessSsoSetupData, ConnectionTestResult } from './access.types';

interface PolicySsoEditContext {
  direction: 1 | -1;
  afterSave: 'test' | 'close';
  needsEnable: boolean;
  testUrl: string;
  result: ConnectionTestResult | null;
  saveError: ErrorDescription | undefined;
  testError: ErrorDescription | undefined;
  saveConnection: () => Promise<AccessConnection | undefined>;
  enableConnection: (() => Promise<AccessConnection>) | undefined;
  startTest: (() => Promise<string>) | undefined;
  runTest: () => Promise<ConnectionTestResult | undefined>;
  onSaved: (connection: AccessConnection | undefined, target: 'test' | 'close') => void;
  onClose: () => void;
}

type PolicySsoEditEvent =
  | { type: 'SUBMIT'; validName: boolean; isDirty: boolean; needsSave: boolean; needsEnable: boolean }
  | { type: 'BACK' }
  | { type: 'START_TEST' }
  | { type: 'RUN_TEST' };

const { createMachine, assign, fromPromise } = setup<PolicySsoEditContext, PolicySsoEditEvent>();

const initialContext: PolicySsoEditContext = {
  direction: 1,
  afterSave: 'test',
  needsEnable: false,
  testUrl: '',
  result: null,
  saveError: undefined,
  testError: undefined,
  saveConnection: () => Promise.resolve(undefined),
  enableConnection: undefined,
  startTest: undefined,
  runTest: () => Promise.resolve(undefined),
  onSaved: () => undefined,
  onClose: () => undefined,
};

const policySsoEditMachine = createMachine({
  initial: 'settings',
  context: initialContext,
  states: {
    settings: {
      on: {
        SUBMIT: [
          {
            guard: (_, event) => event.type === 'SUBMIT' && event.validName && event.isDirty,
            target: 'saving',
            actions: assign(() => ({ direction: 1 as const, afterSave: 'test' as const, saveError: undefined })),
          },
          {
            guard: (_, event) => event.type === 'SUBMIT' && event.validName,
            target: 'test',
            actions: assign(() => ({ direction: 1 as const, saveError: undefined })),
          },
        ],
      },
    },
    saving: {
      invoke: fromPromise(context => context.saveConnection(), {
        onDone: [
          {
            guard: context => context.afterSave === 'close' && context.needsEnable && Boolean(context.enableConnection),
            target: 'enabling',
            actions: (context, event) => context.onSaved(event.output, 'test'),
          },
          {
            guard: context => context.afterSave === 'close',
            target: 'done',
            actions: (context, event) => context.onSaved(event.output, 'close'),
          },
          {
            target: 'test',
            actions: [
              assign(() => ({ saveError: undefined })),
              (context, event) => context.onSaved(event.output, 'test'),
            ],
          },
        ],
        onError: [
          {
            guard: context => context.afterSave === 'close',
            target: 'test',
            actions: assign((_, event) => ({ saveError: toLocalizableError(event.error) })),
          },
          {
            target: 'settings',
            actions: assign((_, event) => ({ saveError: toLocalizableError(event.error) })),
          },
        ],
      }),
    },
    test: {
      on: {
        BACK: {
          target: 'settings',
          actions: assign(() => ({ direction: -1 as const, saveError: undefined, testError: undefined })),
        },
        START_TEST: {
          guard: context => Boolean(context.startTest),
          target: 'startingTest',
          actions: assign(() => ({ result: null, testError: undefined })),
        },
        RUN_TEST: {
          target: 'testing',
          actions: assign(() => ({ testError: undefined })),
        },
        SUBMIT: [
          {
            guard: (_, event) => event.type === 'SUBMIT' && event.needsSave,
            target: 'saving',
            actions: assign((_, event) => ({
              afterSave: 'close' as const,
              needsEnable: event.type === 'SUBMIT' && event.needsEnable,
              saveError: undefined,
            })),
          },
          {
            guard: (context, event) =>
              event.type === 'SUBMIT' && event.needsEnable && Boolean(context.enableConnection),
            target: 'enabling',
            actions: assign(() => ({ saveError: undefined })),
          },
          {
            target: 'done',
            actions: context => context.onClose(),
          },
        ],
      },
    },
    startingTest: {
      invoke: fromPromise(context => (context.startTest ? context.startTest() : Promise.resolve('')), {
        onDone: {
          target: 'test',
          actions: assign<DoneInvokeEvent<string>>((_, event) => ({ testUrl: event.output, testError: undefined })),
        },
        onError: {
          target: 'test',
          actions: assign((_, event) => ({ testError: toLocalizableError(event.error) })),
        },
      }),
    },
    testing: {
      invoke: fromPromise(context => context.runTest(), {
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
      }),
    },
    enabling: {
      invoke: fromPromise(
        context => (context.enableConnection ? context.enableConnection() : Promise.resolve(undefined)),
        {
          onDone: {
            target: 'done',
            actions: context => context.onClose(),
          },
          onError: {
            target: 'test',
            actions: assign((_, event) => ({ saveError: toLocalizableError(event.error) })),
          },
        },
      ),
    },
    done: { type: 'final' },
  },
});

function toEditStepState(stateValue: string, afterSave: 'test' | 'close') {
  const isSaving = stateValue === 'saving' || stateValue === 'enabling';
  const isTesting = stateValue === 'testing' || stateValue === 'startingTest';
  const step =
    stateValue === 'settings' || (stateValue === 'saving' && afterSave === 'test')
      ? ('settings' as const)
      : ('test' as const);
  return {
    isSaving,
    isTesting,
    pending: isSaving || isTesting,
    step,
  };
}

export function useAccessPolicySsoEditController({
  data,
  connection,
  onClose,
}: {
  data: AccessSsoSetupData;
  connection: AccessConnection;
  onClose: () => void;
}) {
  const m = useMessages('organizationProfile').access;
  const errorText = useErrorText();

  const form = useForm({
    initialValues: connection.configuration,
    onSubmit: () => Promise.resolve(),
  });

  const enableSso = data.onEnableSso;
  const startSsoTest = data.onStartSsoTest;

  const [state, send, actor] = useMachine(policySsoEditMachine, {
    context: {
      saveConnection: () =>
        data.onSaveSso?.({ ...form.values, name: form.values.name.trim() }, connection.id) ??
        Promise.resolve(undefined),
      enableConnection: enableSso ? () => enableSso(connection.id) : undefined,
      startTest: startSsoTest ? () => startSsoTest(connection.id) : undefined,
      runTest: () => data.onTestSso?.(connection.id) ?? Promise.resolve(undefined),
      onSaved: (updated, target) => {
        if (updated) {
          form.reset(updated.configuration);
        }
        if (target === 'close') {
          onClose();
        }
      },
      onClose,
    },
  });

  const { isSaving, isTesting, pending, step } = toEditStepState(state.value, state.context.afterSave);
  const validName = Boolean(form.values.name.trim());
  const needsEnable = connection.status === 'inactive' && Boolean(state.context.result?.success);
  const submitPayload = {
    type: 'SUBMIT' as const,
    validName,
    isDirty: form.isDirty,
    needsSave: form.isDirty,
    needsEnable,
  };

  const canContinue = !pending && step === 'settings' && actor.can(submitPayload);
  const canSave = !pending && step === 'test' && validName;

  const saveError = state.context.saveError ? errorText(state.context.saveError, m.saveError) : undefined;
  const testError = state.context.testError ? errorText(state.context.testError, m.testError) : undefined;

  return {
    data,
    connection,
    form,
    step,
    direction: state.context.direction,
    testUrl: state.context.testUrl,
    result: state.context.result,
    pending,
    isSaving,
    isTesting,
    canContinue,
    canSave,
    saveError,
    testError,
    onModeChange: (value: string) => {
      if (value === 'metadata' || value === 'file' || value === 'manual') {
        form.setValue('mode', value);
      }
    },
    onStartTest: startSsoTest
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
      if (!pending) {
        send({ type: 'BACK' });
      }
    },
    onSubmit: (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!pending && (step === 'settings' ? canContinue : canSave)) {
        send(submitPayload);
      }
    },
    onOpenChange: (open: boolean) => {
      if (!open && !pending) {
        onClose();
      }
    },
  };
}

export type AccessPolicySsoEditController = ReturnType<typeof useAccessPolicySsoEditController>;
