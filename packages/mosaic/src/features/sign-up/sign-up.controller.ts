import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { AuthActionBlockedDetails } from '../../blocks/auth';
import { usePendingAction } from '../../hooks/use-pending-action';
import type { ErrorDescription } from '../../localization';
import { useErrorText } from '../../localization';
import { setup } from '../../machine/setup';
import type { ErrorInvokeEvent, StateMachine } from '../../machine/types';
import { useMachine } from '../../machine/use-machine';
import type { MosaicLocationOptions } from '../../routing/use-mosaic-location';
import { useRouteGuard } from '../../routing/use-route-guard';
import { useRouterScope } from '../../routing/use-router';
import { toLocalizableError } from '../../utils/errors';
import type { AuthFinalizeStatus, AuthSessionOverride } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import type { SignUpCreateResult, SignUpReadyModel } from './sign-up.model';
import type { SignUpRoute, SignUpTaskKey } from './sign-up.routes';
import { correctRoute, detailsRouteFor, isSignedOutOnlyRoute, routeFor, signUpRoutes } from './sign-up.routes';
import type { SignUpProtectScreen, SignUpScreen, SignUpVerifyScreen, SignUpViewProps } from './sign-up.types';
import { useSignUpDetailsController } from './sign-up-details/sign-up-details.controller';

type SignUpArrivalIntent = 'visit' | 'ticket';

interface ActivityContext {
  arrivalIntent: SignUpArrivalIntent;
  redeemTicket: () => Promise<void>;
  frozenModel: SignUpReadyModel | null;
  activate: (() => Promise<void>) | undefined;
  frozenScreen: 'loading' | undefined;
  error: ErrorDescription | undefined;
  onFinalized: (() => void) | undefined;
}

type FinalizeStart = {
  type: 'FINALIZE';
  frozenModel: SignUpReadyModel;
  activate: () => Promise<void>;
  onFinalized: () => void;
};

type ActivityEvent = FinalizeStart | { type: 'DISMISS' } | { type: 'SUBMIT' };

const activity = setup<ActivityContext, ActivityEvent>();

const finalizeShowing = (frozenScreen: 'loading' | undefined) => ({
  FINALIZE: {
    target: 'finalizing' as const,
    actions: activity.assign<FinalizeStart>((_, event) => ({
      frozenModel: event.frozenModel,
      activate: event.activate,
      frozenScreen,
      onFinalized: event.onFinalized,
      error: undefined,
    })),
  },
});

const startFinalizing = finalizeShowing(undefined);

const clearError = activity.assign(() => ({ error: undefined }));

const activityMachine = activity.createMachine({
  id: 'signUpActivity',
  initial: context => (context.arrivalIntent === 'ticket' ? 'redeemingTicket' : 'idle'),
  context: {
    arrivalIntent: 'visit',
    redeemTicket: () => Promise.resolve(),
    frozenModel: null,
    activate: undefined,
    frozenScreen: undefined,
    error: undefined,
    onFinalized: undefined,
  },
  states: {
    idle: {
      on: startFinalizing,
    },
    redeemingTicket: {
      invoke: activity.fromPromise(context => context.redeemTicket(), {
        onDone: { target: 'idle' },
        onError: {
          target: 'redeemFailed',
          actions: activity.assign<ErrorInvokeEvent>((_, event) => ({ error: toLocalizableError(event.error) })),
        },
      }),
      // An invitation that completes on redemption finalizes before it settles. Arrival work has no screen to freeze, so loading stays up.
      on: finalizeShowing('loading'),
    },
    redeemFailed: {
      on: {
        ...startFinalizing,
        SUBMIT: { target: 'idle', actions: clearError },
        DISMISS: { target: 'idle', actions: clearError },
      },
    },
    finalizing: {
      invoke: activity.fromPromise(context => context.activate?.() ?? Promise.resolve(), {
        onDone: { target: 'finalized', actions: context => context.onFinalized?.() },
        onError: {
          target: 'failed',
          actions: activity.assign<ErrorInvokeEvent>((_, event) => ({
            frozenModel: null,
            activate: undefined,
            frozenScreen: undefined,
            error: toLocalizableError(event.error),
          })),
        },
      }),
    },
    failed: {
      on: {
        ...startFinalizing,
        DISMISS: { target: 'idle', actions: clearError },
      },
    },
    finalized: {
      on: startFinalizing,
    },
  },
});

