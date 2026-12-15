import { useRef, useState } from 'react';

import type { FlowDirection } from '../../components/flow';
import type { ErrorDescription } from '../../localization';
import { useErrorText } from '../../localization';
import { setup } from '../../machine/setup';
import type { ErrorInvokeEvent, StateConfig, StateMachine } from '../../machine/types';
import { useMachine } from '../../machine/use-machine';
import { useRouteGuard } from '../../routing/use-route-guard';
import type { RouterScope } from '../../routing/use-router';
import { toLocalizableError } from '../../utils/errors';
import type { AuthFinalizeStatus, AuthSessionOverride } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import { useRouteMove } from '../auth-flow/use-route-move';
import type { SignInArrival } from './sign-in.arrival';
import { signInArrival } from './sign-in.arrival';
import type { SignInReadyModel } from './sign-in.model';
import type { SignInRoute, signInRoutes } from './sign-in.routes';
import { correctRoute, nextFor } from './sign-in.routes';
import type {
  SignInFactorOneCodeMethod,
  SignInFactorOneFlow,
  SignInFactorOneHelpViewProps,
  SignInFactorOneMethodsViewProps,
  SignInFactorTwoFlow,
  SignInFactorTwoMethod,
  SignInFactorTwoMethodsViewProps,
  SignInMethod,
  SignInNext,
  SignInOverlay,
  SignInPasswordOverlay,
  SignInPasswordRejection,
  SignInResetMethod,
  SignInResetPasswordFlow,
  SignInResult,
  SignInScreen,
  SignInScreenFlow,
} from './sign-in.types';
import { isResetStrategy, otherMethods, signInScreen } from './sign-in.utils';

/** A factor's card method and the methods listed with it, the code it last sent, and the screens open over the card. */
interface FactorState<Method, Overlay extends string = SignInOverlay, CardMethod = Method> {
  method: CardMethod | null;
  methods: readonly Method[];
  /** The method whose code the sign-in holds. Null while a send is out, since FAPI keeps only the last code sent. */
  preparedMethodId: string | null;
  /** The send that decides `preparedMethodId`. A send that finishes after a later one started, or after a new sign-in, is stale. */
  lastSendId: number | null;
  overlay: readonly Overlay[];
}

type FactorOneOverlay = SignInOverlay | SignInPasswordOverlay;

/** Factor-one's state also holds the lists for a password the user cannot use, which open over the password card. */
type FactorOneState = FactorState<SignInMethod, FactorOneOverlay, SignInMethod | SignInResetMethod>;

// This state and the `factorTwo` step serve `factor-two` and `client-trust` both, where `docs/features.md` gives each
// screen its own part. A sign-in never waits on both, and the new-device check draws factor-two's code card.
type FactorTwoState = FactorState<SignInFactorTwoMethod> & {
  /** Kept from the sign-in the second factor started with. A complete sign-in no longer says the device is new. */
  showsNewDeviceNotice: boolean;
};

type FactorStep = 'factorOne' | 'factorTwo';

interface FlowContext {
  arrivalIntent: SignInArrival['intent'];
  leave: () => void;
  finish: (sessionId: string) => Promise<void>;
  sessionId: string;
  frozenModel: SignInReadyModel | null;
  /** Shows the reset success message from the end of a reset until the session is active or activating fails. */
  showsResetSuccess: boolean;
  error: ErrorDescription | undefined;
  /** Factor-one as the model had it on arrival. */
  arrivalFactorOne: FactorOneState;
  /** Factor-one since the visitor first changed it or started a new sign-in. */
  factorOne: FactorOneState | null;
  arrivalFactorTwo: FactorTwoState;
  factorTwo: FactorTwoState | null;
  direction: FlowDirection;
}

type Finish = Omit<Extract<SignInNext, { type: 'finish' }>, 'type'> & {
  type: 'FINISH';
  frozenModel: SignInReadyModel;
};

