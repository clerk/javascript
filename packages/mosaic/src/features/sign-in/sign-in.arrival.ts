import type { AuthSessionPhase } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import type { SignInRoute } from './sign-in.routes';
import type { SignInStatus } from './sign-in.types';

export interface SignInArrivalFacts {
  session: AuthSessionPhase<never>;
  isSingleSession: boolean;
  forwardsSignedInVisitor: boolean;
  route: SignInRoute;
  status: SignInStatus;
}

export interface SignInArrival {
  /**
   * `leave` sends a visitor who is signed in away without showing the flow: on a single-session instance, when the
   * page's URL forwards them to the OAuth consent screen, and on any instance when they land on factor-two, the
   * new-device check or the new password form with a sign-in that has not passed its first factor, as `ui`'s
   * `SignInFactorTwo` sends them on.
   */
  intent: 'visit' | 'leave';
  sessionOnArrival: AuthSessionPhase['type'];
}

export function signInArrival({
  session,
  isSingleSession,
  forwardsSignedInVisitor,
  route,
  status,
}: SignInArrivalFacts): SignInArrival {
  const override = sessionOverride({
    session,
    sessionOnArrival: session.type,
    arrivedForResult: false,
    isShowingResult: false,
    finalizeStatus: 'idle',
    isSingleSession,
    isTaskLoaded: true,
    isSignedOutOnly: true,
  });
  // Sign-up's arrival takes `leave` from `sessionOverride` alone. This rule sits beside it because the override reads
  // the session and not the sign-in's status. A finished sign-in is no reason to leave, since its session's activation
  // navigates.
  const isBeforeLaterRoute =
    session.type === 'active' &&
    (route === 'factorTwo' || route === 'clientTrust' || route === 'resetPassword') &&
    (status === 'identifier' || status === 'first_factor');
  const isForwarded = session.type === 'active' && forwardsSignedInVisitor;
  return {
    intent: override.type === 'leave' || isBeforeLaterRoute || isForwarded ? 'leave' : 'visit',
    sessionOnArrival: session.type,
  };
}
