import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { AuthActionBlockedDetails, AuthProvider } from '../../blocks/auth';
import { usePendingAction } from '../../hooks/use-pending-action';
import { useSolanaWallets } from '../../hooks/use-solana-wallets';
import type { ErrorDescription } from '../../localization';
import { useErrorText } from '../../localization';
import { setup } from '../../machine/setup';
import type { ErrorInvokeEvent, StateMachine } from '../../machine/types';
import { useMachine } from '../../machine/use-machine';
import { useRouteGuard } from '../../routing/use-route-guard';
import type { RouterScope } from '../../routing/use-router';
import { toLocalizableError } from '../../utils/errors';
import { REDIRECT_HOLD_MS } from '../../utils/redirect';
import type { AuthFinalizeStatus, AuthTaskStatus } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import { useRouteMove } from '../auth-flow/use-route-move';
import type { SignUpArrival } from './sign-up.arrival';
import { redeemsTicket, signUpArrival } from './sign-up.arrival';
import type { SignUpCreateResult, SignUpReadyModel } from './sign-up.model';
import type { SignUpRoute, SignUpRouteFacts, signUpRoutes } from './sign-up.routes';
import {
  allowedRoute,
  correctRoute,
  detailsRouteFor,
  isReturnRoute,
  isSignedOutOnlyRoute,
  landingRoute,
  routeFor,
} from './sign-up.routes';
import type {
  SignUpEmailLinkScreen,
  SignUpEmailLinkStatusScreen,
  SignUpProtectScreen,
  SignUpScreen,
  SignUpVerifyScreen,
  SignUpViewProps,
} from './sign-up.types';
import { useSignUpDetailsController } from './sign-up-details/sign-up-details.controller';

// What a finish shows while it runs or fails is kept on the activation in context, where `docs/controllers.md`
// (Machines) keeps a phase the user sees in a named state. Every finish runs the same `activate` invoke, so the states
// cannot tell one finish from another.
interface Activation {
  activate: () => Promise<void>;
  frozenScreen?: 'loading';
  keepsProviderPending?: boolean;
  showsFailedLink?: boolean;
}

interface ActivityContext {
  arrivalIntent: SignUpArrival['intent'];
  leave: () => void;
  redeemTicket: () => Promise<void>;
  completeReturn: () => Promise<void>;
  reportReturnError: () => Promise<void>;
  canRedeemTicket: () => boolean;
  startEnterpriseSso: () => Promise<void>;
  listConnections: () => Promise<void>;
  connections: readonly AuthProvider[] | undefined;
  wallets: readonly AuthProvider[] | undefined;
  frozenModel: SignUpReadyModel | null;
  activation: Activation | undefined;
  activationOnArrival: Pick<FinalizeStart, 'frozenModel' | 'activation'> | undefined;
  linkStatus: SignUpEmailLinkStatusScreen | undefined;
  error: ErrorDescription | undefined;
  onFinalized: () => void;
}

type FinalizeStart = { type: 'FINALIZE'; frozenModel: SignUpReadyModel; activation: Activation };

type ChooseConnection = { type: 'CHOOSE_CONNECTION'; connections: readonly AuthProvider[] };

type ChooseWallet = { type: 'CHOOSE_WALLET'; wallets: readonly AuthProvider[] };

type ShowLinkStatus = { type: 'SHOW_LINK_STATUS'; linkStatus: SignUpEmailLinkStatusScreen };

type ActivityEvent =
  | FinalizeStart
  | ChooseConnection
  | ShowLinkStatus
  | { type: 'ARRIVE' }
  | { type: 'COMPLETE_RETURN' }
  | { type: 'START_ENTERPRISE_SSO' }
  | { type: 'CANCEL_CONNECTIONS' }
  | ChooseWallet
  | { type: 'CANCEL_WALLETS' }
  | { type: 'DISMISS' }
  | { type: 'SUBMIT' };

const activity = setup<ActivityContext, ActivityEvent>();