type FlowEvent =
  | Finish
  | { type: 'DISMISS' }
  | { type: 'START_FACTOR_ONE'; method: SignInMethod | null; methods: readonly SignInMethod[] }
  | {
      type: 'START_FACTOR_TWO';
      method: SignInFactorTwoMethod | null;
      methods: readonly SignInFactorTwoMethod[];
      showsNewDeviceNotice: boolean;
    }
  | { type: 'SHOW_METHODS'; step: FactorStep }
  | { type: 'SHOW_FORGOT_PASSWORD' }
  | { type: 'RESET_PASSWORD'; method: SignInResetMethod }
  | { type: 'PASSWORD_REJECTED'; reason: SignInPasswordRejection }
  | { type: 'SHOW_HELP'; step: FactorStep }
  | { type: 'SELECT_METHOD'; step: FactorStep; id: string }
  | { type: 'BACK'; step: FactorStep }
  | { type: 'SENDING'; step: FactorStep; id: number }
  | { type: 'PREPARED'; step: FactorStep; id: number; methodId: string };

const flow = setup<FlowContext, FlowEvent>();

/** How long the reset success message shows before the session activates, as `ui`'s `useSetSessionWithTimeout` waits. */
const RESET_SUCCESS_MS = 2000;

const finishWith = flow.assign<Finish>((_, { sessionId, frozenModel, afterReset }) => ({
  sessionId,
  frozenModel,
  showsResetSuccess: afterReset,
}));

const startFinishing = {
  FINISH: [
    {
      guard: (_: FlowContext, event: Finish) => event.afterReset,
      target: 'resetSucceeded' as const,
      actions: finishWith,
    },
    { target: 'finishing' as const, actions: finishWith },
  ],
};

const FIRST_STATE = { visit: 'signingIn', leave: 'leaving' } as const satisfies Record<SignInArrival['intent'], string>;

function currentFactorOne(context: FlowContext): FactorOneState {
  return context.factorOne ?? context.arrivalFactorOne;
}

function currentFactorTwo(context: FlowContext): FactorTwoState {
  return context.factorTwo ?? context.arrivalFactorTwo;
}

function currentFactor(context: FlowContext, step: FactorStep): FactorOneState | FactorTwoState {
  return step === 'factorOne' ? currentFactorOne(context) : currentFactorTwo(context);
}

type FactorChange = <CardMethod extends { id: string }, Method extends CardMethod, Overlay extends string>(
  factor: FactorState<Method, Overlay, CardMethod>,
) => Partial<FactorState<Method, Overlay | SignInOverlay, CardMethod>>;

const LIST_OVERLAYS: ReadonlySet<FactorOneOverlay> = new Set([
  'methods',
  'forgotPassword',
  'passwordPwned',
  'passwordCompromised',
]);

const REJECTED_LIST = {
  pwned: 'passwordPwned',
  compromised: 'passwordCompromised',
} as const satisfies Record<SignInPasswordRejection, SignInPasswordOverlay>;

/** The catalog entry for why a password list opened, as `ui`'s password card sets it. */
const REJECTION_ERROR = {
  pwned: 'form_password_pwned__sign_in',
  compromised: 'form_password_compromised__sign_in',
} as const satisfies Record<SignInPasswordRejection, string>;

function isList(overlay: readonly FactorOneOverlay[]): boolean {
  const top = overlay.at(-1);
  return top !== undefined && LIST_OVERLAYS.has(top);
}

function changeFactor(
  context: FlowContext,
  step: FactorStep,
  change: FactorChange,
  direction: FlowDirection = context.direction,
) {
  if (step === 'factorOne') {
    const factorOne = currentFactorOne(context);
    return { factorOne: { ...factorOne, ...change(factorOne) }, direction };
  }
  const factorTwo = currentFactorTwo(context);
  return { factorTwo: { ...factorTwo, ...change(factorTwo) }, direction };
}

/**
 * The factors' events, taken in every state that shows a factor's card. A new sign-in starts factor-one over from the
 * result, and a first factor that leads to a second one starts factor-two. Help opens over the card of the step the
 * event names. A card's method and its list stay as the sign-in first listed them, as `ui`'s `SignInFactorOne` and
 * `SignInFactorTwo` keep them, so a sign-in that completes and lists no methods keeps its card until the session is
 * active.
 */
