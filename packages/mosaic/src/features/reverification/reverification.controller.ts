import { isClerkRuntimeError } from '@clerk/shared/error';
import { useEffect, useMemo } from 'react';

import type { FlowDirection } from '../../components/flow';
import { useResendSeconds } from '../../hooks/use-resend-seconds';
import type { ErrorDescription } from '../../localization';
import { isLocalizableError, useErrorText, useMessages } from '../../localization';
import { setup } from '../../machine/setup';
import type { DoneInvokeEvent, ErrorInvokeEvent, StateConfig } from '../../machine/types';
import { useMachine } from '../../machine/use-machine';
import { toLocalizableErrors } from '../../utils/errors';
import { CODE_RESEND_SECONDS, isResendUnlocked, resendUnlockTime } from '../../utils/verification';
import type { ReverificationActiveModel, ReverificationModel, ReverificationScope } from './reverification.model';
import type {
  ReverificationErrorReason,
  ReverificationMethod,
  ReverificationPreparableMethod,
  ReverificationResult,
  ReverificationStep,
  ReverificationViewProps,
} from './reverification.types';
import { invalidatesPreparedCode, needsPrepare, otpChannelFor } from './reverification.utils';

type ReverificationControllerState =
  | { status: 'idle'; onCancel?: undefined }
  | { status: 'loading'; onCancel?: () => void }
  | { status: 'error'; reason: ReverificationErrorReason; onCancel?: () => void }
  | ({ status: 'ready'; onCancel?: () => void } & ReverificationViewProps)
  | ({ status: 'retrying'; onCancel?: undefined } & ReverificationViewProps);

export type ReverificationController = ReverificationControllerState & {
  /**
   * Whether reverification has a card of its own to show: a factor or an error. The pending card
   * shown before a factor exists is not counted, so a host can keep its own pending state on
   * screen until this turns true. False again as soon as the run ends or the user cancels.
   */
  visible: boolean;
};

/** The prompt a card shows once the user signs out of it, so nothing can be verified for the session being dropped. */
export const CLOSED_REVERIFICATION: ReverificationController = { status: 'idle', visible: false };

/** Whether the prompt is up and waits on the user, rather than on Clerk to check it or to run the verified action. */
export function waitsOnUser(controller: ReverificationController): boolean {
  return controller.visible && !('isPending' in controller && controller.isPending);
}

type Overlay = Extract<ReverificationStep, 'method-picker' | 'help'>;

export type ReverificationDeps = Pick<ReverificationActiveModel, 'start' | 'prepare' | 'attempt' | 'finish'>;

type RetainedPreparation = {
  method: ReverificationPreparableMethod;
  expiresAt: number;
  resendAvailableAt: number;
};

type PreparationSettlement = {
  method: ReverificationPreparableMethod;
  resendAvailableAt: number;
} & ({ status: 'sent'; reusableUntil: number | null } | { status: 'failed'; error: unknown });

type Operation =
  | { kind: 'result'; promise: Promise<ReverificationResult> }
  | { kind: 'prepare'; promise: Promise<PreparationSettlement> }
  | { kind: 'finish'; promise: Promise<void> };

interface ReverificationContext {
  scope: ReverificationScope | null;
  retainedPreparation: RetainedPreparation | null;
  operation: Operation | null;
  inputValue: string;
  errors: ErrorDescription[];
  direction: FlowDirection;
  activeMethod: ReverificationMethod | null;
  methods: readonly ReverificationMethod[];
  resendAvailableAt: number | undefined;
  submitRequested: boolean;
  frozenActiveMethodId: string | undefined;
  overlay: readonly Overlay[];
  supportEmail: string;
  deps: ReverificationDeps;
}

type ReverificationEvent =
  | { type: 'START'; scope: ReverificationScope }
  | { type: 'RESET' }
  | { type: 'TYPE'; value: string }
  | { type: 'SUBMIT' }
  | { type: 'SHOW_METHODS' }
  | { type: 'SHOW_HELP' }
  | { type: 'SELECT_METHOD'; id: string }
  | { type: 'BACK' }
  | { type: 'RESEND' };

const { createMachine, assign, fromPromise } = setup<ReverificationContext, ReverificationEvent>();

function notSeated(): Promise<never> {
  return Promise.reject(new Error('reverification deps are not seated'));
}

const unseatedDeps: ReverificationDeps = {
  start: notSeated,
  prepare: notSeated,
  attempt: notSeated,
  finish: notSeated,
};

export const RESEND_COOLDOWN_MS = CODE_RESEND_SECONDS * 1000;