const finalizeShowing = (frozenScreen: 'loading' | undefined) => ({
  FINALIZE: {
    target: 'finalizing' as const,
    actions: activity.assign<FinalizeStart>((_, { frozenModel, activation }) => ({
      frozenModel,
      activation: { ...activation, frozenScreen: activation.frozenScreen ?? frozenScreen },
    })),
  },
});

const startFinalizing = finalizeShowing(undefined);

const clearError = activity.assign(() => ({ error: undefined }));

const arrivalFailed = {
  target: 'arrivalFailed' as const,
  actions: activity.assign<ErrorInvokeEvent>((_, event) => ({ error: toLocalizableError(event.error) })),
};

const startCompletingReturn = { COMPLETE_RETURN: { target: 'completingReturn' as const } };

const startEnterpriseSso = { START_ENTERPRISE_SSO: { target: 'startingEnterpriseSso' as const } };

const chooseConnection = {
  CHOOSE_CONNECTION: {
    target: 'choosingConnection' as const,
    actions: activity.assign<ChooseConnection>((_, event) => ({ connections: event.connections })),
  },
};

const chooseWallet = {
  CHOOSE_WALLET: {
    target: 'choosingWallet' as const,
    actions: activity.assign<ChooseWallet>((_, event) => ({ wallets: event.wallets })),
  },
};

// The status a page opened from an email link shows stays for the rest of the mount.
const showLinkStatus = {
  SHOW_LINK_STATUS: {
    target: 'showingLinkStatus' as const,
    actions: activity.assign<ShowLinkStatus>((_, event) => ({ linkStatus: event.linkStatus })),
  },
};

const FIRST_STATE = {
  visit: 'idle',
  leave: 'leaving',
  ticket: 'redeemingTicket',
  return: 'completingReturn',
  returnError: 'reportingReturnError',
  enterpriseConnections: 'listingConnections',
  enterpriseSso: 'startingEnterpriseSso',
  activate: 'activatingOnArrival',
  linkStatus: 'showingLinkStatus',
} as const satisfies Record<SignUpArrival['intent'], string>;

const arrive = {
  ARRIVE: Object.entries(FIRST_STATE).map(([intent, target]) => ({
    target,
    guard: (context: ActivityContext) => context.arrivalIntent === intent,
  })),
};

const whileIdle = {
  ...arrive,
  ...startFinalizing,
  ...startCompletingReturn,
  ...startEnterpriseSso,
  ...chooseConnection,
  ...chooseWallet,
  ...showLinkStatus,
};

const returnDone = [
  { target: 'redeemingTicket' as const, guard: (context: ActivityContext) => context.canRedeemTicket() },
  { target: 'idle' as const },
];

const whileReturning = { ...startFinalizing, ...startEnterpriseSso, ...chooseConnection, ...showLinkStatus };

const returning = (run: (context: ActivityContext) => Promise<void>) => ({
  invoke: activity.fromPromise(run, {
    // A ticket that came back with the return is redeemed once the return is done.
    onDone: returnDone,
    onError: arrivalFailed,
  }),
  on: whileReturning,
});

const activate = activity.fromPromise(context => context.activation?.activate() ?? Promise.resolve(), {
  onDone: { target: 'finalized', actions: context => context.onFinalized() },
  onError: [
    {
      // A session an email link created that can't be activated shows the failed link, as ui does.
      target: 'showingLinkStatus',
      guard: context => Boolean(context.activation?.showsFailedLink),
      actions: activity.assign<ErrorInvokeEvent>(() => ({
        frozenModel: null,
        activation: undefined,
        linkStatus: { status: 'failed' },
      })),
    },
    {
      target: 'failed',
      actions: activity.assign<ErrorInvokeEvent>((_, event) => ({
        frozenModel: null,
        activation: undefined,
        error: toLocalizableError(event.error),
      })),
    },
  ],
});

