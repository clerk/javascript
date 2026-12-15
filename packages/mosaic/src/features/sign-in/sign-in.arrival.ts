import type { AuthSessionPhase } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import type { SignInRoute } from './sign-in.routes';
import type { SignInStatus } from './sign-in.types';

export interface SignInArrivalFacts {
  session: AuthSessionPhase<never>;
  isSingleSession: boolean;
  route: SignInRoute;
  status: SignInStatus;
}

export interface SignInArrival {
  /**
   * `leave` sends a visitor who is signed in away without showing the flow: on a single-session instance, and on any
   * instance when they land on factor-two or the new-device check with neither pending, as `ui`'s `SignInFactorTwo`
   * sends them on.
   */
  intent: 'visit' | 'leave';
  sessionOnArrival: AuthSessionPhase['type'];
}

export function signInArrival({ session, isSingleSession, route, status }: SignInArrivalFacts): SignInArrival {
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
  const isPastSecondFactor =
    session.type === 'active' &&
    (route === 'factorTwo' || route === 'clientTrust') &&
    status !== 'second_factor' &&
    status !== 'client_trust';
  return {
    intent: override.type === 'leave' || isPastSecondFactor ? 'leave' : 'visit',
    sessionOnArrival: session.type,
  };
}
