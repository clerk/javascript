import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';

import type { AuthSessionOverride, AuthSessionPhase } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import type { SignUpRoute, SignUpRouteFacts, SignUpTaskKey } from './sign-up.routes';
import { correctRoute, isSignedOutOnlyRoute } from './sign-up.routes';

interface SignUpTicketFacts {
  route: SignUpRoute;
  step: SignUpNextStep;
  hasTicket: boolean;
  routeFacts: SignUpRouteFacts;
}

/** Everything the arrival rule reads, as it is when sign-up mounts. */
export interface SignUpArrivalFacts extends SignUpTicketFacts {
  session: AuthSessionPhase<SignUpTaskKey>;
  isSingleSession: boolean;
  isTaskLoaded: boolean;
  /** Another component handled a redirect return on this sign-up, and it failed. */
  hasReturnError: boolean;
}

export type SignUpArrivalIntent =
  | { intent: 'visit' }
  | { intent: 'leave' }
  | { intent: 'ticket' }
  | { intent: 'return' }
  | { intent: 'emailLink' }
  | { intent: 'enterpriseConnections' }
  | { intent: 'finish' };

/** Why this mount of sign-up exists. Decided once, from what the first render reads. */
export type SignUpArrival = SignUpArrivalIntent & {
  sessionOnArrival: AuthSessionPhase['type'];
  /** The page was opened to see the result of something started elsewhere, an email link. */
  arrivedForResult: boolean;
};

export function redeemsTicket(
  { route, step, hasTicket, routeFacts }: SignUpTicketFacts,
  override: AuthSessionOverride<SignUpTaskKey>,
): boolean {
  if (!hasTicket || override.type !== 'none') {
    return false;
  }
  return route === 'start' || correctRoute(route, override, step, routeFacts) === 'start';
}

function arrivalIntent(facts: SignUpArrivalFacts, override: AuthSessionOverride<SignUpTaskKey>): SignUpArrivalIntent {
  const { route, step } = facts;
  if (route === 'verify') {
    return { intent: 'emailLink' };
  }
  if (override.type === 'leave') {
    return { intent: 'leave' };
  }
  if (route === 'ssoCallback' || (route === 'start' && facts.hasReturnError)) {
    return { intent: 'return' };
  }
  if (override.type === 'none' && (step.type === 'complete' || step.type === 'transfer')) {
    return { intent: 'finish' };
  }
  if (override.type === 'none' && correctRoute(route, override, step, facts.routeFacts) === 'enterpriseConnections') {
    return { intent: 'enterpriseConnections' };
  }
  return redeemsTicket(facts, override) ? { intent: 'ticket' } : { intent: 'visit' };
}

export function signUpArrival(facts: SignUpArrivalFacts): SignUpArrival {
  const sessionOnArrival = facts.session.type;
  const arrivedForResult = facts.route === 'verify';
  const override = sessionOverride({
    session: facts.session,
    sessionOnArrival,
    arrivedForResult,
    isShowingResult: false,
    finalizeStatus: 'idle',
    isSingleSession: facts.isSingleSession,
    isTaskLoaded: facts.isTaskLoaded,
    isSignedOutOnly: isSignedOutOnlyRoute(facts.route),
  });
  return { ...arrivalIntent(facts, override), sessionOnArrival, arrivedForResult };
}
