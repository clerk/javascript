import type { SessionTask } from '@clerk/shared/types';

import type { RouteName } from '../../routing/routes';
import type { AuthSessionOverride } from '../auth-flow/auth-flow.types';
import type { SignInNext, SignInResult, SignInStatus } from './sign-in.types';

export const signInRoutes = {
  start: '',
  factorOne: 'factor-one',
  factorTwo: 'factor-two',
  clientTrust: 'client-trust',
  resetPassword: 'reset-password',
  ssoCallback: 'sso-callback',
  taskChooseOrganization: 'tasks/choose-organization',
  taskResetPassword: 'tasks/reset-password',
  taskSetupMfa: 'tasks/setup-mfa',
} as const;

export type SignInRoute = RouteName<typeof signInRoutes>;

// Sign-up names its one task in a type. Sign-in keys a table, so hosting another task is one row here.
const TASK_ROUTES = {
  'choose-organization': 'taskChooseOrganization',
  'reset-password': 'taskResetPassword',
  'setup-mfa': 'taskSetupMfa',
} as const satisfies Partial<Record<SessionTask['key'], SignInRoute>>;

/** The session tasks the card shows on its own route. Any other task leaves for its URL. */
export type SignInTaskKey = keyof typeof TASK_ROUTES;

export function isSignInTaskKey(key: string): key is SignInTaskKey {
  return Object.hasOwn(TASK_ROUTES, key);
}

export function isSignInTaskRoute(route: SignInRoute): boolean {
  return Object.values<SignInRoute>(TASK_ROUTES).includes(route);
}

const STATUS_NEXT = {
  complete: 'finish',
  first_factor: 'factorOne',
  identifier: 'stay',
  second_factor: 'factorTwo',
  client_trust: 'clientTrust',
  new_password: 'resetPassword',
  protect: 'stay',
  transfer: 'stay',
  unknown: 'stay',
} as const satisfies Record<SignInStatus, 'finish' | SignInRoute | 'stay'>;

function hasScreen(route: SignInRoute, result: SignInResult): boolean {
  switch (route) {
    case 'start':
    case 'resetPassword':
      return true;
    case 'factorOne':
      return Boolean(result.startingMethod) || result.opensOnProviders || result.noMethods;
    case 'factorTwo':
    case 'clientTrust':
      return Boolean(result.factorTwo.startingMethod);
    case 'ssoCallback':
    case 'taskChooseOrganization':
    case 'taskResetPassword':
    case 'taskSetupMfa':
      return false;
  }
}

function screenRouteFor(result: SignInResult): SignInRoute {
  const next = STATUS_NEXT[result.status];
  return next !== 'finish' && next !== 'stay' && hasScreen(next, result) ? next : 'start';
}

const NO_OVERRIDE: AuthSessionOverride<SignInTaskKey> = { type: 'none' };

/**
 * What the flow does with a result a screen on `from` returned. A status with no screen yet stays. A move replaces
 * `from` when the result no longer allows it, as browser Back to it would only be corrected away.
 */
export function nextFor(result: SignInResult, from: SignInRoute): SignInNext {
  if (result.status === 'complete') {
    return {
      type: 'finish',
      sessionId: result.sessionId,
      afterReset: from === 'resetPassword' || result.isResettingPassword,
    };
  }
  const next = STATUS_NEXT[result.status];
  return next !== 'stay' && next !== from && hasScreen(next, result)
    ? { type: 'route', route: next, replace: correctRoute(from, NO_OVERRIDE, result) !== from }
    : { type: 'stay' };
}

/**
 * The route the flow shows. A pending task the card hosts shows on its route, whatever was opened, and a task route
 * with no task pending shows start. Factor-one needs a sign-in past its identifier with a method the screen draws, the
 * social providers to list, or no first factor to offer, and stays for any later status, as `ui`'s does, except a new
 * password, whose verified code FAPI will not take again. Factor-two, the new-device check and the new password form
 * each need the sign-in to be waiting on them, and a sign-in waiting on another of them moves there. The new password
 * form also stays for a second factor while a reset code's reset is under way, so the reset's own move is the only one
 * and browser Back from factor-two shows the form again. A complete sign-in lists no factors, and keeps its route
 * while its session activates or after activating fails. A provider's return is held while it is settled, then moves
 * to the route for the sign-in's status, or to start when the status has no screen.
 */
export function correctRoute(
  route: SignInRoute,
  override: AuthSessionOverride<SignInTaskKey>,
  result: SignInResult,
): SignInRoute {
  if (override.type === 'task') {
    return TASK_ROUTES[override.key];
  }
  if (override.type !== 'none' || route === 'start') {
    return route;
  }
  // Signing out leaves the sign-in that finished in the client, so a task route outlives its task. Path routing gets a
  // new URL from the sign-out, but virtual routing keeps the route in memory.
  if (isSignInTaskRoute(route)) {
    return 'start';
  }
  if (route === 'ssoCallback') {
    return screenRouteFor(result);
  }
  if (result.status === 'complete') {
    return route;
  }
  if (route === 'factorOne' && result.status === 'new_password') {
    return 'resetPassword';
  }
  if (route === 'factorOne') {
    return result.status !== 'identifier' && hasScreen('factorOne', result) ? 'factorOne' : 'start';
  }
  // A hold `STATUS_NEXT` does not express, like `factorOne`'s above. Sign-up's `correctRoute` holds its email route the
  // same way while a link is out (`waitsOnEmailLink` in `sign-up.routes.ts`).
  if (route === 'resetPassword' && result.status === 'second_factor' && result.isResettingPassword) {
    return 'resetPassword';
  }
  const next = STATUS_NEXT[result.status];
  return next !== 'stay' && next !== 'factorOne' && hasScreen(next, result) ? next : 'start';
}
