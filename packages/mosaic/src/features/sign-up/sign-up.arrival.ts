import { SIGN_UP_INITIAL_VALUE_KEYS } from '@clerk/shared/internal/clerk-js/constants';
import { getInitialValuesFromQueryParams } from '@clerk/shared/internal/clerk-js/initialValues';
import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import type { SignUpInitialValues } from '@clerk/shared/types';

import type { AuthSessionOverride, AuthSessionPhase } from '../auth-flow/auth-flow.types';
import { sessionOverride } from '../auth-flow/auth-flow.utils';
import type { SignUpCreateResult, SignUpEmailLinkResult, SignUpEmailLinkStatusResult } from './sign-up.model';
import type { SignUpRoute, SignUpRouteFacts, SignUpScreenRoute, SignUpTaskKey } from './sign-up.routes';
import { correctRoute, isSignedOutOnlyRoute, landingRoute, routeFor } from './sign-up.routes';

/** What the query sign-up mounted with asks of it. The redirect URLs are not here: a link's fragment can bring them after the mount. */
export interface SignUpArrivalQuery {
  ticket: string | undefined;
  emailLink: { status: string | undefined; createdSessionId: string | undefined };
  initialValues: SignUpInitialValues;
}

export function signUpArrivalQuery(query: URLSearchParams): SignUpArrivalQuery {
  const param = (name: string) => query.get(name) || undefined;
  return {
    ticket: param('__clerk_ticket') ?? param('__clerk_invitation_token'),
    emailLink: { status: param('__clerk_status'), createdSessionId: param('__clerk_created_session') },
    initialValues: getInitialValuesFromQueryParams(query.toString(), SIGN_UP_INITIAL_VALUE_KEYS),
  };
}

interface SignUpTicketFacts {
  route: SignUpRoute;
  step: SignUpNextStep;
  hasTicket: boolean;
  routeFacts: SignUpRouteFacts;
}

/** Everything the arrival rule reads, as it is when sign-up arrives. */
export interface SignUpArrivalFacts extends SignUpTicketFacts {
  session: AuthSessionPhase<SignUpTaskKey>;
  isSingleSession: boolean;
  isTaskLoaded: boolean;
  /** Another component handled a redirect return on this sign-up, and it failed. */
  hasReturnError: boolean;
  /** What the email link that opened the page led to. Read only on the route the link opens. */
  emailLinkResult: () => SignUpEmailLinkResult;
}

/** A result that needs no screen, so the arrival activates it behind the loading screen. */
export type SignUpArrivalActivation = Extract<SignUpCreateResult, { type: 'complete' | 'session' }>;

export type SignUpArrivalIntent =
  /** `landsOn` is the screen for the step an email link left the sign-up on. */
  | { intent: 'visit'; landsOn?: SignUpScreenRoute }
  | { intent: 'leave' }
  | { intent: 'ticket' }
  | { intent: 'return' }
  /** Another component handled the return, and this visit finds the error it left on the sign-up. */
  | { intent: 'returnError' }
  | { intent: 'enterpriseConnections' }
  | { intent: 'enterpriseSso'; landsOn: 'enterpriseConnections' }
  | { intent: 'activate'; activation: SignUpArrivalActivation }
  | { intent: 'linkStatus'; status: SignUpEmailLinkStatusResult['status'] };

/** Why sign-up is on `route`. Decided when it mounts, and again when it enters a return route after that. */
export type SignUpArrival = SignUpArrivalIntent & {
  route: SignUpRoute;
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

function emailLinkIntent(result: SignUpEmailLinkResult): SignUpArrivalIntent {
  switch (result.type) {
    case 'email_link_status':
      return { intent: 'linkStatus', status: result.status };
    case 'session':
    case 'complete':
      return { intent: 'activate', activation: result };
    case 'enterprise_sso':
      return { intent: 'enterpriseSso', landsOn: 'enterpriseConnections' };
    case 'start':
    case 'fields':
    case 'verify_email':
    case 'verify_phone':
    case 'protect':
    case 'transfer':
    case 'unknown': {
      const landsOn = routeFor(result, 'verify');
      return landsOn ? { intent: 'visit', landsOn: landingRoute(landsOn) } : { intent: 'visit' };
    }
  }
}

function arrivalIntent(facts: SignUpArrivalFacts, override: AuthSessionOverride<SignUpTaskKey>): SignUpArrivalIntent {
  const { route, step } = facts;
  if (route === 'verify') {
    return emailLinkIntent(facts.emailLinkResult());
  }
  if (override.type === 'leave') {
    return { intent: 'leave' };
  }
  if (route === 'ssoCallback') {
    return { intent: 'return' };
  }
  if (route === 'start' && facts.hasReturnError) {
    // A sign-up that transfers carries `external_account_exists`, and its return is still to complete.
    return step.type === 'transfer' ? { intent: 'return' } : { intent: 'returnError' };
  }
  if (override.type === 'none' && step.type === 'complete') {
    return { intent: 'activate', activation: step };
  }
  if (override.type === 'none' && step.type === 'transfer') {
    return { intent: 'return' };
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
  return { ...arrivalIntent(facts, override), route: facts.route, sessionOnArrival, arrivedForResult };
}