function unlockResend(): Pick<ReverificationContext, 'resendAvailableAt'> {
  return { resendAvailableAt: undefined };
}

function isPasskeyAbortedError(error: unknown): boolean {
  return isClerkRuntimeError(error) && error.code === 'passkey_operation_aborted';
}

function resultPromise(ctx: ReverificationContext): Promise<ReverificationResult> {
  if (ctx.operation?.kind !== 'result') {
    throw new Error('Expected a reverification result operation');
  }
  return ctx.operation.promise;
}

function submit(ctx: ReverificationContext): Promise<ReverificationResult> {
  const method = ctx.activeMethod;
  if (!method) {
    return Promise.reject(new Error('No active method'));
  }
  return ctx.deps.attempt(method, ctx.inputValue);
}

function sameMethod(a: ReverificationMethod | null, b: ReverificationMethod | null): boolean {
  return Boolean(a && b && a.stage === b.stage && a.strategy === b.strategy && a.id === b.id);
}

function beginPreparation(ctx: ReverificationContext): Partial<ReverificationContext> {
  const method = ctx.activeMethod;
  if (!method || !needsPrepare(method)) {
    throw new Error('Expected a preparable reverification method');
  }
  const resendAvailableAt = resendUnlockTime(CODE_RESEND_SECONDS);
  const promise = ctx.deps.prepare(method).then<PreparationSettlement, PreparationSettlement>(
    result => ({ status: 'sent', method, resendAvailableAt, ...result }),
    (error: unknown) => ({ status: 'failed', method, resendAvailableAt, error }),
  );
  return {
    retainedPreparation: null,
    resendAvailableAt,
    operation: { kind: 'prepare', promise },
  };
}

function sameScope(a: ReverificationScope | null, b: ReverificationScope | null): boolean {
  return a?.runId === b?.runId && a?.sessionId === b?.sessionId;
}

function clearRun(): Partial<ReverificationContext> {
  return {
    scope: null,
    retainedPreparation: null,
    activeMethod: null,
    methods: [],
    inputValue: '',
    errors: [],
    submitRequested: false,
    overlay: [],
    frozenActiveMethodId: undefined,
    ...unlockResend(),
  };
}

const bindRun = assign<Extract<ReverificationEvent, { type: 'START' }>>((_, event) => ({
  ...clearRun(),
  scope: event.scope,
}));
const runEvents = {
  RESET: 'inactive',
  START: { target: 'starting' as const, actions: bindRun },
} as const;
const interruptionEvents = {
  RESET: { target: 'draining' as const, actions: assign(clearRun) },
  START: { target: 'draining' as const, actions: bindRun },
} as const;
const clearOperation = assign(() => ({ operation: null }));
const resumeRun = ({ context }: { context: ReverificationContext }) => ({
  target: context.scope ? ('starting' as const) : ('inactive' as const),
});

function settlePreparation(ctx: ReverificationContext, result: PreparationSettlement) {
  const method = ctx.activeMethod;
  if (method && needsPrepare(method) && !sameMethod(method, result.method)) {
    return { target: 'preparing' as const };
  }
  const matches = sameMethod(method, result.method);
  return {
    target:
      ctx.submitRequested && (result.status === 'sent' || !matches) ? ('submitting' as const) : ('verifying' as const),
    context: {
      operation: null,
      retainedPreparation:
        result.status === 'sent' && result.reusableUntil !== null
          ? { method: result.method, expiresAt: result.reusableUntil, resendAvailableAt: result.resendAvailableAt }
          : null,
      resendAvailableAt: result.status === 'sent' ? result.resendAvailableAt : undefined,
      overlay: pendingPicker(ctx) ? [] : ctx.overlay,
      errors: matches && result.status === 'failed' ? toLocalizableErrors(result.error) : ctx.errors,
      submitRequested: false,
    },
  };
}

const applyResult = assign<DoneInvokeEvent<ReverificationResult>>((_, event) => ({
  operation: null,
  retainedPreparation: null,
  methods: event.output.methods,
  activeMethod: event.output.startingMethod,
  inputValue: '',
  errors: [],
  ...unlockResend(),
  direction: 1,
}));
const afterResult = [
  {
    guard: (_: ReverificationContext, event: DoneInvokeEvent<ReverificationResult>) =>
      event.output.status === 'complete',
    target: 'finishing' as const,
    // We don't apply the result here as we want to keep the old one visible as we are finishing
  },
  {
    guard: (_: ReverificationContext, event: DoneInvokeEvent<ReverificationResult>) =>
      event.output.startingMethod === null,
    target: 'unavailable' as const,
    actions: applyResult,
  },
  {
    guard: (_: ReverificationContext, event: DoneInvokeEvent<ReverificationResult>) => {
      const method = event.output.startingMethod;
      return Boolean(method && needsPrepare(method));
    },
    target: 'preparing' as const,
    actions: applyResult,
  },
  { target: 'verifying' as const, actions: applyResult },
];

