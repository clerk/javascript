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
import type { AuthFinalizeStatus } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import { useRouteMove } from '../auth-flow/use-route-move';
import type { SignInArrival } from './sign-in.arrival';
import { signInArrival } from './sign-in.arrival';
import type { SignInReadyModel } from './sign-in.model';
import type { signInRoutes } from './sign-in.routes';
import { correctRoute, nextFor } from './sign-in.routes';
import type {
  SignInCodeMethod,
  SignInFactorOneFlow,
  SignInFactorOneHelpViewProps,
  SignInFactorOneMethodsViewProps,
  SignInMethod,
  SignInOverlay,
  SignInResult,
  SignInScreen,
  SignInScreenFlow,
} from './sign-in.types';
import { otherMethods, signInScreen } from './sign-in.utils';

/** Factor-one's card method and the methods listed with it, the code it last sent, and the screens open over the card. */
interface FactorOneState {
  method: SignInMethod | null;
  methods: readonly SignInMethod[];
  /** The method whose code the sign-in holds. Null while a send is out, since FAPI keeps only the last code sent. */
  preparedMethodId: string | null;
  /** The send that decides `preparedMethodId`. A send that finishes after a later one started, or after a new sign-in, is stale. */
  lastSendId: number | null;
  overlay: readonly SignInOverlay[];
}

interface FlowContext {
  arrivalIntent: SignInArrival['intent'];
  leave: () => void;
  finish: (sessionId: string) => Promise<void>;
  sessionId: string;
  frozenModel: SignInReadyModel | null;
  error: ErrorDescription | undefined;
  /** Factor-one as the model had it on arrival. */
  arrivalFactorOne: FactorOneState;
  /** Factor-one since the visitor first changed it or started a new sign-in. */
  factorOne: FactorOneState | null;
  direction: FlowDirection;
}

type Finish = { type: 'FINISH'; sessionId: string; frozenModel: SignInReadyModel };

type FlowEvent =
  | Finish
  | { type: 'DISMISS' }
  | { type: 'START_FACTOR_ONE'; method: SignInMethod | null; methods: readonly SignInMethod[] }
  | { type: 'SHOW_METHODS' }
  | { type: 'SHOW_HELP' }
  | { type: 'SELECT_METHOD'; id: string }
  | { type: 'BACK' }
  | { type: 'SENDING'; id: number }
  | { type: 'PREPARED'; id: number; methodId: string };

const flow = setup<FlowContext, FlowEvent>();

const startFinishing = {
  FINISH: {
    target: 'finishing' as const,
    actions: flow.assign<Finish>((_, { sessionId, frozenModel }) => ({ sessionId, frozenModel })),
  },
};

const FIRST_STATE = { visit: 'signingIn', leave: 'leaving' } as const satisfies Record<SignInArrival['intent'], string>;

function currentFactorOne(context: FlowContext): FactorOneState {
  return context.factorOne ?? context.arrivalFactorOne;
}

function topOverlay(context: FlowContext): SignInOverlay | undefined {
  return currentFactorOne(context).overlay.at(-1);
}

function changeFactorOne(
  context: FlowContext,
  change: Partial<FactorOneState>,
  direction: FlowDirection = context.direction,
) {
  return { factorOne: { ...currentFactorOne(context), ...change }, direction };
}

/**
 * Factor-one's events, taken in every state that shows its card. A new sign-in starts it over from the result, and
 * help opens over the card. The card's method and its list stay as the sign-in first listed them, as `ui`'s
 * `SignInFactorOne` keeps them, so a sign-in that completes and lists no methods keeps its card until the session is
 * active.
 */
const factorOneEvents = {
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
  SHOW_HELP: {
    guard: context => topOverlay(context) !== 'help',
    actions: flow.assign(context =>
      changeFactorOne(context, { overlay: [...currentFactorOne(context).overlay, 'help'] }, 1),
    ),
  },
  BACK: {
    guard: context => currentFactorOne(context).overlay.length > 0,
    actions: flow.assign(context =>
      changeFactorOne(context, { overlay: currentFactorOne(context).overlay.slice(0, -1) }, -1),
    ),
  },
  SENDING: {
    actions: flow.assign((context, event) =>
      changeFactorOne(context, { preparedMethodId: null, lastSendId: event.id }),
    ),
  },
  PREPARED: {
    guard: (context, event) => currentFactorOne(context).lastSendId === event.id,
    actions: flow.assign((context, event) => changeFactorOne(context, { preparedMethodId: event.methodId })),
  },
} satisfies NonNullable<StateConfig<FlowContext, FlowEvent>['on']>;

/**
 * Opening the methods list and picking a method. `failed` takes neither: its sign-in is complete, so a picked code
 * method would prepare on an empty sign-in, and the card only retries the session. `finishing` keeps them so the card's
 * link stays in place, disabled, while the session activates.
 */
const methodEvents = {
  SHOW_METHODS: {
    guard: context => {
      const { overlay, methods, method } = currentFactorOne(context);
      return overlay.length === 0 && otherMethods(methods, method).length > 0;
    },
    actions: flow.assign(context => changeFactorOne(context, { overlay: ['methods'] }, 1)),
  },
  SELECT_METHOD: {
    guard: (context, event) =>
      topOverlay(context) === 'methods' && currentFactorOne(context).methods.some(method => method.id === event.id),
    actions: flow.assign((context, event) =>
      changeFactorOne(
        context,
        { method: currentFactorOne(context).methods.find(method => method.id === event.id) ?? null, overlay: [] },
        1,
      ),
    ),
  },
} satisfies NonNullable<StateConfig<FlowContext, FlowEvent>['on']>;

