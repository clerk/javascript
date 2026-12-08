import { RedirectUrls } from '@clerk/shared/internal/clerk-js/redirectUrls';
import { getTaskEndpoint } from '@clerk/shared/internal/clerk-js/sessionTasks';
import { buildSignUpUrls } from '@clerk/shared/internal/clerk-js/signUpUrls';
import { buildURL, toURL } from '@clerk/shared/internal/clerk-js/url';
import type {
  DisplayConfigResource,
  LoadedClerk,
  SessionTask,
  SignUpProps as ClerkSignUpProps,
} from '@clerk/shared/types';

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

export type SignUpLanding = 'afterSignUp' | 'afterSignIn';

export interface SignUpRedirects extends Record<SignUpLanding, string> {
  signIn: string;
  waitlist: string;
  /** The redirect query an OAuth or email-link return carries back to sign-up. */
  returnParams: URLSearchParams;
  task: (task: SessionTask, landing: SignUpLanding) => string;
}

/**
 * Where sign-up sends the user. Component props sit between the query and the app's options, and the sign-in and
 * waitlist links are built by the same `buildSignUpUrls` as `ui`'s sign-up context.
 */
export function signUpRedirects(
  clerk: Pick<LoadedClerk, '__internal_getOption' | 'buildUrlWithAuth'>,
  {
    forceRedirectUrl,
    fallbackRedirectUrl,
    signInForceRedirectUrl,
    signInFallbackRedirectUrl,
    signInUrl,
    waitlistUrl,
  }: SignUpRedirectProps,
  query: URLSearchParams,
  displayConfig: Pick<DisplayConfigResource, 'signInUrl' | 'signUpUrl' | 'waitlistUrl'>,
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

  const landings: Record<SignUpLanding, string> = {
    afterSignUp: redirectUrls.getAfterSignUpUrl(),
    afterSignIn: redirectUrls.getAfterSignInUrl(),
  };
  const signIn = clerk.buildUrlWithAuth(links.signInUrl);

  return {
    afterSignUp: clerk.buildUrlWithAuth(landings.afterSignUp),
    afterSignIn: clerk.buildUrlWithAuth(landings.afterSignIn),
    signIn,
    waitlist: clerk.buildUrlWithAuth(plainLinks.waitlistUrl),
    returnParams: redirectUrls.toSearchParams(),
    task: (task, landing) =>
      clerk.__internal_getOption('taskUrls')?.[task.key] ??
      buildURL(
        {
          base: clerk.buildUrlWithAuth(plainLinks.signInUrl),
          hashPath: getTaskEndpoint(task),
          hashSearchParams: { sign_in_force_redirect_url: toURL(landings[landing]).href },
        },
        { stringify: true },
      ),
  };
}