function topOverlay(ctx: ReverificationContext): Overlay | undefined {
  return ctx.overlay[ctx.overlay.length - 1];
}

function pendingPicker(ctx: ReverificationContext): boolean {
  return (
    ctx.operation?.kind === 'prepare' &&
    topOverlay(ctx) === 'method-picker' &&
    ctx.activeMethod?.id !== ctx.frozenActiveMethodId
  );
}

const factorEvents = {
  TYPE: {
    actions: assign((_, event) => ({ inputValue: event.value, errors: [] })),
  },
  SHOW_METHODS: {
    guard: ctx =>
      ctx.overlay.length === 0 && ctx.methods.filter(method => method.id !== ctx.activeMethod?.id).length > 0,
    actions: assign(ctx => ({
      overlay: ['method-picker' as const],
      direction: 1 as const,
      submitRequested: false,
      frozenActiveMethodId: ctx.activeMethod?.id,
    })),
  },
  SHOW_HELP: {
    guard: ctx => topOverlay(ctx) !== 'help' && !pendingPicker(ctx),
    actions: assign(ctx => ({
      overlay: [...ctx.overlay, 'help' as const],
      direction: 1 as const,
      submitRequested: false,
    })),
  },
  BACK: {
    guard: ctx => ctx.overlay.length > 0 && !pendingPicker(ctx),
    actions: assign(ctx => ({ overlay: ctx.overlay.slice(0, -1), direction: -1 as const })),
  },
  SELECT_METHOD: ({ context: ctx, event }) => {
    if (topOverlay(ctx) !== 'method-picker') {
      return;
    }
    const method = ctx.methods.find(candidate => candidate.id === event.id);
    if (!method) {
      return;
    }
    const selection = {
      activeMethod: method,
      inputValue: '',
      errors: [],
      direction: 1 as const,
      submitRequested: false,
    };
    if (ctx.operation?.kind === 'prepare') {
      return { context: { ...selection, overlay: needsPrepare(method) ? ctx.overlay : [] } };
    }
    const retained = ctx.retainedPreparation;
    const reusable = retained && sameMethod(method, retained.method) && retained.expiresAt > Date.now();
    const prepare = needsPrepare(method) && !reusable;
    return {
      target: prepare ? ('preparing' as const) : ('verifying' as const),
      context: {
        ...selection,
        overlay: prepare ? ctx.overlay : [],
        resendAvailableAt: reusable ? retained.resendAvailableAt : ctx.resendAvailableAt,
      },
    };
  },
  ...runEvents,
} satisfies NonNullable<StateConfig<ReverificationContext, ReverificationEvent>['on']>;

