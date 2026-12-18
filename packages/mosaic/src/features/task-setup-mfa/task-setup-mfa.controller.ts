import { isReverificationCancelledError } from '@clerk/shared/error';
import { useEffect } from 'react';

import type { FlowDirection } from '../../components/flow';
import { usePendingAction } from '../../hooks/use-pending-action';
import { type ErrorDescription, fill, useErrorText, useMessages } from '../../localization';
import { setup } from '../../machine/setup';
import type { DoneInvokeEvent } from '../../machine/types';
import { useMachine } from '../../machine/use-machine';
import type { HostUrl } from '../../routing/window-location';
import { useWindowUrl } from '../../routing/window-location';
import { downloadBackupCodes } from '../../utils/backup-codes';
import { toLocalizableError } from '../../utils/errors';
import { CODE_RESEND_SECONDS } from '../../utils/verification';
import type { ReverificationController } from '../reverification';
import { CLOSED_REVERIFICATION, waitsOnUser } from '../reverification';
import type { SmsEnrollmentResult } from '../user-profile/user-profile-mfa-section/user-profile-mfa-section.types';
import type {
  AuthenticatorSetup,
  TaskSetupMfaMethod,
  TaskSetupMfaModel,
  TaskSetupMfaStep,
} from './task-setup-mfa.types';
import type { TaskSetupMfaViewProps } from './task-setup-mfa.view';

export type TaskSetupMfaReadyModel = Extract<TaskSetupMfaModel, { status: 'ready' }>;

interface TaskSetupMfaHoldContext {
  /**
   * The model the action started from. `setActive` and `signOut` leave Clerk without a session until their navigation
   * ends, so the live model reports `loading` or `unavailable` while the action is still in flight.
   */
  frozenModel: TaskSetupMfaReadyModel | null;
  /** Resolves to the action the card already started, so the card stays the owner of its pending state and errors. */
  action: () => Promise<unknown>;
  /**
   * The page the action started on. A sign-out holds the card until the page is another, unless it resolves to `stay`,
   * having landed on the page it started on.
   */
  startedOn: HostUrl | undefined;
  /** A method was added, so Clerk has ended the task and only the card still shows it, with the backup codes. */
  enrolled: boolean;
}

type TaskSetupMfaHoldEvent =
  | {
      type: 'ENROLL' | 'COMPLETE' | 'SIGN_OUT';
      frozenModel: TaskSetupMfaReadyModel;
      action: () => Promise<unknown>;
      startedOn: HostUrl | undefined;
    }
  | { type: 'PAGE_CHANGED' };

type TaskSetupMfaStartEvent = Exclude<TaskSetupMfaHoldEvent, { type: 'PAGE_CHANGED' }>;

const hold = setup<TaskSetupMfaHoldContext, TaskSetupMfaHoldEvent>();

const startAction = hold.assign<TaskSetupMfaStartEvent>((_, event) => ({
  frozenModel: event.frozenModel,
  action: event.action,
  startedOn: event.startedOn,
}));
const signOutFrom = { SIGN_OUT: { target: 'signingOut' as const, actions: startAction } };
const startActions = { ENROLL: { target: 'enrolling' as const, actions: startAction }, ...signOutFrom };
const release = { target: 'idle' as const, actions: hold.assign(() => ({ frozenModel: null, enrolled: false })) };
const backToCodes = { target: 'enrolled' as const, guard: (context: TaskSetupMfaHoldContext) => context.enrolled };

