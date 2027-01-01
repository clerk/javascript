import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { FlowDirection } from '../../components/flow';
import type { ErrorDescription } from '../../localization';
import { useErrorText } from '../../localization';
import { setup } from '../../machine/setup';
import type { ErrorInvokeEvent, StateConfig, StateMachine } from '../../machine/types';
import { useMachine } from '../../machine/use-machine';
import { useRouteGuard } from '../../routing/use-route-guard';
import type { RouterScope } from '../../routing/use-router';
import { toLocalizableError } from '../../utils/errors';
import type { AuthFinalizeStatus, AuthSessionOverride, AuthTaskStatus } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import { useRouteMove } from '../auth-flow/use-route-move';
import type { SignInArrival } from './sign-in.arrival';
import { signInArrival } from './sign-in.arrival';
import type { SignInReadyModel } from './sign-in.model';
import type { SignInRoute, signInRoutes, SignInTaskKey } from './sign-in.routes';
import { correctRoute, isSignInTaskRoute, nextFor } from './sign-in.routes';
import type {
  SignInFactorOneCodeMethod,
  SignInFactorOneFlow,
  SignInFactorOneHelpViewProps,
  SignInFactorOneMethodsViewProps,
  SignInFactorTwoFlow,
  SignInFactorTwoMethod,
  SignInFactorTwoMethodsViewProps,
  SignInLanding,
  SignInMethod,
  SignInNext,
  SignInOverlay,
  SignInPasswordOverlay,
  SignInPasswordRejection,
  SignInProvidersViewProps,
  SignInResetMethod,
  SignInResetPasswordFlow,
  SignInResult,
  SignInReturned,
  SignInScreen,
  SignInScreenFlow,
  SignInStartFlow,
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
  /** The instance has social providers, which factor-one's methods list offers as `ui`'s does. */
  hasProviders: boolean;
  /** `completingReturn` has finished, so a `return` arrival is no reason to hold the route. */
  isReturnSettled: boolean;
  leave: () => void;
  redirect: (providerId: string) => Promise<'leave' | 'stay'>;
  completeReturn: () => Promise<SignInReturned['type']>;
  finish: (sessionId: string, landing: SignInLanding) => Promise<void>;
  providerId: string | undefined;
  sessionId: string;
  landing: SignInLanding;
  frozenModel: SignInReadyModel | null;
  // The reset's success message is a flag beside the `resetSucceeded` state, where `docs/controllers.md` (Machines)
  // keeps a phase the user sees in a named state. The message outlasts that state. It stays up through `finishing`,
  // which every finish shares, until the session is active or activating fails.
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
  landing: SignInLanding;
  frozenModel: SignInReadyModel;
};
type Redirect = { type: 'REDIRECT'; providerId: string; frozenModel: SignInReadyModel };

type FlowEvent =
  | Finish
  | Redirect
  | { type: 'ARRIVE' }
  | { type: 'PAGE_RESTORED' }
  | { type: 'DISMISS' }
  | {
      type: 'START_FACTOR_ONE';
      method: SignInMethod | null;
      methods: readonly SignInMethod[];
      overlay: readonly FactorOneOverlay[];
    }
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

const RESET_SUCCESS_MS = 2000;