export const reverificationMachine = createMachine({
  id: 'reverification',
  initial: 'inactive',
  context: {
    scope: null,
    retainedPreparation: null,
    operation: null,
    inputValue: '',
    errors: [],
    direction: 1,
    activeMethod: null,
    methods: [],
    resendAvailableAt: undefined,
    submitRequested: false,
    frozenActiveMethodId: undefined,
    overlay: [],
    supportEmail: '',
    deps: unseatedDeps,
  },
  states: {
    inactive: {
      entry: assign(() => ({ ...clearRun(), operation: null })),
      on: { START: { target: 'starting' as const, actions: bindRun } },
    },

    starting: {
      entry: assign(ctx => ({ operation: { kind: 'result', promise: ctx.deps.start() } })),
      on: interruptionEvents,
      invoke: fromPromise(resultPromise, {
        onDone: afterResult,
        onError: { target: 'failed', actions: clearOperation },
      }),
    },

    preparing: {
      entry: assign(beginPreparation),
      on: {
        ...factorEvents,
        ...interruptionEvents,
        SUBMIT: {
          guard: ctx => ctx.overlay.length === 0,
          actions: assign(() => ({ submitRequested: true })),
        },
      },
      invoke: fromPromise(
        ctx => {
          const operation = ctx.operation;
          if (operation?.kind !== 'prepare') {
            throw new Error('Expected preparation');
          }
          return operation.promise;
        },
        { onDone: ({ context, event }) => settlePreparation(context, event.output) },
      ),
    },

    verifying: {
      always: [{ guard: ctx => ctx.activeMethod === null, target: 'unavailable' }],
      on: {
        ...factorEvents,
        SUBMIT: { target: 'submitting', guard: ctx => ctx.overlay.length === 0 },
        RESEND: {
          target: 'preparing',
          guard: ctx =>
            ctx.overlay.length === 0 &&
            Boolean(ctx.activeMethod && needsPrepare(ctx.activeMethod)) &&
            isResendUnlocked(ctx.resendAvailableAt),
          actions: assign(() => ({
            inputValue: '',
            errors: [],
            submitRequested: false,
          })),
        },
      },
    },

    submitting: {
      entry: assign(ctx => ({
        operation: { kind: 'result', promise: submit(ctx) },
        retainedPreparation:
          ctx.activeMethod && !invalidatesPreparedCode(ctx.activeMethod) ? ctx.retainedPreparation : null,
      })),
      on: interruptionEvents,
      invoke: fromPromise(resultPromise, {
        onDone: afterResult,
        onError: [
          {
            guard: (_: ReverificationContext, event: ErrorInvokeEvent) => isPasskeyAbortedError(event.error),
            target: 'verifying',
            actions: assign(() => ({ operation: null, errors: [] })),
          },
          {
            target: 'verifying',
            actions: assign((_, event) => ({ operation: null, errors: toLocalizableErrors(event.error) })),
          },
        ],
      }),
    },

    unavailable: {
      on: runEvents,
    },

    failed: {
      on: runEvents,
    },

    finishing: {
      entry: assign(ctx => ({ retainedPreparation: null, operation: { kind: 'finish', promise: ctx.deps.finish() } })),
      on: interruptionEvents,
      invoke: fromPromise(
        ctx => {
          const operation = ctx.operation;
          if (operation?.kind !== 'finish') {
            throw new Error('Expected finishing operation');
          }
          return operation.promise;
        },
        {
          onDone: { target: 'retrying', actions: clearOperation },
          onError: { target: 'failed', actions: clearOperation },
        },
      ),
    },

    draining: {
      on: {
        RESET: { actions: assign(clearRun) },
        START: { actions: bindRun },
      },
      invoke: fromPromise(
        (ctx): Promise<unknown> => {
          if (!ctx.operation) {
            throw new Error('Expected an operation to drain');
          }
          return ctx.operation.promise;
        },
        { onDone: resumeRun, onError: resumeRun },
      ),
    },

    // This means we are retrying the action after successful reverification
    // This state is left by the model returning to inactive once the retry has completed
    retrying: {
      on: runEvents,
    },
  },
});

const pendingStates = new Set(['submitting', 'finishing', 'retrying']);

const fieldParameter = {
  password: 'password',
  passkey: undefined,
  email_code: 'code',
  phone_code: 'code',
  totp: 'code',
  backup_code: 'code',
} as const satisfies Record<ReverificationMethod['strategy'], string | undefined>;

function factorStep(method: ReverificationMethod): ReverificationStep {
  if (method.strategy === 'password') {
    return 'password';
  }
  if (method.strategy === 'passkey') {
    return 'passkey';
  }
  if (method.strategy === 'backup_code') {
    return 'backup-code';
  }
  return 'otp';
}

function viewStep(
  value: string,
  overlay: Overlay | undefined,
  method: ReverificationMethod | null,
): ReverificationStep | undefined {
  if (overlay) {
    return overlay;
  }
  if (
    value === 'verifying' ||
    value === 'submitting' ||
    value === 'preparing' ||
    value === 'finishing' ||
    value === 'retrying'
  ) {
    if (!method) {
      return undefined;
    }
    return factorStep(method);
  }
  return undefined;
}

/**
 * Machine - State internal to the controller, not all steps are exposed to the UI
 * Return 'ReverificationController' - The view state
 *   - status: 'idle' renders nothing
 *   - status: 'loading' | 'error' carry no factor props
 *   - status: 'ready' | 'retrying' carry the factor view, including step
 *
 * There are two pending presentations.
 *   - status: 'loading' is the pending card rendered in place, before a factor exists
 *   - status: 'ready' && isPending is the inline pending state of the current factor
 *
 * 'retrying' is the point of no return: verification succeeded and the original action is being
 * retried, so it keeps the last factor pending and has no `onCancel`. The factor machine runs
 * while the model is active and resets when the model returns to inactive.
 *
 * When the run ends or the user cancels, the model returns to inactive and the controller to
 * 'idle' in the same render. Continuity of the card on screen is the `Reverification` component's
 * job: it keeps rendering the last card it showed, pending and without `onCancel`, for as long as
 * it stays mounted, so a host can animate the card away without it going blank.
 */