const taskSetupMfaHoldMachine = hold.createMachine({
  id: 'taskSetupMfaHold',
  initial: 'idle',
  context: {
    frozenModel: null,
    action: () => Promise.resolve(),
    startedOn: undefined,
    enrolled: false,
  },
  states: {
    idle: { on: startActions },
    // Clerk ends the task in the response that adds the method, before the action resolves. A sign-out from a
    // reverification prompt takes the card over from the action waiting on it.
    enrolling: {
      on: signOutFrom,
      invoke: hold.fromPromise(context => context.action(), {
        onDone: [
          {
            target: 'enrolled',
            guard: (_, event) => event.output === true,
            actions: hold.assign(() => ({ enrolled: true })),
          },
          release,
        ],
        onError: release,
      }),
    },
    // Clerk has ended the task, but the user leaves only once they choose Continue after saving their backup codes.
    enrolled: { on: { COMPLETE: { target: 'completing', actions: startAction }, ...signOutFrom } },
    completing: {
      invoke: hold.fromPromise(context => context.action(), {
        onDone: { target: 'completed', actions: hold.assign(() => ({ enrolled: false })) },
        onError: { target: 'enrolled' },
      }),
    },
    completed: { on: startActions },
    signingOut: {
      invoke: hold.fromPromise(context => context.action(), {
        onDone: [{ target: 'signedOut', guard: (_, event) => event.output !== 'stay' }, release],
        onError: [backToCodes, release],
      }),
    },
    // A host router can settle the sign-out's navigation before the next page renders, so the card stays as the
    // click left it until the page is another. A host that keeps the card mounted gets it back, usable.
    signedOut: { on: { PAGE_CHANGED: release } },
  },
});

export interface TaskSetupMfaHold {
  model: TaskSetupMfaModel;
  /** An action runs, or a sign-out has not left the page yet. */
  isBusy: boolean;
  /** A sign-out runs, or has run and the page has not changed yet. */
  isSigningOut: boolean;
  /** Adding a method, Continue or a sign-out runs, or the backup codes wait for Continue, so the card keeps the task Clerk has ended. */
  keepsTask: boolean;
}

/**
 * Holds the card still from adding a method until the user leaves. Clerk ends the task as soon as a method is added, but
 * the card keeps the backup codes up until Continue, as `ui`'s task does. After Continue succeeds it holds for
 * as long as the live model is still `loading`, and after a sign-out succeeds it holds until the page changes, or
 * settles on the page it started on. A failed action before a method is added drops that model, so a later wait shows
 * the caller's `fallback` again.
 *
 * The reverification controllers stay live, because the action is what opens and closes them, until a sign-out
 * closes them.
 */
export function useTaskSetupMfaHold(liveModel: TaskSetupMfaModel): TaskSetupMfaHold {
  const [snapshot, send] = useMachine(taskSetupMfaHoldMachine);
  const page = useWindowUrl(true);
  // As the modal host closes a modal: the page is derived at render, and the machine hears it from an effect.
  const leftPage = snapshot.value === 'signedOut' && snapshot.context.startedOn !== page;
  useEffect(() => {
    if (leftPage) {
      send({ type: 'PAGE_CHANGED' });
    }
  }, [leftPage, send]);
  const isSigningOut = snapshot.value === 'signingOut' || (snapshot.value === 'signedOut' && !leftPage);
  const keepsTask =
    snapshot.value === 'enrolling' || snapshot.value === 'enrolled' || snapshot.value === 'completing' || isSigningOut;
  const isBusy =
    snapshot.value === 'enrolling' ||
    snapshot.value === 'completing' ||
    isSigningOut ||
    (snapshot.value === 'completed' && liveModel.status === 'loading');
  const model = (isBusy || keepsTask ? snapshot.context.frozenModel : null) ?? liveModel;

  if (model.status !== 'ready') {
    return { model, isBusy, isSigningOut, keepsTask };
  }

  const start = (type: TaskSetupMfaStartEvent['type'], action: () => Promise<unknown>) =>
    send({ type, frozenModel: model, action, startedOn: page });
  const enroll = <TArgs extends unknown[], TResult>(
    action: ((...args: TArgs) => Promise<TResult>) | undefined,
    enrolled: (result: TResult) => boolean,
  ) =>
    action &&
    ((...args: TArgs) => {
      const result = action(...args);
      start('ENROLL', () => result.then(enrolled));
      return result;
    });
  const smsEnrolled = (result: SmsEnrollmentResult) => result.status === 'complete';
  const live = liveModel.status === 'ready' ? liveModel : model;
  const prompt = (controller: ReverificationController) => (isSigningOut ? CLOSED_REVERIFICATION : controller);

  return {
    isBusy,
    isSigningOut,
    keepsTask,
    model: {
      ...model,
      createPhoneReverification: prompt(live.createPhoneReverification),
      enrollSmsReverification: prompt(live.enrollSmsReverification),
      authenticatorReverification: prompt(live.authenticatorReverification),
      enrollPhoneNumber: enroll(model.enrollPhoneNumber, smsEnrolled),
      enrollSms: enroll(model.enrollSms, smsEnrolled),
      verifyAuthenticator: enroll(model.verifyAuthenticator, () => true),
      onComplete: () => {
        const complete = model.onComplete();
        start('COMPLETE', () => complete);
        return complete;
      },
      onSignOut: () => {
        const signOut = model.onSignOut();
        start('SIGN_OUT', () => signOut);
        return signOut;
      },
    },
  };
}