const flowMachine = flow.createMachine({
  id: 'signInFlow',
  initial: context => FIRST_STATE[context.arrivalIntent],
  context: {
    arrivalIntent: 'visit',
    leave: () => {},
    finish: () => Promise.resolve(),
    sessionId: '',
    frozenModel: null,
    error: undefined,
    arrivalFactorOne: { method: null, methods: [], preparedMethodId: null, lastSendId: null, overlay: [] },
    factorOne: null,
    direction: 1,
  },
  states: {
    signingIn: { on: { ...startFinishing, ...factorOneEvents, ...methodEvents } },
    leaving: { entry: context => context.leave() },
    finishing: {
      on: { ...factorOneEvents, ...methodEvents },
      invoke: flow.fromPromise(context => context.finish(context.sessionId), {
        onDone: { target: 'signedIn' },
        onError: {
          target: 'failed',
          actions: flow.assign<ErrorInvokeEvent>((_, event) => ({
            frozenModel: null,
            error: toLocalizableError(event.error),
          })),
        },
      }),
    },
    failed: {
      exit: flow.assign(() => ({ error: undefined })),
      on: { ...startFinishing, ...factorOneEvents, DISMISS: 'signingIn' },
    },
    signedIn: { on: { ...startFinishing, ...factorOneEvents, ...methodEvents } },
  },
});

type FlowState = typeof flowMachine extends StateMachine<FlowContext, FlowEvent, infer State> ? State : never;

const FINALIZE_STATUS: Record<FlowState, AuthFinalizeStatus> = {
  signingIn: 'idle',
  leaving: 'idle',
  finishing: 'running',
  failed: 'failed',
  signedIn: 'succeeded',
};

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
      codeMethod: SignInCodeMethod | null;
      methods: SignInFactorOneMethodsViewProps;
      help: SignInFactorOneHelpViewProps;
      noMethods: SignInFactorOneHelpViewProps;
    };

export function useSignInController(
  liveModel: SignInReadyModel,
  { router: { route, go } }: { router: RouterScope<typeof signInRoutes> },
): SignInController {
  const errorText = useErrorText();
  const [arrival] = useState(() =>
    signInArrival({ session: liveModel.session, isSingleSession: liveModel.isSingleSession }),
  );
  const [arrivalFactorOne] = useState<FactorOneState>(() => ({
    method: liveModel.factorOne.startingMethod,
    methods: liveModel.factorOne.methods,
    preparedMethodId: liveModel.factorOne.initialPreparedMethodId,
    lastSendId: null,
    overlay: [],
  }));
  const [snapshot, send, actor] = useMachine(flowMachine, {
    context: {
      arrivalIntent: arrival.intent,
      leave: liveModel.leave,
      finish: liveModel.finish,
      arrivalFactorOne,
    },
  });
  const override = sessionOverride({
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
  const codeSends = useRef({ count: 0, settled: Promise.resolve() });

  useRouteGuard({ route, go }, shownRoute);

  if (override.type === 'leave' || override.type === 'done') {
    return { status: 'hidden' };
  }

  const onNext = (result: SignInResult) => {
    const next = nextFor(result, shownRoute);
    switch (next.type) {
      case 'route':
        send({ type: 'START_FACTOR_ONE', method: result.startingMethod, methods: result.methods });
        moveTo(next.route, undefined);
        return;
      case 'finish':
        send({ type: 'FINISH', sessionId: next.sessionId, frozenModel: model });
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
  const screen = signInScreen(shownRoute, factorOne.method, factorOne.overlay, model.factorOne.noMethods);
  const onEditIdentifier = () => {
    send({ type: 'DISMISS' });
    go('start');
  };
  const onBack = () => send({ type: 'BACK' });
  const onShowHelp = () => send({ type: 'SHOW_HELP' });
  const onEmailSupport = () => window.location.assign(`mailto:${model.factorOne.supportEmail}`);
  const canShowMethods = actor.can({ type: 'SHOW_METHODS' });
  // FAPI keeps one code per sign-in, the last one prepared, so each send waits for the one before it to settle.
  const sendCode = async (method: SignInCodeMethod) => {
    const sends = codeSends.current;
    const id = ++sends.count;
    send({ type: 'SENDING', id });
    const sent = sends.settled.then(() => model.factorOne.send(method));
    sends.settled = sent.catch(() => undefined);
    await sent;
    send({ type: 'PREPARED', id, methodId: method.id });
  };

  return {
    status: 'ready',
    screen,
    direction: screen === 'start' ? -1 : snapshot.context.direction,
    model,
    start: screenFlow,
    factorOne: {
      ...screenFlow,
      onEditIdentifier,
      onUseAnotherMethod: canShowMethods ? () => send({ type: 'SHOW_METHODS' }) : undefined,
      onShowHelp: canShowMethods ? undefined : onShowHelp,
      preparedMethodId: factorOne.preparedMethodId,
      sendCode: model.result.status === 'complete' ? undefined : sendCode,
    },
    codeMethod: factorOne.method && factorOne.method.strategy !== 'password' ? factorOne.method : null,
    methods: {
      methods: otherMethods(factorOne.methods, factorOne.method),
      onSelectMethod: id => send({ type: 'SELECT_METHOD', id }),
      onShowHelp,
      onBack,
    },
    help: { onEmailSupport, onBack },
    noMethods: { onEmailSupport, onBack: onEditIdentifier },
  };
}