const factorEvents = {
  START_FACTOR_ONE: {
    actions: flow.assign((_, event) => ({
      factorOne: {
        method: event.method,
        methods: event.methods,
        preparedMethodId: null,
        lastSendId: null,
        overlay: [],
      },
      direction: 1 as const,
    })),
  },
  START_FACTOR_TWO: {
    actions: flow.assign((_, event) => ({
      factorTwo: {
        method: event.method,
        methods: event.methods,
        preparedMethodId: null,
        lastSendId: null,
        overlay: [],
        showsNewDeviceNotice: event.showsNewDeviceNotice,
      },
      direction: 1 as const,
    })),
  },
  SHOW_HELP: {
    guard: (context, event) => currentFactor(context, event.step).overlay.at(-1) !== 'help',
    actions: flow.assign((context, event) =>
      changeFactor(context, event.step, ({ overlay }) => ({ overlay: [...overlay, 'help'] }), 1),
    ),
  },
  BACK: {
    guard: (context, event) => currentFactor(context, event.step).overlay.length > 0,
    actions: flow.assign((context, event) =>
      changeFactor(context, event.step, ({ overlay }) => ({ overlay: overlay.slice(0, -1) }), -1),
    ),
  },
  SENDING: {
    actions: flow.assign((context, event) =>
      changeFactor(context, event.step, () => ({ preparedMethodId: null, lastSendId: event.id })),
    ),
  },
  PREPARED: {
    guard: (context, event) => currentFactor(context, event.step).lastSendId === event.id,
    actions: flow.assign((context, event) =>
      changeFactor(context, event.step, () => ({ preparedMethodId: event.methodId })),
    ),
  },
} satisfies NonNullable<StateConfig<FlowContext, FlowEvent>['on']>;

/**
 * Opening the methods list, the forgot-password list or a rejected password's list, and picking from it. `failed` takes
 * none of these: its sign-in is complete, so a picked code method or reset code would prepare on an empty sign-in, and
 * the card only retries the session. `finishing` keeps them so the card's link stays in place, disabled, while the session activates. A reset
 * code card offers no other method, as `ui`'s forgot-password card does not.
 */
const methodEvents = {
  SHOW_METHODS: {
    guard: (context, event) => {
      const { overlay, methods, method } = currentFactor(context, event.step);
      const isResetCard = method !== null && isResetStrategy(method.strategy);
      return overlay.length === 0 && !isResetCard && otherMethods<{ id: string }>(methods, method).length > 0;
    },
    actions: flow.assign((context, event) => changeFactor(context, event.step, () => ({ overlay: ['methods'] }), 1)),
  },
  SHOW_FORGOT_PASSWORD: {
    guard: context => currentFactorOne(context).overlay.length === 0,
    actions: flow.assign(context => ({
      factorOne: { ...currentFactorOne(context), overlay: ['forgotPassword'] },
      direction: 1 as const,
    })),
  },
  PASSWORD_REJECTED: {
    guard: context => currentFactorOne(context).overlay.length === 0,
    actions: flow.assign((context, event) => ({
      factorOne: { ...currentFactorOne(context), overlay: [REJECTED_LIST[event.reason]] },
      direction: 1 as const,
    })),
  },
  RESET_PASSWORD: {
    guard: context => {
      const top = currentFactorOne(context).overlay.at(-1);
      return top === 'forgotPassword' || top === 'passwordPwned';
    },
    actions: flow.assign((context, event) => ({
      factorOne: { ...currentFactorOne(context), method: event.method, overlay: [] },
      direction: 1 as const,
    })),
  },
  SELECT_METHOD: {
    guard: (context, event) => {
      const { overlay, methods } = currentFactor(context, event.step);
      return isList(overlay) && methods.some(method => method.id === event.id);
    },
    actions: flow.assign((context, event) =>
      changeFactor(
        context,
        event.step,
        ({ methods }) => ({ method: methods.find(method => method.id === event.id) ?? null, overlay: [] }),
        1,
      ),
    ),
  },
} satisfies NonNullable<StateConfig<FlowContext, FlowEvent>['on']>;