type TaskAction = 'prepareAuthenticator' | 'verifyAuthenticator' | 'sms' | 'resend' | 'copy' | 'complete';

type SmsFlow = {
  kind: 'sms';
  step: 'select' | 'phone' | 'verify';
  origin: 'existing' | 'new';
  selectedPhoneId: string;
  phoneId?: string;
  phoneNumber: string;
  code: string;
  error?: ErrorDescription;
};

type TaskFlow =
  | { kind: 'start' }
  | { kind: 'select'; error?: ErrorDescription }
  | { kind: 'authenticator'; setup: AuthenticatorSetup; code: string; error?: ErrorDescription }
  | SmsFlow
  | {
      kind: 'success';
      method: TaskSetupMfaMethod;
      codes: readonly string[];
      copied: boolean;
      error?: ErrorDescription;
    };

type ResolvedFlow = Exclude<TaskFlow, { kind: 'start' }>;

interface TaskContext {
  flow: TaskFlow;
  initialFlow: ResolvedFlow;
  startsWithAuthenticator: boolean;
  direction: FlowDirection;
  savedSetup?: AuthenticatorSetup;
  pending?: TaskAction;
  frozenModel?: TaskSetupMfaReadyModel;
  resendSeconds: number;
  prepareAuthenticator: () => Promise<ResolvedFlow>;
  run: () => Promise<ResolvedFlow>;
}

type TaskEvent =
  | { type: 'SELECT_SMS'; flow: SmsFlow }
  | { type: 'RESUME_AUTHENTICATOR'; setup: AuthenticatorSetup }
  | { type: 'ADD_PHONE' }
  | { type: 'BACK'; hasPhones: boolean }
  | { type: 'EDIT_PHONE_ID'; value: string }
  | { type: 'EDIT_PHONE_NUMBER'; value: string }
  | { type: 'EDIT_CODE'; value: string }
  | { type: 'TICK' }
  | { type: 'RUN'; key: TaskAction; model: TaskSetupMfaReadyModel; run: () => Promise<ResolvedFlow> };

const { createMachine, assign, fromPromise } = setup<TaskContext, TaskEvent>();
const REVERIFIABLE_ACTIONS: readonly TaskAction[] = ['sms', 'prepareAuthenticator'];

function resolve(context: TaskContext): ResolvedFlow {
  return context.flow.kind === 'start' ? context.initialFlow : context.flow;
}

function smsFlow(phones: readonly { id: string }[]): SmsFlow {
  return {
    kind: 'sms',
    step: phones.length > 0 ? 'select' : 'phone',
    origin: phones.length > 0 ? 'existing' : 'new',
    selectedPhoneId: phones[0]?.id ?? '',
    phoneNumber: '',
    code: '',
  };
}

function withSms(context: TaskContext, update: (flow: SmsFlow) => SmsFlow): Partial<TaskContext> {
  const flow = resolve(context);
  return flow.kind === 'sms' ? { flow: update(flow) } : {};
}

function settle(context: TaskContext, output: ResolvedFlow): Partial<TaskContext> {
  const startsCountdown =
    context.pending === 'resend' || (context.pending === 'sms' && output.kind === 'sms' && output.step === 'verify');
  return {
    flow: output,
    direction: 1,
    savedSetup: output.kind === 'authenticator' ? output.setup : context.savedSetup,
    pending: undefined,
    frozenModel: undefined,
    resendSeconds: startsCountdown ? CODE_RESEND_SECONDS : context.resendSeconds,
  };
}

