import { RedirectUrls } from '@clerk/shared/internal/clerk-js/redirectUrls';
import { buildSignUpUrls } from '@clerk/shared/internal/clerk-js/signUpUrls';
import type { DisplayConfigResource, LoadedClerk, SignUpProps as ClerkSignUpProps } from '@clerk/shared/types';

export type SignUpRedirectProps = Pick<
  ClerkSignUpProps,
  | 'forceRedirectUrl'
  | 'fallbackRedirectUrl'
  | 'signInForceRedirectUrl'
  | 'signInFallbackRedirectUrl'
  | 'signInUrl'
  | 'waitlistUrl'
>;

const CLERK_PARAM_PREFIX = '__clerk_';

function withoutClerkParams(query: URLSearchParams): URLSearchParams {
  return new URLSearchParams([...query].filter(([key]) => !key.startsWith(CLERK_PARAM_PREFIX)));
}

export interface SignUpRedirects {
  afterSignUpUrl: string;
  afterSignInUrl: string;
  signInUrl: string;
  taskSignInUrl: string;
  waitlistUrl: string;
  /** The redirect query an OAuth or email-link return carries back to sign-up. */
  returnParams: URLSearchParams;
}

/**
 * Where sign-up sends the user. Component props sit between the query and the app's options, and the sign-in and
 * waitlist links are built by the same `buildSignUpUrls` as `ui`'s sign-up context.
 */
export function signUpRedirects(
  clerk: LoadedClerk,
  {
    forceRedirectUrl,
    fallbackRedirectUrl,
    signInForceRedirectUrl,
    signInFallbackRedirectUrl,
    signInUrl,
    waitlistUrl,
  }: SignUpRedirectProps,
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
    {
      signUpForceRedirectUrl: forceRedirectUrl,
      signUpFallbackRedirectUrl: fallbackRedirectUrl,
      signInForceRedirectUrl,
      signInFallbackRedirectUrl,
    },
    query,
  );
  const urlsFor = (queryParams: URLSearchParams) =>
    buildSignUpUrls({
      props: { signInUrl, waitlistUrl },
      options: {
        signInUrl: clerk.__internal_getOption('signInUrl'),
        signUpUrl: clerk.__internal_getOption('signUpUrl'),
        waitlistUrl: clerk.__internal_getOption('waitlistUrl'),
      },
      displayConfig,
      queryParams,
      redirectUrls,
    });
  // The Sign in link carries Clerk's params, as `ui` does: `SignInStart` signs an invited user in with `__clerk_ticket`.
  // The waitlist link and the task URL have no reader for them.
  const links = urlsFor(query);
  const plainLinks = urlsFor(withoutClerkParams(query));

  return {
    afterSignUpUrl: clerk.buildUrlWithAuth(redirectUrls.getAfterSignUpUrl()),
    afterSignInUrl: clerk.buildUrlWithAuth(redirectUrls.getAfterSignInUrl()),
    signInUrl: clerk.buildUrlWithAuth(links.signInUrl),
    taskSignInUrl: clerk.buildUrlWithAuth(plainLinks.signInUrl),
    waitlistUrl: clerk.buildUrlWithAuth(plainLinks.waitlistUrl),
    returnParams: redirectUrls.toSearchParams(),
  };
}