const activityMachine = activity.createMachine({
  id: 'signUpActivity',
  initial: context => FIRST_STATE[context.arrivalIntent],
  context: {
    arrivalIntent: 'visit',
    leave: () => {},
    redeemTicket: () => Promise.resolve(),
    completeReturn: () => Promise.resolve(),
    reportReturnError: () => Promise.resolve(),
    canRedeemTicket: () => false,
    startEnterpriseSso: () => Promise.resolve(),
    listConnections: () => Promise.resolve(),
    connections: undefined,
    wallets: undefined,
    frozenModel: null,
    activation: undefined,
    activationOnArrival: undefined,
    linkStatus: undefined,
    error: undefined,
    onFinalized: () => {},
  },
  states: {
    idle: {
      on: whileIdle,
    },
    leaving: {
      entry: context => context.leave(),
      on: whileIdle,
    },
    redeemingTicket: {
      invoke: activity.fromPromise(context => context.redeemTicket(), {
        onDone: { target: 'idle' },
        onError: arrivalFailed,
      }),
      // An invitation that completes on redemption finalizes before it settles. Arrival work has no screen to freeze, so loading stays up.
      on: { ...finalizeShowing('loading'), ...startEnterpriseSso, ...chooseConnection },
    },
    completingReturn: returning(context => context.completeReturn()),
    reportingReturnError: returning(context => context.reportReturnError()),
    startingEnterpriseSso: {
      invoke: activity.fromPromise(context => context.startEnterpriseSso(), {
        onDone: { target: 'idle' },
        onError: arrivalFailed,
      }),
      on: chooseConnection,
    },
    listingConnections: {
      invoke: activity.fromPromise(context => context.listConnections(), {
        onDone: { target: 'idle' },
        onError: arrivalFailed,
      }),
      on: chooseConnection,
    },
    choosingConnection: {
      on: {
        ...whileIdle,
        CANCEL_CONNECTIONS: { target: 'idle', actions: activity.assign(() => ({ connections: undefined })) },
      },
    },
    choosingWallet: {
      on: {
        ...whileIdle,
        CANCEL_WALLETS: { target: 'idle', actions: activity.assign(() => ({ wallets: undefined })) },
      },
    },
    activatingOnArrival: {
      entry: activity.assign(context => context.activationOnArrival ?? {}),
      invoke: activate,
    },
    arrivalFailed: {
      exit: clearError,
      on: { ...whileIdle, SUBMIT: 'idle', DISMISS: 'idle' },
    },
    finalizing: {
      invoke: activate,
    },
    showingLinkStatus: {
      on: whileIdle,
    },
    failed: {
      exit: clearError,
      on: { ...whileIdle, DISMISS: 'idle' },
    },
    finalized: {
      on: startFinalizing,
    },
  },
});

type ActivityState =
  typeof activityMachine extends StateMachine<ActivityContext, ActivityEvent, infer State> ? State : never;

interface ActivityFacts {
  finalizeStatus: AuthFinalizeStatus;
  screen?: 'loading';
  holdsRoute?: true;
  error?: 'arrival' | 'finalize';
}

const ACTIVITY: Record<ActivityState, ActivityFacts> = {
  idle: { finalizeStatus: 'idle' },
  leaving: { finalizeStatus: 'idle' },
  redeemingTicket: { finalizeStatus: 'idle', screen: 'loading' },
  completingReturn: { finalizeStatus: 'idle', screen: 'loading', holdsRoute: true },
  reportingReturnError: { finalizeStatus: 'idle', screen: 'loading' },
  startingEnterpriseSso: { finalizeStatus: 'idle', screen: 'loading' },
  listingConnections: { finalizeStatus: 'idle', screen: 'loading' },
  choosingConnection: { finalizeStatus: 'idle' },
  choosingWallet: { finalizeStatus: 'idle' },
  showingLinkStatus: { finalizeStatus: 'idle' },
  arrivalFailed: { finalizeStatus: 'idle', error: 'arrival' },
  activatingOnArrival: { finalizeStatus: 'running', screen: 'loading' },
  finalizing: { finalizeStatus: 'running' },
  failed: { finalizeStatus: 'failed', error: 'finalize' },
  finalized: { finalizeStatus: 'succeeded' },
};