type ActivityState =
  typeof activityMachine extends StateMachine<ActivityContext, ActivityEvent, infer State> ? State : never;

const FINALIZE_STATUS = {
  idle: 'idle',
  redeemingTicket: 'idle',
  redeemFailed: 'idle',
  finalizing: 'running',
  failed: 'failed',
  finalized: 'succeeded',
} as const satisfies Record<ActivityState, AuthFinalizeStatus>;

function screenFor(
  route: SignUpRoute | undefined,
  { attempt, instance }: SignUpReadyModel,
  isBlocked: boolean,
): SignUpScreen {
  if (route === undefined || route === 'enterpriseConnections') {
    return 'startOver';
  }
  if (isBlocked && (route === 'start' || route === 'protectCheck' || route === 'continueProtectCheck')) {
    return 'actionBlocked';
  }
  if (route !== 'start') {
    return route;
  }
  return instance.signUpMode === 'public' || attempt.ticket ? 'start' : instance.signUpMode;
}

function arrivalIntentFor(
  { attempt }: SignUpReadyModel,
  route: SignUpRoute,
  override: AuthSessionOverride<SignUpTaskKey>,
): SignUpArrivalIntent {
  if (!attempt.ticket || attempt.hasPendingReturn || override.type !== 'none') {
    return 'visit';
  }
  return route === 'start' || correctRoute(route, override, attempt.step) === 'start' ? 'ticket' : 'visit';
}

function useBlockedOn(route: SignUpRoute) {
  const [blocked, setBlocked] = useState<{ route: SignUpRoute; details?: AuthActionBlockedDetails }>({ route });
  if (blocked.route !== route) {
    setBlocked({ route });
  }
  const block = (details: AuthActionBlockedDetails) => setBlocked(current => ({ ...current, details }));
  return [blocked.route === route ? blocked.details : undefined, block] as const;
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
      verifyPhone: SignUpVerifyScreen;
      protectCheck: SignUpProtectScreen;
    });

