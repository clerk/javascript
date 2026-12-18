import { RedirectUrls } from '@clerk/shared/internal/clerk-js/redirectUrls';
import { buildSignInUrls } from '@clerk/shared/internal/clerk-js/signInUrls';
import { buildURL } from '@clerk/shared/internal/clerk-js/url';
import type { DisplayConfigResource, LoadedClerk } from '@clerk/shared/types';

import type { SignInProps } from './sign-in.types';

export type SignInRedirectProps = Pick<
  SignInProps,
  | 'forceRedirectUrl'
  | 'fallbackRedirectUrl'
  | 'signUpForceRedirectUrl'
  | 'signUpFallbackRedirectUrl'
  | 'signUpUrl'
  | 'waitlistUrl'
>;

interface SignUpHandOffUrls {
  continueSignUpUrl: string;
  verifyEmailAddressUrl: string;
  verifyPhoneNumberUrl: string;
  signUpProtectCheckUrl: string;
  enterpriseConnectionsUrl: string;
}

export interface SignInRedirects {
  afterSignIn: string;
  afterSignUp: string;
  signIn: string;
  signUp: string;
  waitlist: string;
  /** The redirect URLs a provider's return has to bring back in its query. */
  returnParams: URLSearchParams;
  signUpHandOff: SignUpHandOffUrls;
}

function hashUrl(base: string, hashPath: string): string {
  return buildURL({ base, hashPath }, { stringify: true });
}

/**
 * Resolves the sign-in's URLs as legacy's `useSignInContext` does, for a sign-in that is not combined with sign-up.
 * The sign-up hand-off URLs carry `ui`'s route for the step in the hash, and the two verify URLs are built on the
 * instance's sign-up URL, as `clerk-js`'s `_handleRedirectCallback` defaults them for the mounted callback route.
 */
export function signInRedirects(
  clerk: Pick<LoadedClerk, '__internal_getOption' | 'buildUrlWithAuth'>,
  {
    forceRedirectUrl,
    fallbackRedirectUrl,
    signUpForceRedirectUrl,
    signUpFallbackRedirectUrl,
    signUpUrl,
    waitlistUrl,
  }: SignInRedirectProps,
  { routing, path }: { routing: 'virtual' | 'path'; path: string },
  query: URLSearchParams,
  displayConfig: Pick<DisplayConfigResource, 'signInUrl' | 'signUpUrl' | 'waitlistUrl'>,
): SignInRedirects {
  const redirectUrls = new RedirectUrls(
    {
      signInForceRedirectUrl: clerk.__internal_getOption('signInForceRedirectUrl'),
      signInFallbackRedirectUrl: clerk.__internal_getOption('signInFallbackRedirectUrl'),
      signUpForceRedirectUrl: clerk.__internal_getOption('signUpForceRedirectUrl'),
      signUpFallbackRedirectUrl: clerk.__internal_getOption('signUpFallbackRedirectUrl'),
      allowedRedirectOrigins: clerk.__internal_getOption('allowedRedirectOrigins'),
    },
    {
      signInForceRedirectUrl: forceRedirectUrl,
      signInFallbackRedirectUrl: fallbackRedirectUrl,
      signUpForceRedirectUrl,
      signUpFallbackRedirectUrl,
    },
    query,
  );
  const urls = buildSignInUrls({
    props: { routing, path, signUpUrl, waitlistUrl },
    options: {
      signInUrl: clerk.__internal_getOption('signInUrl'),
      signUpUrl: clerk.__internal_getOption('signUpUrl'),
      waitlistUrl: clerk.__internal_getOption('waitlistUrl'),
    },
    displayConfig,
    queryParams: query,
    redirectUrls,
  });

  return {
    afterSignIn: clerk.buildUrlWithAuth(redirectUrls.getAfterSignInUrl()),
    afterSignUp: clerk.buildUrlWithAuth(redirectUrls.getAfterSignUpUrl()),
    signIn: urls.signInUrl,
    signUp: clerk.buildUrlWithAuth(urls.signUpUrl),
    waitlist: clerk.buildUrlWithAuth(urls.waitlistUrl),
    returnParams: redirectUrls.toSearchParams(),
    signUpHandOff: {
      continueSignUpUrl: hashUrl(urls.signUpUrl, '/continue'),
      verifyEmailAddressUrl: hashUrl(displayConfig.signUpUrl, '/verify-email-address'),
      verifyPhoneNumberUrl: hashUrl(displayConfig.signUpUrl, '/verify-phone-number'),
      signUpProtectCheckUrl: hashUrl(urls.signUpUrl, '/protect-check'),
      enterpriseConnectionsUrl: hashUrl(urls.signUpUrl, '/enterprise-connections'),
    },
  };
}