const finishWith = flow.assign<Finish>((_, { sessionId, landing, frozenModel, afterReset }) => ({
  sessionId,
  landing,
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

const startRedirecting = {
  REDIRECT: {
    target: 'redirecting' as const,
    actions: flow.assign<Redirect>((_, { providerId, frozenModel }) => ({
      providerId,
      frozenModel,
      showsResetSuccess: false,
    })),
  },
};

const FIRST_STATE = {
  visit: 'signingIn',
  leave: 'leaving',
  return: 'completingReturn',
} as const satisfies Record<SignInArrival['intent'], string>;

const arrive = {
  ARRIVE: Object.entries(FIRST_STATE).map(([intent, target]) => ({
    target,
    guard: (context: FlowContext) => context.arrivalIntent === intent,
  })),
};

const settled = { providerId: undefined, frozenModel: null };

const fail = {
  target: 'failed' as const,
  actions: flow.assign<ErrorInvokeEvent>((_, event) => ({
    ...settled,
    showsResetSuccess: false,
    error: toLocalizableError(event.error),
  })),
};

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
        overlay: event.overlay,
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
 * code card offers no other method, as `ui`'s forgot-password card does not. Factor-one's list opens for the social
 * providers alone, as `ui`'s does.
 */
const methodEvents = {
  SHOW_METHODS: {
    guard: (context, event) => {
      const { overlay, methods, method } = currentFactor(context, event.step);
      const isResetCard = method !== null && isResetStrategy(method.strategy);
      const hasOthers =
        otherMethods<{ id: string }>(methods, method).length > 0 ||
        (event.step === 'factorOne' && context.hasProviders);
      return overlay.length === 0 && !isResetCard && hasOthers;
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

/** A sign-in whose factors the card does not draw opens on the social providers, with no card under the list. */
function openingOverlay({ opensOnProviders }: Pick<SignInResult, 'opensOnProviders'>): readonly FactorOneOverlay[] {
  return opensOnProviders ? ['methods'] : [];
}

function startFactor(route: Extract<SignInNext, { type: 'route' }>['route'], result: SignInResult): FlowEvent | null {
  switch (route) {
    case 'factorOne':
      return {
        type: 'START_FACTOR_ONE',
        method: result.startingMethod,
        methods: result.methods,
        overlay: openingOverlay(result),
      };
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
  factorOne: FactorOneState;
  resetMethod: SignInResetMethod | null;
  providers: SignInProvidersViewProps;
  actions: Pick<SignInFactorOneMethodsViewProps, 'onSelectMethod' | 'onShowHelp'> & { onBack: () => void };
  /** Leaves factor-one, from a list with no card under it to go back to. */
  onExit: () => void;
  onResetPassword: (method: SignInResetMethod) => void;
  rejectionMessage: (reason: SignInPasswordRejection) => string;
}

function factorOneLists({
  factorOne,
  resetMethod,
  providers,
  actions,
  onExit,
  onResetPassword,
  rejectionMessage,
}: FactorOneListsOptions) {
  const { onSelectMethod, onShowHelp, onBack } = actions;
  const methods = otherMethods(factorOne.methods, factorOne.method);
  const list = { ...providers, methods, onSelectMethod, onShowHelp };
  const onReset = resetMethod ? () => onResetPassword(resetMethod) : undefined;
  return {
    methods: { ...list, list: 'methods', onBack: factorOne.method ? onBack : onExit },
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

// FAPI can finish a provider sign-in before the return page loads, so the card mounts on `sso-callback` with a session
// that has a task. It holds there, drawing start with the provider pending, until the task can show.
function awaitsTaskAfterReturn(
  route: SignInRoute,
  session: SignInReadyModel['session'],
  task: AuthTaskStatus,
): boolean {
  return route === 'ssoCallback' && session.type === 'task' && task === 'loading';
}

function flowScreen(
  context: FlowContext,
  route: SignInRoute,
  override: AuthSessionOverride<SignInTaskKey>,
  noMethods: boolean,
): SignInScreen {
  // The message shows only while the finish holds the card. The task replaces it for good: a hold while the task's action
  // runs keeps the task, and signing out of the task shows start.
  return context.showsResetSuccess && override.type === 'hold' && !isSignInTaskRoute(route)
    ? 'resetPasswordSuccess'
    : signInScreen(route, currentFactorOne(context), currentFactorTwo(context), noMethods);
}

const flowMachine = flow.createMachine({
  id: 'signInFlow',
  initial: context => FIRST_STATE[context.arrivalIntent],
  context: {
    arrivalIntent: 'visit',
    hasProviders: false,
    isReturnSettled: false,
    leave: () => {},
    redirect: () => Promise.resolve('stay'),
    completeReturn: () => Promise.resolve('place'),
    finish: () => Promise.resolve(),
    providerId: undefined,
    sessionId: '',
    landing: 'afterSignIn',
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
    signingIn: { on: { ...startFinishing, ...startRedirecting, ...arrive, ...factorEvents, ...methodEvents } },
    leaving: { entry: context => context.leave() },
    resetSucceeded: { after: { [RESET_SUCCESS_MS]: 'finishing' } },
    redirecting: {
      on: startFinishing,
      invoke: flow.fromPromise(context => context.redirect(context.providerId ?? ''), {
        onDone: [
          { target: 'redirected', guard: (_, event) => event.output === 'leave' },
          { target: 'signingIn', actions: flow.assign(() => settled) },
        ],
        onError: fail,
      }),
    },
    // The provider's page takes over, and the card stays as the click left it until the browser leaves, however long
    // that takes. A page the browser restores from its back-forward cache starts over, because the click replaced the
    // sign-in. `ui` frees its buttons after five seconds instead, over methods of the sign-in the click replaced.
    redirected: { on: { PAGE_RESTORED: { target: 'signingIn', actions: flow.assign(() => settled) } } },
    completingReturn: {
      on: startFinishing,
      invoke: flow.fromPromise(context => context.completeReturn(), {
        onDone: [{ target: 'handedOff', guard: (_, event) => event.output === 'leave' }, { target: 'signingIn' }],
        onError: fail,
      }),
      exit: flow.assign(() => ({ isReturnSettled: true })),
    },
    // The sign-up URL takes over, and the loading card stays until the browser leaves for it, as on `ui`'s `SSOCallback`.
    handedOff: {},
    finishing: {
      on: { ...factorEvents, ...methodEvents },
      invoke: flow.fromPromise(context => context.finish(context.sessionId, context.landing), {
        onDone: { target: 'signedIn' },
        onError: fail,
      }),
    },
    failed: {
      exit: flow.assign(() => ({ error: undefined })),
      on: { ...startFinishing, ...startRedirecting, ...factorEvents, DISMISS: 'signingIn' },
    },
    // Signing out of the session's task on this page brings start back here, so every way to sign in runs again.
    signedIn: { on: { ...startFinishing, ...startRedirecting, ...factorEvents, ...methodEvents } },
  },
});

type FlowState = typeof flowMachine extends StateMachine<FlowContext, FlowEvent, infer State> ? State : never;

const FINALIZE_STATUS: Record<FlowState, AuthFinalizeStatus> = {
  signingIn: 'idle',
  leaving: 'idle',
  resetSucceeded: 'running',
  redirecting: 'idle',
  redirected: 'idle',
  completingReturn: 'idle',
  handedOff: 'idle',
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

const STATE_OVERRIDE: Partial<Record<FlowState, AuthSessionOverride<SignInTaskKey>>> = {
  leaving: { type: 'leave' },
  redirecting: { type: 'hold' },
  redirected: { type: 'hold' },
  completingReturn: { type: 'hold' },
  handedOff: { type: 'hold' },
};

function useArrival(route: SignInRoute, decide: () => SignInArrival): SignInArrival {
  const [arrival, setArrival] = useState(decide);
  if (route === 'ssoCallback' && arrival.route !== route) {
    setArrival(decide());
  }
  return arrival;
}

type SignInController =
  | { status: 'hidden' }
  | {
      status: 'ready';
      screen: SignInScreen;
      direction: FlowDirection;
      model: SignInReadyModel;
      start: SignInStartFlow;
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
  { router: { route, go }, task }: { router: RouterScope<typeof signInRoutes>; task: AuthTaskStatus },
): SignInController {
  const errorText = useErrorText();
  const arrival = useArrival(route, () =>
    signInArrival({
      session: liveModel.session,
      isSingleSession: liveModel.isSingleSession,
      forwardsSignedInVisitor: liveModel.forwardsSignedInVisitor,
      route,
      status: liveModel.result.status,
      isReturnRefused: liveModel.ssoCallback.isRefused,
      isSetActiveRunning: liveModel.isSetActiveRunning,
    }),
  );
  const [arrivalFactorOne] = useState<FactorOneState>(() => ({
    method: liveModel.factorOne.startingMethod,
    methods: liveModel.factorOne.methods,
    preparedMethodId: liveModel.factorOne.initialPreparedMethodId,
    lastSendId: null,
    overlay: openingOverlay(liveModel.factorOne),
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
      hasProviders: liveModel.start.providers.length > 0,
      leave: liveModel.leave,
      redirect: async providerId => {
        const provider = liveModel.start.providers.find(candidate => candidate.id === providerId);
        if (!provider) {
          return 'stay';
        }
        const result = await liveModel.start.sso(provider.id);
        if (result) {
          flushSync(() => onNext(result));
          return 'stay';
        }
        return 'leave';
      },
      completeReturn: async () => {
        const returned = await liveModel.ssoCallback.complete();
        if (returned.type === 'finish') {
          flushSync(() => send({ ...returned, type: 'FINISH', afterReset: false, frozenModel: liveModel }));
        }
        return returned.type;
      },
      finish: liveModel.finish,
      arrivalFactorOne,
      arrivalFactorTwo,
    },
  });
  // Virtual routing lands a return's link after the mount, and the machine hears it from an effect. Until it has
  // settled that return, the route is held, so the guard cannot correct `sso-callback` before the return starts.
  const awaitsReturn =
    arrival.intent === 'return' && snapshot.value === 'signingIn' && !snapshot.context.isReturnSettled;
  const awaitsReturnTask = awaitsTaskAfterReturn(route, liveModel.session, task);
  const override: AuthSessionOverride<SignInTaskKey> =
    (awaitsReturn || awaitsReturnTask ? { type: 'hold' } : STATE_OVERRIDE[snapshot.value]) ??
    sessionOverride({
      session: liveModel.session,
      sessionOnArrival: arrival.sessionOnArrival,
      arrivedForResult: false,
      isShowingResult: false,
      finalizeStatus: FINALIZE_STATUS[snapshot.value],
      isSingleSession: liveModel.isSingleSession,
      task,
      isSignedOutOnly: true,
    });
  const isHolding = override.type === 'hold';
  const model = isHolding ? (snapshot.context.frozenModel ?? liveModel) : liveModel;
  const shownRoute = correctRoute(route, override, model.result);
  const { moveTo, isMoving } = useRouteMove(route, go);
  const codeSender = useCodeSends(send, model.result.status !== 'complete');

  useRouteGuard({ route, go }, shownRoute);
  const heardArrival = useRef(arrival);
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- Virtual routing applies a return's link after the mount, outside any handler here.
    if (heardArrival.current !== arrival) {
      heardArrival.current = arrival;
      send({ type: 'ARRIVE' });
    }
  });
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        send({ type: 'PAGE_RESTORED' });
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [send]);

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
        moveTo(next.route, undefined, { replace: next.replace });
        return;
      }
      case 'finish':
        send({
          type: 'FINISH',
          sessionId: next.sessionId,
          afterReset: next.afterReset,
          landing: 'afterSignIn',
          frozenModel: model,
        });
        return;
      case 'stay':
        return;
    }
  };
  // The return route shows start as the click left it, with the provider's button pending, and not the loading card
  // `ui`'s `SSOCallback` shows. A return start has no button for, such as enterprise SSO, keeps the loading card.
  const returningProviderId =
    shownRoute === 'ssoCallback'
      ? liveModel.start.providers.find(({ id }) => id === liveModel.ssoCallback.strategy)?.id
      : undefined;
  const { error } = snapshot.context;
  const pendingProviderId = snapshot.context.providerId ?? returningProviderId;
  const onSelectProvider = (providerId: string) => send({ type: 'REDIRECT', providerId, frozenModel: model });
  const screenFlow: SignInScreenFlow = {
    isPending: isHolding || isMoving,
    globalErrorMessage: error && errorText(error),
    onSubmit: () => send({ type: 'DISMISS' }),
    onNext,
  };

  const factorOne = currentFactorOne(snapshot.context);
  const factorTwo = currentFactorTwo(snapshot.context);
  const screen = returningProviderId
    ? 'start'
    : flowScreen(snapshot.context, shownRoute, override, model.factorOne.noMethods);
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
    start: { ...screenFlow, pendingProviderId, onSelectProvider },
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
      factorOne,
      resetMethod,
      providers: {
        providers: model.start.providers,
        pendingProviderId,
        isDisabled: screenFlow.isPending,
        onSelectProvider,
      },
      actions: one,
      onExit: onEditIdentifier,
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
    resetPassword: { ...screenFlow, onBack: onEditIdentifier, onContinue: () => moveTo('factorTwo', undefined) },
  };
}