interface SignUpScreenFacts {
  isLoading: boolean;
  heldScreen: 'loading' | undefined;
  isBlocked: boolean;
  hasConnections: boolean;
  hasEmailLinkStatus: boolean;
  hasAlternativePhone: boolean;
}

function screenFor(
  route: SignUpRoute | undefined,
  { attempt, instance }: SignUpReadyModel,
  { isLoading, heldScreen, isBlocked, hasConnections, hasEmailLinkStatus, hasAlternativePhone }: SignUpScreenFacts,
): SignUpScreen {
  if (isLoading) {
    return 'loading';
  }
  if (heldScreen) {
    return heldScreen;
  }
  if (hasEmailLinkStatus) {
    return 'emailLinkStatus';
  }
  if (route === undefined || (route === 'enterpriseConnections' && !hasConnections)) {
    return 'startOver';
  }
  if (isReturnRoute(route)) {
    return 'loading';
  }
  if (
    isBlocked &&
    (route === 'start' || route === 'wallets' || route === 'protectCheck' || route === 'continueProtectCheck')
  ) {
    return 'actionBlocked';
  }
  if (route !== 'start') {
    return route;
  }
  if (instance.signUpMode !== 'public' && !attempt.ticket) {
    return instance.signUpMode;
  }
  return hasAlternativePhone ? 'alternativePhone' : 'start';
}

function routeFacts({ verification, details }: SignUpReadyModel): SignUpRouteFacts {
  return {
    hasEmailLink: Boolean(verification.emailLink?.target),
    canChooseWallet: details.web3Providers.some(provider => provider.walletPicker),
  };
}

type ActivatedResult = Extract<SignUpCreateResult, { type: 'complete' | 'session' | 'signed_in' | 'signed_up' }>;

function arrivalRoute(route: SignUpRoute, arrival: SignUpArrival): SignUpRoute | undefined {
  return isReturnRoute(route) && 'landsOn' in arrival ? arrival.landsOn : undefined;
}

function arrivalContext(
  arrival: SignUpArrival,
  model: SignUpReadyModel,
): Pick<ActivityContext, 'arrivalIntent' | 'activationOnArrival'> {
  return {
    arrivalIntent: arrival.intent,
    activationOnArrival:
      arrival.intent === 'activate'
        ? {
            frozenModel: model,
            activation: { ...activationFor(arrival.activation, model), frozenScreen: 'loading' },
          }
        : undefined,
  };
}

function activationFor(result: ActivatedResult, { attempt }: SignUpReadyModel): Activation {
  switch (result.type) {
    case 'complete':
      return { activate: () => attempt.finalize() };
    case 'signed_in':
      return {
        activate: () => attempt.finalizeSignIn(result),
        // A return has no screen of its own to freeze, so the loading screen stays up.
        frozenScreen: result.from === 'return' ? 'loading' : undefined,
        keepsProviderPending: result.from === 'wallet',
      };
    case 'signed_up':
      return { activate: () => attempt.finalize(result.signUp), keepsProviderPending: true };
    case 'session':
      return { activate: () => attempt.finalize(result.sessionId), frozenScreen: 'loading', showsFailedLink: true };
  }
}

// An activation's screen is for its own hold. The task's action holds the task.
function heldScreenFor({ activation }: ActivityContext, task: AuthTaskStatus): 'loading' | undefined {
  return task === 'busy' ? undefined : activation?.frozenScreen;
}

function useUntilRouteChanges<Value>(route: SignUpRoute, value: Value | undefined): Value | undefined {
  const [held, setHeld] = useState({ route, source: value, value });
  const isNewValue = held.source !== value;
  const hasLeftRoute = held.route !== route;
  if (isNewValue) {
    setHeld({ route, source: value, value });
  } else if (hasLeftRoute && held.value !== undefined) {
    setHeld({ route, source: value, value: undefined });
  }
  return hasLeftRoute ? undefined : held.value;
}

function useArrival(route: SignUpRoute, decide: () => SignUpArrival): SignUpArrival {
  const [arrival, setArrival] = useState(decide);
  if (isReturnRoute(route) && arrival.route !== route) {
    setArrival(decide());
  }
  return arrival;
}