function fail(context: TaskContext, error: unknown): Partial<TaskContext> {
  const flow = resolve(context);
  if (isReverificationCancelledError(error)) {
    return { flow, pending: undefined, frozenModel: undefined };
  }
  return { flow: { ...flow, error: toLocalizableError(error) }, pending: undefined, frozenModel: undefined };
}

const tick = { actions: assign(context => ({ resendSeconds: Math.max(0, context.resendSeconds - 1) })) };

const taskSetupMfaMachine = createMachine({
  id: 'taskSetupMfa',
  initial: context => (context.startsWithAuthenticator ? 'preparing' : 'idle'),
  context: {
    flow: { kind: 'start' },
    initialFlow: { kind: 'select' },
    startsWithAuthenticator: false,
    direction: 1,
    resendSeconds: 0,
    prepareAuthenticator: () => Promise.resolve({ kind: 'select' }),
    run: () => Promise.resolve({ kind: 'select' }),
  },
  states: {
    preparing: {
      invoke: fromPromise(context => context.prepareAuthenticator(), {
        onDone: {
          target: 'idle',
          actions: assign<DoneInvokeEvent<ResolvedFlow>>((context, event) => settle(context, event.output)),
        },
        onError: { target: 'idle', actions: assign((context, event) => fail(context, event.error)) },
      }),
    },
    idle: {
      on: {
        TICK: tick,
        SELECT_SMS: { actions: assign((_, event) => ({ flow: event.flow, direction: 1 })) },
        RESUME_AUTHENTICATOR: {
          actions: assign((_, event) => ({
            flow: { kind: 'authenticator', setup: event.setup, code: '' },
            direction: 1,
          })),
        },
        ADD_PHONE: {
          actions: assign(context => ({
            ...withSms(context, flow => ({
              ...flow,
              step: 'phone',
              origin: 'new',
              phoneId: undefined,
              phoneNumber: '',
              code: '',
              error: undefined,
            })),
            direction: 1,
          })),
        },
        BACK: {
          actions: assign((context, event) => {
            const flow = resolve(context);
            if (flow.kind === 'sms' && flow.step === 'verify') {
              return {
                flow: { ...flow, step: flow.origin === 'new' ? 'phone' : 'select', code: '', error: undefined },
                direction: -1,
              };
            }
            if (flow.kind === 'sms' && flow.step === 'phone' && event.hasPhones) {
              return {
                flow: { ...flow, step: 'select', origin: 'existing', phoneId: undefined, error: undefined },
                direction: -1,
              };
            }
            return { flow: { kind: 'select' }, direction: -1 };
          }),
        },
        EDIT_PHONE_ID: {
          actions: assign((context, event) =>
            withSms(context, flow => ({
              ...flow,
              selectedPhoneId: event.value,
              phoneId: undefined,
              origin: 'existing',
            })),
          ),
        },
        EDIT_PHONE_NUMBER: {
          actions: assign((context, event) =>
            withSms(context, flow => ({
              ...flow,
              phoneNumber: event.value,
              phoneId: event.value === flow.phoneNumber ? flow.phoneId : undefined,
            })),
          ),
        },
        EDIT_CODE: {
          actions: assign((context, event) => {
            const flow = resolve(context);
            return flow.kind === 'sms' || flow.kind === 'authenticator' ? { flow: { ...flow, code: event.value } } : {};
          }),
        },
        RUN: {
          target: 'busy',
          actions: assign((context, event) => {
            const flow = resolve(context);
            return {
              flow: { ...flow, error: undefined },
              pending: event.key,
              frozenModel: event.model,
              run: event.run,
            };
          }),
        },
      },
    },
    busy: {
      on: { TICK: tick },
      invoke: fromPromise(context => context.run(), {
        onDone: [
          { target: 'completed', guard: context => context.pending === 'complete' },
          {
            target: 'idle',
            actions: assign<DoneInvokeEvent<ResolvedFlow>>((context, event) => settle(context, event.output)),
          },
        ],
        onError: { target: 'idle', actions: assign((context, event) => fail(context, event.error)) },
      }),
    },
    // Continue keeps its pending state once the user has left the task, as reset-password's submit does.
    completed: {},
  },
});