/** The event that starts the factor `route` shows. The new password form has no factor to start. */
function startFactor(route: Exclude<SignInRoute, 'start'>, result: SignInResult): FlowEvent | null {
  switch (route) {
    case 'factorOne':
      return { type: 'START_FACTOR_ONE', method: result.startingMethod, methods: result.methods };
    case 'factorTwo':
    case 'clientTrust':
      return {
        type: 'START_FACTOR_TWO',
        method: result.factorTwo.startingMethod,
        methods: result.factorTwo.methods,
        showsNewDeviceNotice: result.factorTwo.showsNewDeviceNotice,
      };
    case 'resetPassword':
      return null;
  }
}

interface FactorOneListsOptions {
  methods: readonly SignInMethod[];
  resetMethod: SignInResetMethod | null;
  actions: Pick<SignInFactorOneMethodsViewProps, 'onSelectMethod' | 'onShowHelp'> & { onBack: () => void };
  onResetPassword: (method: SignInResetMethod) => void;
  rejectionMessage: (reason: SignInPasswordRejection) => string;
}

/**
 * The lists that open over factor-one's card. The forgot-password list and a breached password's list lead with the
 * reset when the sign-in has a reset code. A list for a password FAPI refused has no Back, as `ui`'s does not.
 */
function factorOneLists({ methods, resetMethod, actions, onResetPassword, rejectionMessage }: FactorOneListsOptions) {
  const { onSelectMethod, onShowHelp, onBack } = actions;
  const list = { methods, onSelectMethod, onShowHelp };
  const onReset = resetMethod ? () => onResetPassword(resetMethod) : undefined;
  return {
    methods: { ...list, list: 'methods', onBack },
    forgotPassword: { ...list, list: 'forgotPassword', onResetPassword: onReset, onBack },
    passwordPwned: {
      ...list,
      list: 'passwordPwned',
      onResetPassword: onReset,
      globalErrorMessage: rejectionMessage('pwned'),
    },
    passwordCompromised: { ...list, list: 'passwordCompromised', globalErrorMessage: rejectionMessage('compromised') },
  } as const satisfies Record<SignInFactorOneMethodsViewProps['list'], SignInFactorOneMethodsViewProps>;
}

/** The screen for `route`, or the reset success message, which stays on the route the reset ended on. */
function flowScreen(context: FlowContext, route: SignInRoute, noMethods: boolean): SignInScreen {
  return context.showsResetSuccess
    ? 'resetPasswordSuccess'
    : signInScreen(route, currentFactorOne(context), currentFactorTwo(context), noMethods);
}

const flowMachine = flow.createMachine({
  id: 'signInFlow',
  initial: context => FIRST_STATE[context.arrivalIntent],
  context: {
    arrivalIntent: 'visit',
    leave: () => {},
    finish: () => Promise.resolve(),
    sessionId: '',
    frozenModel: null,
    showsResetSuccess: false,
    error: undefined,
    arrivalFactorOne: { method: null, methods: [], preparedMethodId: null, lastSendId: null, overlay: [] },
    factorOne: null,
    arrivalFactorTwo: {
      method: null,
      methods: [],
      preparedMethodId: null,
      lastSendId: null,
      overlay: [],
      showsNewDeviceNotice: false,
    },
    factorTwo: null,
    direction: 1,
  },
  states: {
    signingIn: { on: { ...startFinishing, ...factorEvents, ...methodEvents } },
    leaving: { entry: context => context.leave() },
    resetSucceeded: { after: { [RESET_SUCCESS_MS]: 'finishing' } },
    finishing: {
      on: { ...factorEvents, ...methodEvents },
      invoke: flow.fromPromise(context => context.finish(context.sessionId), {
        onDone: { target: 'signedIn' },
        onError: {
          target: 'failed',
          actions: flow.assign<ErrorInvokeEvent>((_, event) => ({
            frozenModel: null,
            showsResetSuccess: false,
            error: toLocalizableError(event.error),
          })),
        },
      }),
    },
    failed: {
      exit: flow.assign(() => ({ error: undefined })),
      on: { ...startFinishing, ...factorEvents, DISMISS: 'signingIn' },
    },
    signedIn: { on: { ...startFinishing, ...factorEvents, ...methodEvents } },
  },
});

type FlowState = typeof flowMachine extends StateMachine<FlowContext, FlowEvent, infer State> ? State : never;

