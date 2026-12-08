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
import type { AuthFinalizeStatus, AuthSessionOverride } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import type { SignUpCreateResult, SignUpReadyModel } from './sign-up.model';
import type { SignUpRoute, SignUpRouteFacts, signUpRoutes, SignUpTaskKey } from './sign-up.routes';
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

type SignUpArrivalIntent = 'visit' | 'ticket' | 'return' | 'emailLink' | 'chooseConnection' | 'finish';

interface ActivityContext {
  arrivalIntent: SignUpArrivalIntent;
  redeemTicket: () => Promise<void>;
  completeReturn: () => Promise<void>;
  completeEmailLink: () => Promise<void>;
  finish: () => Promise<void>;
  canRedeemTicket: () => boolean;
  startEnterpriseSso: () => Promise<void>;
  listConnections: () => Promise<void>;
  connections: readonly AuthProvider[] | undefined;
  wallets: readonly AuthProvider[] | undefined;
  frozenModel: SignUpReadyModel | null;
  activate: (() => Promise<void>) | undefined;
  frozenScreen: 'loading' | undefined;
  keepsProviderPending: boolean;
  showsFailedLink: boolean;
  linkStatus: SignUpEmailLinkStatusScreen | undefined;
  error: ErrorDescription | undefined;
  onFinalized: (() => void) | undefined;
}

type FinalizeStart = {
  type: 'FINALIZE';
  frozenModel: SignUpReadyModel;
  activate: () => Promise<void>;
  frozenScreen?: 'loading';
  keepsProviderPending?: boolean;
  showsFailedLink?: boolean;
  onFinalized: () => void;
};

type ChooseConnection = { type: 'CHOOSE_CONNECTION'; connections: readonly AuthProvider[] };

type ChooseWallet = { type: 'CHOOSE_WALLET'; wallets: readonly AuthProvider[] };

type ShowLinkStatus = { type: 'SHOW_LINK_STATUS'; linkStatus: SignUpEmailLinkStatusScreen };