type SignUpControllerResult =
  | { status: 'hidden' }
  | (Omit<
      SignUpViewProps,
      | 'applicationName'
      | 'applicationLogo'
      | 'taskChooseOrganization'
      | 'taskSetupMfa'
      | 'verifyEmail'
      | 'verifyPhone'
      | 'protectCheck'
    > & {
      status: 'ready';
      attempt?: string;
      verifyEmail: SignUpVerifyScreen;
      verifyEmailLink?: SignUpEmailLinkScreen;
      verifyPhone: SignUpVerifyScreen;
      protectCheck: SignUpProtectScreen;
    });

export function useSignUpController(
  liveModel: SignUpReadyModel,
  { router: { route, go }, task }: { router: RouterScope<typeof signUpRoutes>; task: AuthTaskStatus },
): SignUpControllerResult {
  const actions = usePendingAction<'startOver'>();
  const errorText = useErrorText();
  const sessionFacts = {
    session: liveModel.session,
    isSingleSession: liveModel.instance.isSingleSession,
    task,
  };
  const ticketFacts = (model: SignUpReadyModel) => ({
    route,
    step: model.attempt.step,
    hasTicket: Boolean(model.attempt.ticket),
    routeFacts: routeFacts(model),
  });
  const decideArrival = () =>
    signUpArrival({
      ...ticketFacts(liveModel),
      ...sessionFacts,
      hasReturnError: liveModel.attempt.hasReturnError,
      emailLinkResult: liveModel.attempt.emailLinkResult,
    });
  const arrival = useArrival(route, decideArrival);
  const [activitySnapshot, sendActivity] = useMachine(activityMachine, {
    context: {
      ...arrivalContext(arrival, liveModel),
      leave: liveModel.navigation.goToAfterSignUp,
      redeemTicket: async () => {
        const { result, emailAddress } = await attempt.redeemTicket().catch((error: unknown) => {
          flushSync(attempt.forgetTicket);
          throw error;
        });
        // The machine's store renders synchronously, so apply the route first or `start` shows for one frame.
        flushSync(() => {
          if (result.type === 'blocked') {
            attempt.forgetTicket();
          }
          details.adoptInvitation(emailAddress);
          advance(result);
        });
      },
      canRedeemTicket: (): boolean => !model.details.inTicketSignUp && redeemsTicket(ticketFacts(model), override),
      completeReturn: async () => {
        const result = await attempt.completeReturn();
        if (result) {
          flushSync(() => advance(result));
        }
      },
      reportReturnError: async () => {
        const result = await attempt.reportReturnError();
        if (result) {
          flushSync(() => advance(result));
        }
      },
      startEnterpriseSso: async () => {
        const result = await attempt.startEnterpriseSso();
        if (result) {
          flushSync(() => advance(result));
          return;
        }
        await new Promise(resolve => setTimeout(resolve, REDIRECT_HOLD_MS));
      },
      listConnections: async () => {
        const result = await attempt.listEnterpriseConnections();
        flushSync(() => advance(result));
      },
      onFinalized: () => details.clear(),
    },
  });
  const landing = landingRoute(route);
  const [blocked, block] = useState<AuthActionBlockedDetails>();
  const blockedDetails = useUntilRouteChanges(landing, blocked);
  const connectionActions = usePendingAction<string>();
  const expiredProtectReloads = useRef(0);
  const activityFacts = ACTIVITY[activitySnapshot.value];
  const override = sessionOverride({
    ...sessionFacts,
    isSignedOutOnly: isSignedOutOnlyRoute(route),
    sessionOnArrival: arrival.sessionOnArrival,
    arrivedForResult: arrival.arrivedForResult,
    isShowingResult: activitySnapshot.value === 'showingLinkStatus',
    finalizeStatus: activityFacts.finalizeStatus,
  });
  const isHolding = override.type === 'hold';
  const isLeaving = override.type === 'leave';
  const { moveTo, isMoving, isMovingByProvider } = useRouteMove(route, go);
  const isHeld = isHolding || isMoving;

  const model = isHolding ? (activitySnapshot.context.frozenModel ?? liveModel) : liveModel;
  const { attempt, navigation, verification } = model;
  const { connections, wallets } = activitySnapshot.context;
  const isLoading = activityFacts.screen === 'loading';
  const heldReturnRoute = activityFacts.holdsRoute && isReturnRoute(route) ? route : undefined;
  const correctedRoute =
    arrivalRoute(route, arrival) ?? heldReturnRoute ?? correctRoute(route, override, attempt.step, routeFacts(model));
  const shownEmailLinkStatus =
    activitySnapshot.context.linkStatus ?? (arrival.intent === 'linkStatus' ? { status: arrival.status } : undefined);
  const isHidden = isLeaving || override.type === 'done';
  const isHiddenNow = useRef(isHidden);

  useEffect(() => {
    isHiddenNow.current = isHidden;
  }, [isHidden]);

  const lastRoute = useRef(correctedRoute);
  const entersEnterpriseSso =
    correctedRoute === 'enterpriseConnections' && route !== 'enterpriseConnections' && !shownEmailLinkStatus;
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- The guard below can move the route before the finished screen calls `advance`, so SSO starts with the correction, but only while the URL still shows the screen from the last render, so not when the browser's Back opens an old step. The machine ignores the START_ENTERPRISE_SSO `advance` sends after it.
    if (entersEnterpriseSso && lastRoute.current === route) {
      sendActivity({ type: 'START_ENTERPRISE_SSO' });
    }
  }, [entersEnterpriseSso, route, sendActivity]);
  useRouteGuard({ route, go }, correctedRoute);
  const heardArrival = useRef(arrival);
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- Virtual routing applies a return's link after the mount, outside any handler here.
    if (heardArrival.current !== arrival) {
      heardArrival.current = arrival;
      sendActivity({ type: 'ARRIVE' });
    }
  });
  const solanaWallets = useSolanaWallets({ enabled: correctedRoute === 'wallets' });

  const advance = (result: SignUpCreateResult, origin?: 'provider') => {
    switch (result.type) {
      case 'blocked':
        block(result.details);
        return;
      case 'email_link_status':
        sendActivity({ type: 'SHOW_LINK_STATUS', linkStatus: { status: result.status } });
        return;
      case 'complete':
      case 'signed_in':
      case 'signed_up':
      case 'session':
        sendActivity({ type: 'FINALIZE', frozenModel: model, activation: activationFor(result, model) });
        return;
      case 'transfer':
        sendActivity({ type: 'COMPLETE_RETURN' });
        return;
      case 'wallets':
        sendActivity({ type: 'CHOOSE_WALLET', wallets: result.wallets });
        moveTo('wallets', origin);
        return;
      case 'enterprise_connections':
        sendActivity({ type: 'CHOOSE_CONNECTION', connections: result.connections });
        moveTo('enterpriseConnections', origin, { replace: !allowedRoute(landingRoute(route), attempt.step) });
        return;
      case 'start':
      case 'fields':
      case 'verify_email':
      case 'verify_phone':
      case 'enterprise_sso':
      case 'protect':
      case 'unknown': {
        const nextRoute = routeFor(result, route);
        if (nextRoute) {
          moveTo(nextRoute, origin, { replace: !allowedRoute(route, result) });
        }
        if (nextRoute === 'enterpriseConnections') {
          sendActivity({ type: 'START_ENTERPRISE_SSO' });
        }
      }
    }
  };

  // A screen's action keeps running after the flow hides, and may hold the `next` from when it mounted.
  const next = (result: SignUpCreateResult, origin?: 'provider') => {
    if (!isHiddenNow.current) {
      advance(result, origin);
    }
  };

  const failure = activitySnapshot.context.error;
  const arrivalFailure = useUntilRouteChanges(landing, activityFacts.error === 'arrival' ? failure : undefined);
  const arrivalError = arrivalFailure && errorText(arrivalFailure);
  const finalizeError = activityFacts.error === 'finalize' && failure ? errorText(failure) : undefined;
  const screenError = finalizeError ?? arrivalError ?? actions.error;
  const details = useSignUpDetailsController(model.details, {
    purpose: correctedRoute === 'continue' ? 'continue' : 'start',
    isBusy: actions.isPending || isHeld || isLoading,
    isHeldByProvider:
      (isHolding && Boolean(activitySnapshot.context.activation?.keepsProviderPending)) || isMovingByProvider,
    globalErrorMessage: screenError,
    onSubmit: () => {
      actions.reset();
      sendActivity({ type: 'SUBMIT' });
    },
    onNext: next,
    onSignIn: navigation.goToSignIn,
    startEnterpriseSso: attempt.startEnterpriseSso,
    solanaWallets,
    walletsInHand: wallets,
    onLeaveWallets: () => {
      go('start');
      sendActivity({ type: 'CANCEL_WALLETS' });
    },
  });
  // The form outlives its screens. Any route change off it, ours or the host's, clears the password, and leaving
  // start ends a phone channel such as WhatsApp picked there.
  useEffect(() => {
    const left = lastRoute.current;
    lastRoute.current = correctedRoute;
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- The host's Back and Forward change the route outside any handler here.
    if (left === correctedRoute) {
      return;
    }
    if (left === 'start') {
      details.leaveChannel();
    }
    if (!isHolding && (left === 'start' || left === 'continue')) {
      details.clearPassword();
    }
  });

  const verify = {
    onNext: next,
    isPending: isHeld,
    globalErrorMessage: finalizeError,
    onEditIdentifier: () => {
      sendActivity({ type: 'DISMISS' });
      details.leaveChannel();
      go(detailsRouteFor(route));
    },
  };

  if (isHidden) {
    return { status: 'hidden' };
  }

  return {
    status: 'ready',
    screen: screenFor(correctedRoute, model, {
      isLoading: isLoading || entersEnterpriseSso,
      heldScreen: isHolding ? heldScreenFor(activitySnapshot.context, task) : undefined,
      isBlocked: blockedDetails !== undefined,
      hasConnections: connections !== undefined,
      hasEmailLinkStatus: shownEmailLinkStatus !== undefined,
      hasAlternativePhone: details.alternativePhone !== undefined,
    }),
    attempt: attempt.id,
    alternativePhone: details.alternativePhone,
    start: details.start,
    continue: details.continue,
    verifyEmail: { ...verify, verification: verification.email },
    verifyEmailLink: verification.emailLink && { ...verify, link: verification.emailLink },
    verifyPhone: { ...verify, verification: verification.phone },
    protectCheck: {
      protect: model.protect,
      expiredReloads: expiredProtectReloads,
      onNext: next,
      isPending: isHeld,
      globalErrorMessage: finalizeError,
    },
    restricted: {
      globalErrorMessage: details.error ?? screenError,
      onEmailSupport: navigation.emailSupport,
      onJoinWaitlist: navigation.joinWaitlist,
      onSignIn: navigation.goToSignIn,
    },
    actionBlocked: blockedDetails,
    wallets: details.wallets,
    emailLinkStatus: shownEmailLinkStatus,
    enterpriseConnections: connections && {
      options: connections,
      pendingConnectionId: connectionActions.pendingKey,
      globalErrorMessage: connectionActions.error,
      onSelectConnection: (id: string) =>
        void connectionActions.run(id, async () => {
          await attempt.startEnterpriseSso(id);
          await new Promise(resolve => setTimeout(resolve, REDIRECT_HOLD_MS));
        }),
      onCancel: () => {
        go('start', undefined, { replace: true });
        sendActivity({ type: 'CANCEL_CONNECTIONS' });
        connectionActions.reset();
      },
    },
    startOver: {
      isPending: actions.isPending,
      globalErrorMessage: actions.error ?? arrivalError,
      onStartOver: () =>
        void actions.run('startOver', async () => {
          await attempt.reset();
          details.reset();
          go('start');
          sendActivity({ type: 'DISMISS' });
        }),
    },
  };
}
