import type { AuthSessionPhase } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';

export interface SignInArrivalFacts {
  session: AuthSessionPhase<never>;
  isSingleSession: boolean;
}

export interface SignInArrival {
  /** `leave` sends a visitor who is signed in, on a single-session instance, away without showing the flow. */
  intent: 'visit' | 'leave';
  sessionOnArrival: AuthSessionPhase['type'];
}

export function signInArrival({ session, isSingleSession }: SignInArrivalFacts): SignInArrival {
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
  return { intent: override.type === 'leave' ? 'leave' : 'visit', sessionOnArrival: session.type };
}
