import type { VerificationResource } from '@clerk/shared/types';

import type { MosaicMessages } from '../../localization';
import { fill } from '../../localization';
import { formatPhoneIdentifier } from '../auth-flow/auth-flow.utils';
import type { SignInRoute } from './sign-in.routes';
import type { SignInCodeMethod, SignInMethod, SignInOverlay, SignInScreen } from './sign-in.types';

export type FirstFactorVerificationState = Pick<VerificationResource, 'status' | 'strategy'>;

/**
 * The starting method's id when a code is already out on arrival, matching `ui`'s `lastPreparedFactorKeyRef`
 * initialization so a reload on a code card does not send a second code. FAPI's verification names a strategy but not
 * the address, so when another method shares the starting method's strategy the code may have gone there, and the card
 * sends a new one.
 */
export function initialPreparedMethodId(
  startingMethod: SignInMethod | null,
  methods: readonly SignInMethod[],
  verification: FirstFactorVerificationState,
): string | null {
  if (!startingMethod || startingMethod.strategy === 'password') {
    return null;
  }
  const sharesStrategy = methods.some(
    method => method.id !== startingMethod.id && method.strategy === startingMethod.strategy,
  );
  return !sharesStrategy && verification.status === 'unverified' && verification.strategy === startingMethod.strategy
    ? startingMethod.id
    : null;
}

/**
 * Whether opening `method` needs a code sent. Skips when this sign-in already prepared the same method (by id, so a
 * second email address still sends) and its verification is still pending or verified, as `ui`'s code form checks.
 */
export function needsFirstFactorCode(
  method: SignInCodeMethod,
  verification: FirstFactorVerificationState,
  preparedMethodId: string | null,
): boolean {
  const active = verification.status === 'unverified' || verification.status === 'verified';
  return !(preparedMethodId === method.id && active && verification.strategy === method.strategy);
}

/** The methods the list offers: every drawn method but the card's. */
export function otherMethods(methods: readonly SignInMethod[], method: SignInMethod | null): readonly SignInMethod[] {
  return methods.filter(candidate => candidate.id !== method?.id);
}

/**
 * The screen sign-in shows. On `factorOne` that is the top overlay, else the card's method, else no-methods or the
 * password card.
 */
export function signInScreen(
  route: SignInRoute,
  method: SignInMethod | null,
  overlay: readonly SignInOverlay[],
  noMethods: boolean,
): SignInScreen {
  if (route === 'start') {
    return 'start';
  }
  const top = overlay[overlay.length - 1];
  if (top) {
    return top;
  }
  if (!method) {
    return noMethods ? 'noMethods' : 'password';
  }
  return method.strategy === 'password' ? 'password' : 'code';
}

/** The methods list's label for `method`. */
export function methodLabel(method: SignInMethod, m: MosaicMessages['signIn']): string {
  switch (method.strategy) {
    case 'password':
      return m.alternativeMethods.password;
    case 'email_code':
      return fill(m.alternativeMethods.emailCode, { identifier: method.identifier });
    case 'phone_code':
      return fill(m.alternativeMethods.phoneCode, { identifier: formatPhoneIdentifier(method.identifier) });
  }
}
