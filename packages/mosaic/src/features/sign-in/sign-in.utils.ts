import type { PreferredSignInStrategy, SignInStrategy } from '@clerk/shared/types';

import type { SignInMethod } from './sign-in.types';

const CODES: readonly SignInStrategy[] = ['email_link', 'email_code', 'phone_code'];

/**
 * The method factor-one opens on: the password, when legacy's `determineStartingSignInFactor` picks it. That is a
 * sign-in that lists a password and no passkey, on an instance that prefers the password or for a sign-in with no
 * code to send. Anything else has no screen yet.
 */
export function pickStartingMethod(
  strategies: readonly SignInStrategy[],
  preferred: PreferredSignInStrategy,
): SignInMethod | null {
  const listed = (strategy: SignInStrategy) => strategies.includes(strategy);
  if (!listed('password') || listed('passkey')) {
    return null;
  }
  return preferred === 'password' || !CODES.some(listed) ? { strategy: 'password' } : null;
}
