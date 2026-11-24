import { useEffect, useRef, useState } from 'react';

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
import type { AuthFinalizeStatus } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import type { SignUpCreateResult, SignUpReadyModel } from './sign-up.model';
import type { SignUpRoute } from './sign-up.routes';
import { correctRoute, detailsRouteFor, isSignedOutOnlyRoute, routeFor, signUpRoutes } from './sign-up.routes';
import type { SignUpProtectScreen, SignUpScreen, SignUpVerifyScreen, SignUpViewProps } from './sign-up.types';
import { useSignUpDetailsController } from './sign-up-details/sign-up-details.controller';

interface ActivityContext {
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
  frozenScreen?: 'loading';
  onFinalized: () => void;
};

type ActivityEvent = FinalizeStart | { type: 'DISMISS' };

const activity = setup<ActivityContext, ActivityEvent>();

const startFinalizing = {
  FINALIZE: {
    target: 'finalizing' as const,
    actions: activity.assign<FinalizeStart>((_, event) => ({
      frozenModel: event.frozenModel,
      activate: event.activate,
      frozenScreen: event.frozenScreen,
      onFinalized: event.onFinalized,
      error: undefined,
    })),
  },
};

const activityMachine = activity.createMachine({
  id: 'signUpActivity',
  initial: 'idle',
  context: {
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
        DISMISS: { target: 'idle', actions: activity.assign(() => ({ error: undefined })) },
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
  const actions = usePendingAction<'startOver' | 'ticket'>();
  const redeemedTicket = useRef<string | undefined>(undefined);
  const errorText = useErrorText();
  const [activitySnapshot, sendActivity] = useMachine(activityMachine);
  const [arrival] = useState(() => ({ session: liveModel.session.type, leave: liveModel.navigation.goToAfterSignUp }));
  const [blockedDetails, block] = useBlockedOn(route);
  const hasLeft = useRef(false);
  const expiredProtectReloads = useRef(0);
  const override = sessionOverride({
    session: liveModel.session,
    sessionOnArrival: arrival.session,
    finalizeStatus: FINALIZE_STATUS[activitySnapshot.value],
    isSingleSession: liveModel.instance.isSingleSession,
    isTaskLoaded,
    isSignedOutOnly: isSignedOutOnlyRoute(route),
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
  const correctedRoute = correctRoute(route, override, attempt.step);
  const heldScreen = isHolding ? activitySnapshot.context.frozenScreen : undefined;
  const screen =
    actions.pendingKey === 'ticket'
      ? 'loading'
      : (heldScreen ?? screenFor(correctedRoute, model, blockedDetails !== undefined));

  useRouteGuard({ route, go }, correctedRoute);

  // A screen's action keeps running after the flow hides, and may hold the `next` from when it mounted.
  const next = (result: SignUpCreateResult, frozenScreen?: 'loading') => {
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
        frozenScreen,
        onFinalized: details.clear,
      });
      return;
    }
    const nextRoute = routeFor(result, route);
    if (nextRoute) {
      details.clearPassword();
      go(nextRoute);
    }
  };

  const finalizeError = activitySnapshot.context.error ? errorText(activitySnapshot.context.error) : undefined;
  const screenError = finalizeError ?? actions.error;
  const details = useSignUpDetailsController(model.details, {
    purpose: screen === 'continue' ? 'continue' : 'start',
    isBusy: actions.isPending || isHolding,
    globalErrorMessage: screenError,
    onSubmit: actions.reset,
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

  /* eslint-disable react-you-might-not-need-an-effect/no-event-handler -- Redeems the invitation once when sign-up opens on start with a ticket in the URL; arriving from the invitation link is not an event a handler could run from. */
  useEffect(() => {
    if (
      !attempt.ticket ||
      model.details.inTicketSignUp ||
      route !== 'start' ||
      redeemedTicket.current === attempt.ticket
    ) {
      return;
    }
    redeemedTicket.current = attempt.ticket;
    void actions.run('ticket', async () => {
      const { result, emailAddress } = await attempt.redeemTicket();
      details.adoptInvitation(emailAddress);
      next(result, 'loading');
    });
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