const FINALIZE_STATUS: Record<FlowState, AuthFinalizeStatus> = {
  signingIn: 'idle',
  leaving: 'idle',
  resetSucceeded: 'running',
  finishing: 'running',
  failed: 'failed',
  signedIn: 'succeeded',
};

type CodeSender = <Method extends { id: string }>(
  step: FactorStep,
  prepare: (method: Method) => Promise<void>,
) => ((method: Method) => Promise<void>) | undefined;

/**
 * Sends the factors' codes one at a time, since FAPI keeps one code per sign-in, the last one prepared. A complete
 * sign-in gets no sender, so its cards offer no Resend.
 */
function useCodeSends(send: (event: FlowEvent) => void, canSend: boolean): CodeSender {
  const queue = useRef({ count: 0, settled: Promise.resolve() });
  return (step, prepare) =>
    canSend
      ? async method => {
          const sends = queue.current;
          const id = ++sends.count;
          send({ type: 'SENDING', step, id });
          const sent = sends.settled.then(() => prepare(method));
          sends.settled = sent.catch(() => undefined);
          await sent;
          send({ type: 'PREPARED', step, id, methodId: method.id });
        }
      : undefined;
}

type SignInController =
  | { status: 'hidden' }
  | {
      status: 'ready';
      screen: SignInScreen;
      direction: FlowDirection;
      model: SignInReadyModel;
      start: SignInScreenFlow;
      factorOne: SignInFactorOneFlow;
      /** The code card's method, when the card is a code card. */
      codeMethod: SignInFactorOneCodeMethod | null;
      methods: SignInFactorOneMethodsViewProps;
      forgotPassword: SignInFactorOneMethodsViewProps;
      passwordPwned: SignInFactorOneMethodsViewProps;
      passwordCompromised: SignInFactorOneMethodsViewProps;
      help: SignInFactorOneHelpViewProps;
      noMethods: SignInFactorOneHelpViewProps;
      factorTwo: SignInFactorTwoFlow;
      factorTwoMethod: SignInFactorTwoMethod | null;
      factorTwoMethods: SignInFactorTwoMethodsViewProps;
      factorTwoHelp: SignInFactorOneHelpViewProps;
      resetPassword: SignInResetPasswordFlow;
    };

