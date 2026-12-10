import type { PreferredSignInStrategy, SignInFactor } from '../../types';
import { otpPrefFactorComparator, passwordPrefFactorComparator } from './factorSorting';

const factorForIdentifier = (i: string | null) => (f: SignInFactor) => {
  return 'safeIdentifier' in f && f.safeIdentifier === i;
};

function findPasskeyStrategy(factors: SignInFactor[], webAuthnSupported: boolean): SignInFactor | null {
  if (webAuthnSupported) {
    // @ts-ignore
    const passkeyFactor = factors.find(({ strategy }) => strategy === 'passkey');

    if (passkeyFactor) {
      return passkeyFactor;
    }
  }
  return null;
}

function determineStrategyWhenPasswordIsPreferred(
  factors: SignInFactor[],
  identifier: string | null,
  webAuthnSupported: boolean,
): SignInFactor | null {
  const passkeyFactor = findPasskeyStrategy(factors, webAuthnSupported);
  if (passkeyFactor) {
    return passkeyFactor;
  }
  const selected = factors.sort(passwordPrefFactorComparator)[0];
  if (selected.strategy === 'password') {
    return selected;
  }
  return factors.find(factorForIdentifier(identifier)) || selected || null;
}

function determineStrategyWhenOTPIsPreferred(
  factors: SignInFactor[],
  identifier: string | null,
  webAuthnSupported: boolean,
): SignInFactor | null {
  const passkeyFactor = findPasskeyStrategy(factors, webAuthnSupported);
  if (passkeyFactor) {
    return passkeyFactor;
  }
  const sortedBasedOnPrefFactor = factors.sort(otpPrefFactorComparator);
  const forIdentifier = sortedBasedOnPrefFactor.find(factorForIdentifier(identifier));
  if (forIdentifier) {
    return forIdentifier;
  }
  const firstBasedOnPref = sortedBasedOnPrefFactor[0];
  if (firstBasedOnPref.strategy === 'email_link') {
    return firstBasedOnPref;
  }
  return factors.find(factorForIdentifier(identifier)) || firstBasedOnPref || null;
}

// The algorithm can be found at
// https://www.notion.so/clerkdev/Implement-sign-in-alt-methods-e6e60ffb644645b3a0553b50556468ce
/**
 * The first factor a sign-in opens on. Sorts `firstFactors` in place, so a caller that passes a resource's own array
 * reorders it.
 */
export function determineStartingSignInFactor(
  firstFactors: SignInFactor[] | null,
  identifier: string | null,
  preferredSignInStrategy: PreferredSignInStrategy,
  webAuthnSupported: boolean,
): SignInFactor | null | undefined {
  if (!firstFactors || firstFactors.length === 0) {
    return null;
  }

  return preferredSignInStrategy === 'password'
    ? determineStrategyWhenPasswordIsPreferred(firstFactors, identifier, webAuthnSupported)
    : determineStrategyWhenOTPIsPreferred(firstFactors, identifier, webAuthnSupported);
}