export function useReverificationController(model: ReverificationModel): ReverificationController {
  const state = useReverificationState(model);
  return useMemo(
    () => ({ ...state, visible: state.status === 'ready' || state.status === 'retrying' || state.status === 'error' }),
    [state],
  );
}

function useReverificationState(model: ReverificationModel): ReverificationControllerState {
  const m = useMessages('reverification');
  const errorText = useErrorText();
  const active = model.status === 'active' ? model : null;

  const [snapshot, send] = useMachine(
    reverificationMachine,
    active
      ? {
          context: {
            supportEmail: active.supportEmail,
            deps: active,
          },
        }
      : undefined,
  );

  const resendSeconds = useResendSeconds(snapshot.context.resendAvailableAt, CODE_RESEND_SECONDS);

  const cancelModel =
    (model.status === 'loading' || model.status === 'active') && snapshot.value !== 'retrying'
      ? model.cancel
      : undefined;
  const onCancel = cancelModel;
  const needsStart = active !== null && !sameScope(active.scope, snapshot.context.scope);
  const needsReset = model.status === 'inactive' && snapshot.context.scope !== null;
  /* eslint-disable react-you-might-not-need-an-effect/no-event-handler -- Syncs the machine with the model status, which changes outside this component. */
  useEffect(() => {
    if (needsStart && active) {
      send({ type: 'START', scope: active.scope });
    } else if (needsReset) {
      send({ type: 'RESET' });
    }
  }, [needsStart, needsReset, active, send]);
  /* eslint-enable react-you-might-not-need-an-effect/no-event-handler */

  const inactive = model.status === 'inactive';

  return useMemo((): ReverificationControllerState => {
    if (inactive) {
      return { status: 'idle' };
    }

    const { context } = snapshot;
    const activeMethod = context.activeMethod;
    const state = snapshot.value;

    if (state === 'unavailable') {
      return { status: 'error', reason: 'noFactors', onCancel };
    }

    if (state === 'failed') {
      return { status: 'error', reason: 'generic', onCancel };
    }

    const step = viewStep(state, topOverlay(context), activeMethod);

    if (!step) {
      return { status: 'loading', onCancel };
    }

    // If we are currently on the alternative methods screen and preparing a factor, activeMethod will
    // have transitioned to the factor we are now preparing, so the one we want to hide is the old one
    const isPendingPicker = pendingPicker(context);
    const excludeId = isPendingPicker ? context.frozenActiveMethodId : activeMethod?.id;
    const methods = context.methods.filter(method => method.id !== excludeId);
    const pendingMethodId = isPendingPicker ? activeMethod?.id : undefined;

    const fieldParam = activeMethod && fieldParameter[activeMethod.strategy];
    const fieldMessages: string[] = [];
    const globalMessages: string[] = [];
    for (const error of context.errors) {
      const messages =
        isLocalizableError(error) && fieldParam && error.paramName === fieldParam ? fieldMessages : globalMessages;
      messages.push(errorText(error, m.attemptFailed));
    }

    const view: ReverificationViewProps = {
      step,
      direction: context.direction,
      value: context.inputValue,
      onValueChange: (value: string) => send({ type: 'TYPE', value }),
      errorMessage: fieldMessages.join(' ') || undefined,
      globalErrorMessage: globalMessages.join(' ') || undefined,
      isPending: pendingStates.has(state),
      onSubmit: () => send({ type: 'SUBMIT' }),
      onShowMethods: () => send({ type: 'SHOW_METHODS' }),
      onShowHelp: () => send({ type: 'SHOW_HELP' }),
      onBack: () => send({ type: 'BACK' }),
      onEmailSupport: () => {
        if (context.supportEmail) {
          window.location.assign(`mailto:${context.supportEmail}`);
        }
      },
      methods,
      pendingMethodId,
      onSelectMethod: (id: string) => send({ type: 'SELECT_METHOD', id }),
      otpChannel: activeMethod ? otpChannelFor(activeMethod.strategy) : undefined,
      onResend: () => send({ type: 'RESEND' }),
      canResend: resendSeconds === 0,
      resendRemainingSeconds: resendSeconds > 0 ? resendSeconds : undefined,
    };

    return state === 'retrying' ? { status: 'retrying', ...view } : { status: 'ready', onCancel, ...view };
  }, [inactive, snapshot, onCancel, send, m, errorText, resendSeconds]);
}