export function useSignInController(
  liveModel: SignInReadyModel,
  { router: { route, go } }: { router: RouterScope<typeof signInRoutes> },
): SignInController {
  const errorText = useErrorText();
  const [arrival] = useState(() =>
    signInArrival({
      session: liveModel.session,
      isSingleSession: liveModel.isSingleSession,
      route,
      status: liveModel.result.status,
    }),
  );
  const [arrivalFactorOne] = useState<FactorOneState>(() => ({
    method: liveModel.factorOne.startingMethod,
    methods: liveModel.factorOne.methods,
    preparedMethodId: liveModel.factorOne.initialPreparedMethodId,
    lastSendId: null,
    overlay: [],
  }));
  const [arrivalFactorTwo] = useState<FactorTwoState>(() => ({
    method: liveModel.factorTwo.startingMethod,
    methods: liveModel.factorTwo.methods,
    preparedMethodId: liveModel.factorTwo.initialPreparedMethodId,
    lastSendId: null,
    overlay: [],
    showsNewDeviceNotice: liveModel.result.factorTwo.showsNewDeviceNotice,
  }));
  const [snapshot, send, actor] = useMachine(flowMachine, {
    context: {
      arrivalIntent: arrival.intent,
      leave: liveModel.leave,
      finish: liveModel.finish,
      arrivalFactorOne,
      arrivalFactorTwo,
    },
  });
  const override: AuthSessionOverride<never> =
    snapshot.value === 'leaving'
      ? { type: 'leave' }
      : sessionOverride({
          session: liveModel.session,
          sessionOnArrival: arrival.sessionOnArrival,
          arrivedForResult: false,
          isShowingResult: false,
          finalizeStatus: FINALIZE_STATUS[snapshot.value],
          isSingleSession: liveModel.isSingleSession,
          isTaskLoaded: true,
          isSignedOutOnly: true,
        });
  const isHolding = override.type === 'hold';
  const model = isHolding ? (snapshot.context.frozenModel ?? liveModel) : liveModel;
  const shownRoute = correctRoute(route, override, model.result);
  const { moveTo, isMoving } = useRouteMove(route, go);
  const codeSender = useCodeSends(send, model.result.status !== 'complete');

  useRouteGuard({ route, go }, shownRoute);

  if (override.type === 'leave' || override.type === 'done') {
    return { status: 'hidden' };
  }

  const onNext = (result: SignInResult) => {
    const next = nextFor(result, shownRoute);
    switch (next.type) {
      case 'route': {
        const start = startFactor(next.route, result);
        if (start) {
          send(start);
        }
        moveTo(next.route, undefined);
        return;
      }
      case 'finish':
        send({ type: 'FINISH', sessionId: next.sessionId, afterReset: next.afterReset, frozenModel: model });
        return;
      case 'stay':
        return;
    }
  };
  const { error } = snapshot.context;
  const screenFlow: SignInScreenFlow = {
    isPending: isHolding || isMoving,
    globalErrorMessage: error && errorText(error),
    onSubmit: () => send({ type: 'DISMISS' }),
    onNext,
  };

  const factorOne = currentFactorOne(snapshot.context);
  const factorTwo = currentFactorTwo(snapshot.context);
  const screen = flowScreen(snapshot.context, shownRoute, model.factorOne.noMethods);
  const onEditIdentifier = () => {
    send({ type: 'DISMISS' });
    go('start');
  };
  const onEmailSupport = () => window.location.assign(`mailto:${model.factorOne.supportEmail}`);
  const actionsFor = (step: FactorStep) => ({
    onUseAnotherMethod: actor.can({ type: 'SHOW_METHODS', step })
      ? () => send({ type: 'SHOW_METHODS', step })
      : undefined,
    onShowHelp: () => send({ type: 'SHOW_HELP', step }),
    onBack: () => send({ type: 'BACK', step }),
    onSelectMethod: (id: string) => send({ type: 'SELECT_METHOD', step, id }),
  });
  const one = actionsFor('factorOne');
  const two = actionsFor('factorTwo');
  const { resetMethod } = model.factorOne;
  const onForgotPassword =
    resetMethod && actor.can({ type: 'SHOW_FORGOT_PASSWORD' })
      ? () => send({ type: 'SHOW_FORGOT_PASSWORD' })
      : one.onUseAnotherMethod;

  return {
    status: 'ready',
    screen,
    direction: screen === 'start' ? -1 : snapshot.context.direction,
    model,
    start: screenFlow,
    factorOne: {
      ...screenFlow,
      onEditIdentifier,
      onUseAnotherMethod: one.onUseAnotherMethod,
      onShowHelp: one.onUseAnotherMethod ? undefined : one.onShowHelp,
      onForgotPassword,
      onPasswordRejected: reason => send({ type: 'PASSWORD_REJECTED', reason }),
      preparedMethodId: factorOne.preparedMethodId,
      sendCode: codeSender('factorOne', model.factorOne.send),
    },
    codeMethod: factorOne.method?.strategy === 'password' ? null : factorOne.method,
    ...factorOneLists({
      methods: otherMethods(factorOne.methods, factorOne.method),
      resetMethod,
      actions: one,
      onResetPassword: method => send({ type: 'RESET_PASSWORD', method }),
      rejectionMessage: reason => errorText({ code: REJECTION_ERROR[reason] }),
    }),
    help: { onEmailSupport, onBack: one.onBack },
    noMethods: { onEmailSupport, onBack: onEditIdentifier },
    factorTwo: {
      ...screenFlow,
      onUseAnotherMethod: two.onUseAnotherMethod,
      onExit: onEditIdentifier,
      preparedMethodId: factorTwo.preparedMethodId,
      showsNewDeviceNotice: factorTwo.showsNewDeviceNotice,
      sendCode: codeSender('factorTwo', model.factorTwo.send),
    },
    factorTwoMethod: factorTwo.method,
    factorTwoMethods: {
      methods: factorTwo.methods,
      onSelectMethod: two.onSelectMethod,
      onShowHelp: two.onShowHelp,
      onBack: two.onBack,
    },
    factorTwoHelp: { onEmailSupport, onBack: two.onBack },
    resetPassword: { ...screenFlow, onBack: onEditIdentifier },
  };
}
