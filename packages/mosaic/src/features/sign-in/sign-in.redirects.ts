import { RedirectUrls } from '@clerk/shared/internal/clerk-js/redirectUrls';
import { buildSignInUrls } from '@clerk/shared/internal/clerk-js/signInUrls';
import type { DisplayConfigResource, LoadedClerk, SignInProps as ClerkSignInProps } from '@clerk/shared/types';

export type SignInRedirectProps = Pick<
  ClerkSignInProps,
  'forceRedirectUrl' | 'fallbackRedirectUrl' | 'signUpUrl' | 'waitlistUrl'
>;

export interface SignInRedirects {
  afterSignIn: string;
  signIn: string;
  signUp: string;
  waitlist: string;
}

/** Resolves the sign-in's URLs as legacy's `useSignInContext` does, for a sign-in that is not combined with sign-up. */
export function signInRedirects(
  clerk: Pick<LoadedClerk, '__internal_getOption' | 'buildUrlWithAuth'>,
  { forceRedirectUrl, fallbackRedirectUrl, signUpUrl, waitlistUrl }: SignInRedirectProps,
  { routing, path }: { routing: 'virtual' | 'path'; path?: string },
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
    { signInForceRedirectUrl: forceRedirectUrl, signInFallbackRedirectUrl: fallbackRedirectUrl },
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
    signIn: urls.signInUrl,
    signUp: clerk.buildUrlWithAuth(urls.signUpUrl),
    waitlist: clerk.buildUrlWithAuth(urls.waitlistUrl),
  };
}
