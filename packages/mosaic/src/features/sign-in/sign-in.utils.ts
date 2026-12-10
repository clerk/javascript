import type { PreferredSignInStrategy } from '@clerk/shared/types';

import type { SignInMethod } from './sign-in.types';

/**
 * The method factor-one opens on: the password, when the instance prefers it and the sign-in lists a password and no
 * passkey, as legacy's `determineStartingSignInFactor` does. Anything else has no screen yet.
 */
export function pickStartingMethod(
  methods: readonly SignInMethod[],
  preferred: PreferredSignInStrategy,
): SignInMethod | null {
  const listed = (strategy: SignInMethod['strategy']) => methods.some(method => method.strategy === strategy);
  return preferred === 'password' && listed('password') && !listed('passkey') ? { strategy: 'password' } : null;
}
