import { RedirectUrls } from '@clerk/shared/internal/clerk-js/redirectUrls';
import { buildSignUpUrls } from '@clerk/shared/internal/clerk-js/signUpUrls';
import type { DisplayConfigResource, LoadedClerk } from '@clerk/shared/types';

export interface SignUpRedirects {
  signInUrl: string;
  waitlistUrl: string;
}

/** Where sign-up sends the user. The sign-in and waitlist links are built by the same `buildSignUpUrls` as `ui`'s sign-up context. */
export function signUpRedirects(
  clerk: LoadedClerk,
  query: URLSearchParams,
  displayConfig: DisplayConfigResource,
): SignUpRedirects {
  const redirectUrls = new RedirectUrls(
    {
      signInForceRedirectUrl: clerk.__internal_getOption('signInForceRedirectUrl'),
      signInFallbackRedirectUrl: clerk.__internal_getOption('signInFallbackRedirectUrl'),
      signUpForceRedirectUrl: clerk.__internal_getOption('signUpForceRedirectUrl'),
      signUpFallbackRedirectUrl: clerk.__internal_getOption('signUpFallbackRedirectUrl'),
      allowedRedirectOrigins: clerk.__internal_getOption('allowedRedirectOrigins'),
    },
    {},
    query,
  );
  const links = buildSignUpUrls({
    props: {},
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
    signInUrl: clerk.buildUrlWithAuth(links.signInUrl),
    waitlistUrl: clerk.buildUrlWithAuth(links.waitlistUrl),
  };
}