type ActivityEvent =
  | FinalizeStart
  | ChooseConnection
  | ShowLinkStatus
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
    actions: activity.assign<FinalizeStart>((_, event) => ({
      frozenModel: event.frozenModel,
      activate: event.activate,
      frozenScreen: event.frozenScreen ?? frozenScreen,
      keepsProviderPending: event.keepsProviderPending ?? false,
      showsFailedLink: event.showsFailedLink ?? false,
      onFinalized: event.onFinalized,
      error: undefined,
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

const whileIdle = {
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

const FIRST_STATE = {
  visit: 'idle',
  ticket: 'redeemingTicket',
  return: 'completingReturn',
  emailLink: 'completingEmailLink',
  chooseConnection: 'listingConnections',
  finish: 'finishing',
} as const satisfies Record<SignUpArrivalIntent, string>;

const activityMachine = activity.createMachine({
  id: 'signUpActivity',
  initial: context => FIRST_STATE[context.arrivalIntent],
  context: {
    arrivalIntent: 'visit',
    redeemTicket: () => Promise.resolve(),
    completeReturn: () => Promise.resolve(),
    completeEmailLink: () => Promise.resolve(),
    finish: () => Promise.resolve(),
    canRedeemTicket: () => false,
    startEnterpriseSso: () => Promise.resolve(),
    listConnections: () => Promise.resolve(),
    connections: undefined,
    wallets: undefined,
    frozenModel: null,
    activate: undefined,
    frozenScreen: undefined,
    keepsProviderPending: false,
    showsFailedLink: false,
    linkStatus: undefined,
    error: undefined,
    onFinalized: undefined,
  },
  states: {
    idle: {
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
    completingReturn: {
      invoke: activity.fromPromise(context => context.completeReturn(), {
        // A ticket that came back with the return is redeemed once the return is done.
        onDone: returnDone,
        onError: arrivalFailed,
      }),
      on: whileReturning,
    },
    completingEmailLink: {
      invoke: activity.fromPromise(context => context.completeEmailLink(), {
        onDone: returnDone,
        onError: arrivalFailed,
      }),
      on: whileReturning,
    },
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
    finishing: {
      invoke: activity.fromPromise(context => context.finish(), {
        onDone: { target: 'idle' },
        onError: arrivalFailed,
      }),
      on: { ...finalizeShowing('loading'), ...startCompletingReturn },
    },
    arrivalFailed: {
      exit: clearError,
      on: { ...whileIdle, SUBMIT: 'idle', DISMISS: 'idle' },
    },
    finalizing: {
      invoke: activity.fromPromise(context => context.activate?.() ?? Promise.resolve(), {
        onDone: { target: 'finalized', actions: context => context.onFinalized?.() },
        onError: [
          {
            // A session an email link created that can't be activated shows the failed link, as ui does.
            target: 'showingLinkStatus',
            guard: context => context.showsFailedLink,
            actions: activity.assign<ErrorInvokeEvent>(() => ({
              frozenModel: null,
              activate: undefined,
              frozenScreen: undefined,
              linkStatus: { status: 'failed' },
            })),
          },
          {
            target: 'failed',
            actions: activity.assign<ErrorInvokeEvent>((_, event) => ({
              frozenModel: null,
              activate: undefined,
              frozenScreen: undefined,
              keepsProviderPending: false,
              error: toLocalizableError(event.error),
            })),
          },
        ],
      }),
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
  /** The guard leaves a return route alone while this runs on it. */
  holdsRoute?: true;
  error?: 'arrival' | 'finalize';
}

const ACTIVITY: Record<ActivityState, ActivityFacts> = {
  idle: { finalizeStatus: 'idle' },
  redeemingTicket: { finalizeStatus: 'idle', screen: 'loading' },
  completingReturn: { finalizeStatus: 'idle', screen: 'loading', holdsRoute: true },
  completingEmailLink: { finalizeStatus: 'idle', screen: 'loading', holdsRoute: true },
  startingEnterpriseSso: { finalizeStatus: 'idle', screen: 'loading' },
  listingConnections: { finalizeStatus: 'idle', screen: 'loading' },
  choosingConnection: { finalizeStatus: 'idle' },
  choosingWallet: { finalizeStatus: 'idle' },
  showingLinkStatus: { finalizeStatus: 'idle' },
  finishing: { finalizeStatus: 'idle', screen: 'loading' },
  arrivalFailed: { finalizeStatus: 'idle', error: 'arrival' },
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

function redeemsTicket(
  model: SignUpReadyModel,
  route: SignUpRoute,
  override: AuthSessionOverride<SignUpTaskKey>,
): boolean {
  if (!model.attempt.ticket || override.type !== 'none') {
    return false;
  }
  return route === 'start' || correctRoute(route, override, model.attempt.step, routeFacts(model)) === 'start';
}

function arrivalIntentFor(
  model: SignUpReadyModel,
  route: SignUpRoute,
  override: AuthSessionOverride<SignUpTaskKey>,
): SignUpArrivalIntent {
  if (route === 'verify') {
    return 'emailLink';
  }
  if ((route === 'ssoCallback' || (route === 'start' && model.attempt.hasReturnError)) && override.type !== 'leave') {
    return 'return';
  }
  const { step } = model.attempt;
  if (override.type === 'none' && (step.type === 'complete' || step.type === 'transfer')) {
    return 'finish';
  }
  if (override.type === 'none' && correctRoute(route, override, step, routeFacts(model)) === 'enterpriseConnections') {
    return 'chooseConnection';
  }
  return redeemsTicket(model, route, override) ? 'ticket' : 'visit';
}

// A value shows on the route it appeared on. Leaving that route drops it for good, so coming back does not show it again.
function useShownOn<Value>(route: SignUpRoute, value: Value | undefined): Value | undefined {
  const [shown, setShown] = useState({ route, source: value, value });
  if (shown.source !== value) {
    setShown({ route, source: value, value });
  } else if (shown.route !== route && shown.value !== undefined) {
    setShown({ route, source: value, value: undefined });
  }
  return shown.route === route ? shown.value : undefined;
}

type SignUpControllerResult =
  | { status: 'hidden' }
  | (Omit<
      SignUpViewProps,
      'applicationName' | 'applicationLogo' | 'taskChooseOrganization' | 'verifyEmail' | 'verifyPhone' | 'protectCheck'
    > & {
      status: 'ready';
      attempt?: string;
      verifyEmail: SignUpVerifyScreen;
      verifyEmailLink?: SignUpEmailLinkScreen;
      verifyPhone: SignUpVerifyScreen;
      protectCheck: SignUpProtectScreen;
    });

function useRouteMove(route: SignUpRoute | undefined, go: RouterScope<typeof signUpRoutes>['go']) {
  const [departure, setDeparture] = useState<{ from: SignUpRoute | undefined; origin: 'provider' | undefined }>();
  if (departure && departure.from !== route) {
    setDeparture(undefined);
  }
  const current = departure?.from === route ? departure : undefined;

  const moveTo = (target: SignUpRoute, origin: 'provider' | undefined, options?: { replace: boolean }) => {
    if (route !== target) {
      setDeparture({ from: route, origin });
      go(target, undefined, options);
    }
  };

  return { moveTo, isMoving: current !== undefined, isMovingByProvider: current?.origin === 'provider' };
}

export function useSignUpController(
  liveModel: SignUpReadyModel,
  { router: { route, go }, isTaskLoaded }: { router: RouterScope<typeof signUpRoutes>; isTaskLoaded: boolean },
): SignUpControllerResult {
  const actions = usePendingAction<'startOver'>();
  const errorText = useErrorText();
  const facts = {
    session: liveModel.session,
    isSingleSession: liveModel.instance.isSingleSession,
    isTaskLoaded,
    isSignedOutOnly: isSignedOutOnlyRoute(route),
  };
  const [arrival] = useState(() => {
    const session = liveModel.session.type;
    const override = sessionOverride({
      ...facts,
      sessionOnArrival: session,
      arrivedForResult: route === 'verify',
      isShowingResult: false,
      finalizeStatus: 'idle',
    });
    return {
      session,
      leave: liveModel.navigation.goToAfterSignUp,
      intent: arrivalIntentFor(liveModel, route, override),
    };
  });
  const [activitySnapshot, sendActivity] = useMachine(activityMachine, {
    context: {
      arrivalIntent: arrival.intent,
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
      finish: async () => {
        await Promise.resolve();
        flushSync(() => advance(attempt.step));
      },
      canRedeemTicket: (): boolean => !model.details.inTicketSignUp && redeemsTicket(model, route, override),
      completeReturn: async () => {
        const result = await attempt.completeReturn();
        if (result) {
          flushSync(() => advance(result));
        }
      },
      completeEmailLink: async () => {
        await Promise.resolve();
        const result = attempt.completeEmailLink();
        flushSync(() => advance(result));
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
    },
  });
  const landing = landingRoute(route);
  const [blocked, block] = useState<AuthActionBlockedDetails>();
  const blockedDetails = useShownOn(landing, blocked);
  const hasLeft = useRef(false);
  const connectionActions = usePendingAction<string>();
  const expiredProtectReloads = useRef(0);
  const activityFacts = ACTIVITY[activitySnapshot.value];
  const override = sessionOverride({
    ...facts,
    sessionOnArrival: arrival.session,
    // A page an email link opens shows the link's result whatever session the visitor has.
    arrivedForResult: arrival.intent === 'emailLink',
    isShowingResult: activitySnapshot.value === 'showingLinkStatus',
    finalizeStatus: activityFacts.finalizeStatus,
  });
  const isHolding = override.type === 'hold';
  const isLeaving = override.type === 'leave';
  const { moveTo, isMoving, isMovingByProvider } = useRouteMove(route, go);
  const isHeld = isHolding || isMoving;

  useEffect(() => {
    if (isLeaving && !hasLeft.current) {
      hasLeft.current = true;
      arrival.leave();
    }
  }, [isLeaving, arrival]);

  const model = isHolding ? (activitySnapshot.context.frozenModel ?? liveModel) : liveModel;
  const { attempt, navigation, verification } = model;
  const { connections, wallets } = activitySnapshot.context;
  const isLoading = activityFacts.screen === 'loading';
  const correctedRoute =
    activityFacts.holdsRoute && isReturnRoute(route)
      ? route
      : correctRoute(route, override, attempt.step, routeFacts(model));
  const shownEmailLinkStatus = activitySnapshot.context.linkStatus;
  const isHidden = isLeaving || override.type === 'done';
  const isHiddenNow = useRef(isHidden);

  useEffect(() => {
    isHiddenNow.current = isHidden;
  }, [isHidden]);

  useRouteGuard({ route, go }, correctedRoute);
  const solanaWallets = useSolanaWallets({ enabled: correctedRoute === 'wallets' });

  const advance = (result: SignUpCreateResult, origin?: 'provider') => {
    if (result.type === 'blocked') {
      block(result.details);
      return;
    }
    if (result.type === 'email_link_status') {
      sendActivity({ type: 'SHOW_LINK_STATUS', linkStatus: { status: result.status } });
      return;
    }
    if (result.type === 'complete') {
      sendActivity({
        type: 'FINALIZE',
        frozenModel: model,
        activate: model.attempt.finalize,
        onFinalized: details.clear,
      });
      return;
    }
    if (result.type === 'signed_in') {
      sendActivity({
        type: 'FINALIZE',
        frozenModel: model,
        activate: () => model.attempt.finalizeSignIn(result),
        // A return has no screen of its own to freeze, so the loading screen stays up.
        frozenScreen: result.from === 'return' ? 'loading' : undefined,
        keepsProviderPending: result.from === 'wallet',
        onFinalized: details.clear,
      });
      return;
    }
    if (result.type === 'signed_up') {
      const { signUp } = result;
      sendActivity({
        type: 'FINALIZE',
        frozenModel: model,
        activate: () => model.attempt.finalize(signUp),
        keepsProviderPending: true,
        onFinalized: details.clear,
      });
      return;
    }
    if (result.type === 'session') {
      const { sessionId } = result;
      sendActivity({
        type: 'FINALIZE',
        frozenModel: model,
        activate: () => model.attempt.finalize(sessionId),
        frozenScreen: 'loading',
        showsFailedLink: true,
        onFinalized: details.clear,
      });
      return;
    }
    if (result.type === 'transfer') {
      sendActivity({ type: 'COMPLETE_RETURN' });
      return;
    }
    if (result.type === 'wallets') {
      sendActivity({ type: 'CHOOSE_WALLET', wallets: result.wallets });
      moveTo('wallets', origin);
      return;
    }
    if (result.type === 'enterprise_connections') {
      sendActivity({ type: 'CHOOSE_CONNECTION', connections: result.connections });
      moveTo('enterpriseConnections', origin);
      return;
    }
    const nextRoute = routeFor(result, route);
    if (nextRoute) {
      moveTo(nextRoute, origin, { replace: !allowedRoute(route, result) });
    }
    if (nextRoute === 'enterpriseConnections') {
      sendActivity({ type: 'START_ENTERPRISE_SSO' });
    }
  };

  // A screen's action keeps running after the flow hides, and may hold the `next` from when it mounted.
  const next = (result: SignUpCreateResult, origin?: 'provider') => {
    if (!isHiddenNow.current) {
      advance(result, origin);
    }
  };

  const failure = activitySnapshot.context.error;
  const arrivalFailure = useShownOn(landing, activityFacts.error === 'arrival' ? failure : undefined);
  const arrivalError = arrivalFailure && errorText(arrivalFailure);
  const finalizeError = activityFacts.error === 'finalize' && failure ? errorText(failure) : undefined;
  const screenError = finalizeError ?? arrivalError ?? actions.error;
  const details = useSignUpDetailsController(model.details, {
    purpose: correctedRoute === 'continue' ? 'continue' : 'start',
    isBusy: actions.isPending || isHeld || isLoading,
    isHeldByProvider: (isHolding && activitySnapshot.context.keepsProviderPending) || isMovingByProvider,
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
  const lastRoute = useRef(correctedRoute);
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
      isLoading,
      heldScreen: isHolding ? activitySnapshot.context.frozenScreen : undefined,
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
