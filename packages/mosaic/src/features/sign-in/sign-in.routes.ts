import type { RouteName } from '../../routing/routes';
import type { AuthSessionOverride } from '../auth-flow/auth-flow.types';
import type { SignInNext, SignInResult, SignInStatus } from './sign-in.types';

export const signInRoutes = {
  start: '',
  factorOne: 'factor-one',
} as const;

export type SignInRoute = RouteName<typeof signInRoutes>;

const STATUS_NEXT = {
  complete: 'finish',
  first_factor: 'factorOne',
  identifier: 'stay',
  second_factor: 'stay',
  client_trust: 'stay',
  new_password: 'stay',
  protect: 'stay',
  transfer: 'stay',
  unknown: 'stay',
} as const satisfies Record<SignInStatus, 'finish' | SignInRoute | 'stay'>;

/** What the flow does with a result a screen on `from` returned. A status with no screen yet stays. */
export function nextFor(result: SignInResult, from: SignInRoute): SignInNext {
  if (result.status === 'complete') {
    return { type: 'finish', sessionId: result.sessionId };
  }
  const next = STATUS_NEXT[result.status];
  return next === 'factorOne' && from !== 'factorOne' && (result.startingMethod || result.noMethods)
    ? { type: 'route', route: next }
    : { type: 'stay' };
}

/**
 * The route the flow shows. Factor-one needs a sign-in past its identifier with a method the screen draws or with no
 * first factors at all, and stays for any later status so a submit it has no screen for leaves it as it was. A complete
 * sign-in lists no factors, and keeps factor-one while its session activates or after activating fails.
 */
export function correctRoute(
  route: SignInRoute,
  override: AuthSessionOverride<never>,
  result: SignInResult,
): SignInRoute {
  if (override.type !== 'none' || route === 'start') {
    return route;
  }
  if (result.status === 'complete') {
    return 'factorOne';
  }
  return result.status !== 'identifier' && (result.startingMethod || result.noMethods) ? 'factorOne' : 'start';
}
