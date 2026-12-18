import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import type { SessionTask } from '@clerk/shared/types';

import type { RouteName } from '../../routing/routes';
import type { AuthSessionOverride } from '../auth-flow/auth-flow.types';

export const signUpRoutes = {
  start: '',
  continue: 'continue',
  verifyEmail: 'verify-email-address',
  verifyPhone: 'verify-phone-number',
  continueVerifyEmail: 'continue/verify-email-address',
  continueVerifyPhone: 'continue/verify-phone-number',
  enterpriseConnections: 'enterprise-connections',
  wallets: 'choose-wallet',
  protectCheck: 'protect-check',
  continueProtectCheck: 'continue/protect-check',
  taskChooseOrganization: 'tasks/choose-organization',
  taskSetupMfa: 'tasks/setup-mfa',
  ssoCallback: 'sso-callback',
  verify: 'verify',
} as const;

export type SignUpRoute = RouteName<typeof signUpRoutes>;

const TASK_ROUTES = {
  'choose-organization': 'taskChooseOrganization',
  'setup-mfa': 'taskSetupMfa',
} as const satisfies Partial<Record<SessionTask['key'], SignUpRoute>>;

/** The session tasks the card shows on its own route. Any other task leaves for its URL. */
export type SignUpTaskKey = keyof typeof TASK_ROUTES;

export function isSignUpTaskKey(key: string): key is SignUpTaskKey {
  return Object.hasOwn(TASK_ROUTES, key);
}

export type SignUpReturnRoute = 'ssoCallback' | 'verify';

export type SignUpScreenRoute = Exclude<SignUpRoute, SignUpReturnRoute>;

const RETURN_LANDINGS = {
  ssoCallback: 'start',
  verify: 'verifyEmail',
} as const satisfies Record<SignUpReturnRoute, SignUpScreenRoute>;

export function isReturnRoute(route: SignUpRoute): route is SignUpReturnRoute {
  return Object.hasOwn(RETURN_LANDINGS, route);
}

export function landingRoute(route: SignUpRoute): SignUpScreenRoute {
  return isReturnRoute(route) ? RETURN_LANDINGS[route] : route;
}

export function detailsRouteFor(route: SignUpRoute): 'start' | 'continue' {
  return route === 'continue' ||
    route === 'continueVerifyEmail' ||
    route === 'continueVerifyPhone' ||
    route === 'continueProtectCheck'
    ? 'continue'
    : 'start';
}

export function isSignedOutOnlyRoute(route: SignUpRoute): boolean {
  return (
    route === 'start' ||
    route === 'wallets' ||
    route === 'enterpriseConnections' ||
    route === 'protectCheck' ||
    route === 'continueProtectCheck'
  );
}

export function routeFor(step: SignUpNextStep, from: SignUpRoute): SignUpRoute | undefined {
  const underContinue = detailsRouteFor(from) === 'continue';
  switch (step.type) {
    case 'start':
      return 'start';
    case 'fields':
      return 'continue';
    case 'verify_email':
      return underContinue ? 'continueVerifyEmail' : 'verifyEmail';
    case 'verify_phone':
      return underContinue ? 'continueVerifyPhone' : 'verifyPhone';
    case 'enterprise_sso':
      return 'enterpriseConnections';
    case 'protect':
      return underContinue ? 'continueProtectCheck' : 'protectCheck';
    case 'transfer':
    case 'complete':
    case 'unknown':
      return undefined;
  }
}

export interface SignUpRouteFacts {
  hasEmailLink: boolean;
  canChooseWallet: boolean;
}

export function allowedRoute(route: SignUpRoute, step: SignUpNextStep): boolean {
  if (route === 'start' || route === 'wallets' || step.type === 'complete' || step.type === 'transfer') {
    return true;
  }
  if (
    route === 'continue' &&
    (step.type === 'verify_email' || step.type === 'verify_phone' || step.type === 'enterprise_sso')
  ) {
    return true;
  }
  return route === routeFor(step, route);
}

// A hold `allowedRoute` does not express. While the sign-up waits on an email link the email route stays for every
// step, so only the wait's outcome moves the tab and the next screen never mounts in the tab that waits.
function waitsOnEmailLink(route: SignUpRoute, { hasEmailLink }: SignUpRouteFacts): boolean {
  return hasEmailLink && (route === 'verifyEmail' || route === 'continueVerifyEmail');
}

function stepRoute(route: SignUpRoute, step: SignUpNextStep, facts: SignUpRouteFacts): SignUpRoute | undefined {
  if (step.type === 'unknown') {
    return undefined;
  }
  return allowedRoute(route, step) || waitsOnEmailLink(route, facts) ? route : routeFor(step, route);
}

export function correctRoute(
  route: SignUpRoute,
  override: AuthSessionOverride<SignUpTaskKey>,
  step: SignUpNextStep,
  facts: SignUpRouteFacts,
): SignUpRoute | undefined {
  switch (override.type) {
    case 'none':
      return stepRoute(route === 'wallets' && !facts.canChooseWallet ? 'start' : landingRoute(route), step, facts);
    case 'task':
      return TASK_ROUTES[override.key];
    case 'hold':
    case 'leave':
    case 'done':
      return route;
  }
}