function initialFlowFor(model: TaskSetupMfaReadyModel): ResolvedFlow {
  if (model.methods.length === 1 && model.methods[0] === 'sms') {
    return smsFlow(model.phones);
  }
  return { kind: 'select' };
}

function stepFor(flow: ResolvedFlow, reverifying: boolean): TaskSetupMfaStep {
  if (reverifying) {
    return 'verify';
  }
  return flow.kind;
}

export interface TaskSetupMfaControllerOptions {
  /** The hold's sign-out, which outlasts the click's own run until the page changes (`isSigningOut`). */
  isSigningOut?: boolean;
}

export function useTaskSetupMfaController(
  model: TaskSetupMfaReadyModel,
  { isSigningOut = false }: TaskSetupMfaControllerOptions = {},
): TaskSetupMfaViewProps {
  const errorText = useErrorText();
  const m = useMessages('taskSetupMfa').success;
  const signOut = usePendingAction<'signOut'>();
  const prepareAuthenticator = async (): Promise<ResolvedFlow> => {
    if (!model.createAuthenticator) {
      return { kind: 'select' };
    }
    const setup = await model.createAuthenticator();
    return { kind: 'authenticator', setup, code: '' };
  };
  const [{ context, value }, send] = useMachine(taskSetupMfaMachine, {
    context: {
      initialFlow: initialFlowFor(model),
      startsWithAuthenticator: model.methods.length === 1 && model.methods[0] === 'authenticator',
      prepareAuthenticator,
    },
  });
  const isSignOutPending = signOut.isPending || isSigningOut;
  const isBusy = value !== 'idle' || isSignOutPending;
  const pending = value === 'preparing' ? 'prepareAuthenticator' : context.pending;
  const flow = resolve(context);
  const { resendSeconds } = context;
  const hasPhones = model.phones.length > 0;
  const fileValues = { applicationName: model.applicationName, identifier: model.identifier };

  useEffect(() => {
    if (resendSeconds === 0) {
      return;
    }
    const timer = setTimeout(() => send({ type: 'TICK' }), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds, send]);

  const run = (key: TaskAction, action: () => Promise<ResolvedFlow>) => {
    if (!isBusy) {
      send({ type: 'RUN', key, model, run: action });
    }
  };

  const reverification =
    [model.createPhoneReverification, model.enrollSmsReverification].find(controller => controller.visible) ??
    model.authenticatorReverification;
  const reverifying = pending !== undefined && REVERIFIABLE_ACTIONS.includes(pending) && reverification.visible;

  const select = (method: TaskSetupMfaMethod) => {
    if (isBusy) {
      return;
    }
    if (method === 'sms') {
      send({ type: 'SELECT_SMS', flow: smsFlow(model.phones) });
    } else if (context.savedSetup) {
      send({ type: 'RESUME_AUTHENTICATOR', setup: context.savedSetup });
    } else {
      run('prepareAuthenticator', prepareAuthenticator);
    }
  };

  const back = () => send({ type: 'BACK', hasPhones });

  const submitSms = (code?: string) => {
    const { enrollSms, enrollPhoneNumber } = model;
    if (!enrollSms || flow.kind !== 'sms') {
      return;
    }
    const current = flow;
    run('sms', async () => {
      const phoneId = current.step === 'phone' ? current.phoneId : (current.phoneId ?? current.selectedPhoneId);
      let result: SmsEnrollmentResult;
      if (phoneId) {
        result = await enrollSms(phoneId, code ?? (current.step === 'verify' ? current.code : undefined));
      } else if (current.step === 'phone' && enrollPhoneNumber) {
        result = await enrollPhoneNumber(current.phoneNumber);
      } else {
        return current;
      }
      if (result.status === 'needsVerification') {
        return {
          ...current,
          step: 'verify',
          phoneId: result.phone.id,
          phoneNumber: result.phone.phoneNumber,
          code: '',
          error: undefined,
        };
      }
      return { kind: 'success', method: 'sms', codes: result.backupCodes, copied: false };
    });
  };

  const resendSms = () => {
    const resend = model.resendSms;
    if (flow.kind !== 'sms' || !flow.phoneId || !resend || resendSeconds > 0) {
      return;
    }
    const current = flow;
    run('resend', async () => {
      await resend(current.phoneId ?? '');
      return { ...current, error: undefined };
    });
  };

  const verifyAuthenticator = (code: string) => {
    const verify = model.verifyAuthenticator;
    if (!verify || flow.kind !== 'authenticator') {
      return;
    }
    run('verifyAuthenticator', async () => {
      const result = await verify(code);
      return { kind: 'success', method: 'authenticator', codes: result.backupCodes, copied: false };
    });
  };

  const success = flow.kind === 'success' ? flow : undefined;

  const copy = () => {
    if (!success?.codes.length) {
      return;
    }
    const current = success;
    run('copy', async () => {
      await navigator.clipboard.writeText(current.codes.join('\n'));
      return { ...current, copied: true, error: undefined };
    });
  };

  const download = () => {
    if (!success?.codes.length) {
      return;
    }
    downloadBackupCodes({
      codes: success.codes,
      fileName: fill(m.fileName, fileValues),
      intro: fill(m.fileIntro, fileValues),
      instructions: m.fileInstructions,
    });
  };

  const complete = () => {
    if (!success) {
      return;
    }
    const current = success;
    run('complete', async () => {
      await model.onComplete();
      return current;
    });
  };

  const shown = context.frozenModel ?? model;
  const errorMessage = 'error' in flow && flow.error ? errorText(flow.error) : undefined;
  const sms = flow.kind === 'sms' ? flow : undefined;
  const authenticator = flow.kind === 'authenticator' ? flow : undefined;

  return {
    step: stepFor(flow, reverifying),
    direction: context.direction,
    renderBranding: model.renderBranding,
    applicationLogo: model.applicationLogo,
    reverification,
    select: {
      methods: shown.methods,
      pendingMethod: pending === 'prepareAuthenticator' ? 'authenticator' : undefined,
      isDisabled: isSignOutPending,
      errorMessage: flow.kind === 'select' ? errorMessage : undefined,
      onSelect: select,
    },
    sms: {
      step: sms?.step ?? 'select',
      direction: context.direction,
      phoneNumbers: shown.phones,
      selectedPhoneId: sms?.selectedPhoneId ?? '',
      onSelectedPhoneIdChange: phoneId => send({ type: 'EDIT_PHONE_ID', value: phoneId }),
      onAddPhone: () => send({ type: 'ADD_PHONE' }),
      onBack: back,
      phoneNumber: sms?.phoneNumber ?? '',
      onPhoneNumberChange: phoneNumber => send({ type: 'EDIT_PHONE_NUMBER', value: phoneNumber }),
      code: sms?.code ?? '',
      onCodeChange: code => send({ type: 'EDIT_CODE', value: code }),
      onSubmit: submitSms,
      onResend: resendSms,
      isPending: pending === 'sms',
      isResending: pending === 'resend',
      resendSeconds,
      errorMessage: sms ? errorMessage : undefined,
    },
    authenticator: authenticator
      ? {
          setup: authenticator.setup,
          code: authenticator.code,
          onCodeChange: code => send({ type: 'EDIT_CODE', value: code }),
          onSubmit: verifyAuthenticator,
          onBack: back,
          isPending: pending === 'verifyAuthenticator',
          errorMessage,
        }
      : undefined,
    success: {
      method: success?.method ?? 'authenticator',
      codes: success?.codes ?? [],
      copied: success?.copied ?? false,
      onCopy: copy,
      onDownload: download,
      onContinue: complete,
      pendingAction: pending === 'copy' || pending === 'complete' ? pending : undefined,
      isDisabled: isSignOutPending,
      errorMessage: success ? errorMessage : undefined,
    },
    signOut: {
      identifier: model.identifier,
      onSignOut: () => void signOut.run('signOut', model.onSignOut),
      // While the reverification prompt waits on the user rather than on Clerk, the user can still leave it, as closing
      // `ui`'s prompt allows. Once verified, the action runs again and would add the method after a sign-out.
      isDisabled: isSignOutPending || (isBusy && !waitsOnUser(reverification)),
      errorMessage: signOut.error,
    },
  };
}