export function useSignUpController(
  liveModel: SignUpReadyModel,
  { isTaskLoaded, ...options }: MosaicLocationOptions & { isTaskLoaded: boolean },
): SignUpControllerResult {
  const { route, go } = useRouterScope(signUpRoutes, { ...options, root: 'start' });
  const actions = usePendingAction<'startOver' | 'return'>();
  const errorText = useErrorText();
  const facts = {
    session: liveModel.session,
    isSingleSession: liveModel.instance.isSingleSession,
    isTaskLoaded,
    isSignedOutOnly: isSignedOutOnlyRoute(route),
  };
  const [arrival] = useState(() => {
    const session = liveModel.session.type;
    const override = sessionOverride({ ...facts, sessionOnArrival: session, finalizeStatus: 'idle' });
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
          next(result);
        });
      },
    },
  });
  const [blockedDetails, block] = useBlockedOn(route);
  const hasLeft = useRef(false);
  const expiredProtectReloads = useRef(0);
  const override = sessionOverride({
    ...facts,
    sessionOnArrival: arrival.session,
    finalizeStatus: FINALIZE_STATUS[activitySnapshot.value],
  });
  const isHolding = override.type === 'hold';
  const isLeaving = override.type === 'leave';
  const isHidden = isLeaving || override.type === 'done';
  const isHiddenNow = useRef(isHidden);

  useEffect(() => {
    isHiddenNow.current = isHidden;
  }, [isHidden]);

  useEffect(() => {
    if (isLeaving && !hasLeft.current) {
      hasLeft.current = true;
      arrival.leave();
    }
  }, [isLeaving, arrival]);

  const model = isHolding ? (activitySnapshot.context.frozenModel ?? liveModel) : liveModel;
  const { attempt, navigation, verification } = model;
  // The marker is in the URL from the first paint, before the effect starts the return. `lastKey` is set once it ran.
  const isReturning = actions.pendingKey === 'return' || (attempt.hasPendingReturn && actions.lastKey === undefined);
  const correctedRoute = correctRoute(route, override, attempt.step);
  const heldScreen = isHolding ? activitySnapshot.context.frozenScreen : undefined;
  const screen =
    isReturning || activitySnapshot.value === 'redeemingTicket'
      ? 'loading'
      : (heldScreen ?? screenFor(correctedRoute, model, blockedDetails !== undefined));

  useRouteGuard({ route, go }, correctedRoute);

  // A screen's action keeps running after the flow hides, and may hold the `next` from when it mounted.
  const next = (result: SignUpCreateResult) => {
    if (isHiddenNow.current) {
      return;
    }
    if (result.type === 'blocked') {
      block(result.details);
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
    if (result.type === 'transfer') {
      completeReturn();
      return;
    }
    const nextRoute = routeFor(result, route);
    if (nextRoute) {
      details.clearPassword();
      go(nextRoute);
    }
  };

  const completeReturn = () =>
    void actions.run('return', async () => {
      const step = await attempt.completeReturn();
      if (step) {
        next(step);
      }
    });

  const activityError = activitySnapshot.context.error ? errorText(activitySnapshot.context.error) : undefined;
  const finalizeError = activitySnapshot.value === 'failed' ? activityError : undefined;
  const screenError = activityError ?? actions.error;
  const details = useSignUpDetailsController(model.details, {
    purpose: screen === 'continue' ? 'continue' : 'start',
    isBusy: actions.isPending || isHolding,
    globalErrorMessage: screenError,
    onSubmit: () => {
      actions.reset();
      sendActivity({ type: 'SUBMIT' });
    },
    onNext: next,
    onSignIn: navigation.goToSignIn,
  });
  // The WhatsApp phone screen sits on the start route, so a channel picked there ends when the route leaves it.
  const lastRoute = useRef(correctedRoute);
  useEffect(() => {
    const left = lastRoute.current;
    lastRoute.current = correctedRoute;
    if (left === 'start' && correctedRoute !== 'start') {
      details.leaveChannel();
    }
  });

  /* eslint-disable react-you-might-not-need-an-effect/no-event-handler -- Completes an OAuth return once when sign-up opens with its marker in the URL, on any route, or redeems an invitation once when it opens on start with its ticket; arriving from a redirect or a link is not an event a handler could run from. */
  useEffect(() => {
    if (attempt.hasPendingReturn && actions.lastKey === undefined) {
      completeReturn();
    }
  });
  /* eslint-enable react-you-might-not-need-an-effect/no-event-handler */

  const verify = {
    onNext: next,
    isPending: isHolding,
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
    screen: screen === 'start' && details.alternativePhone ? 'alternativePhone' : screen,
    attempt: attempt.id,
    alternativePhone: details.alternativePhone,
    start: details.start,
    continue: details.continue,
    verifyEmail: { ...verify, verification: verification.email },
    verifyPhone: { ...verify, verification: verification.phone },
    protectCheck: {
      protect: model.protect,
      expiredReloads: expiredProtectReloads,
      onNext: next,
      isPending: isHolding,
      globalErrorMessage: finalizeError,
    },
    restricted: {
      globalErrorMessage: details.error ?? screenError,
      onEmailSupport: navigation.emailSupport,
      onJoinWaitlist: navigation.joinWaitlist,
      onSignIn: navigation.goToSignIn,
    },
    actionBlocked: blockedDetails,
    startOver: {
      isPending: actions.isPending,
      globalErrorMessage: actions.error,
      onStartOver: () =>
        void actions.run('startOver', async () => {
          await attempt.reset();
          details.reset();
          go('start');
        }),
    },
  };
}
