import type { AuthSessionPhase } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import type { SignInRoute, SignInTaskKey } from './sign-in.routes';
import type { SignInStatus } from './sign-in.types';

export interface SignInArrivalFacts {
  session: AuthSessionPhase<SignInTaskKey>;
  isSingleSession: boolean;
  forwardsSignedInVisitor: boolean;
  route: SignInRoute;
  status: SignInStatus;
  /** A provider's answer refused the sign-in, leaving nothing to settle but its error. */
  isReturnRefused: boolean;
  /** `setActive` is running. It starts before `session` says the session is activating. */
  isSetActiveRunning: boolean;
}

export interface SignInArrival {
  /**
   * `leave` sends a visitor who is signed in away without showing the flow: on a single-session instance, when the
   * page's URL forwards them to the OAuth consent screen, and on any instance when they land on factor-two, the
   * new-device check or the new password form with a sign-in that has not passed its first factor, as `ui`'s
   * `SignInFactorTwo` sends them on. `return` settles a provider's return: on `sso-callback`, and on start when the
   * provider refused the sign-in, where `ui`'s start reports it. Start cannot tell a return whose link virtual routing
   * lands after the mount from an answer an earlier visit left, so it settles only a refusal, and a session or a
   * transfer waits for `sso-callback`. A `setActive` that is running, or a session that is activating, keeps a return
   * from being settled again, as `ui`'s `SSOCallback` waits on `setActive`.
   */
  intent: 'visit' | 'leave' | 'return';
  route: SignInRoute;
  sessionOnArrival: AuthSessionPhase['type'];
}

export function signInArrival({
  session,
  isSingleSession,
  forwardsSignedInVisitor,
  route,
  status,
  isReturnRefused,
  isSetActiveRunning,
}: SignInArrivalFacts): SignInArrival {
  const override = sessionOverride({
    session,
    sessionOnArrival: session.type,
    arrivedForResult: false,
    isShowingResult: false,
    finalizeStatus: 'idle',
    isSingleSession,
    task: 'ready',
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
  if (override.type === 'leave' || isBeforeLaterRoute || isForwarded) {
    return { intent: 'leave', route, sessionOnArrival: session.type };
  }
  const isReturn =
    override.type === 'none' &&
    !isSetActiveRunning &&
    (route === 'ssoCallback' || (route === 'start' && isReturnRefused));
  return { intent: isReturn ? 'return' : 'visit', route, sessionOnArrival: session.type };
}
