import { RedirectUrls } from '@clerk/shared/internal/clerk-js/redirectUrls';
import { getTaskEndpoint } from '@clerk/shared/internal/clerk-js/sessionTasks';
import { buildSignUpUrls } from '@clerk/shared/internal/clerk-js/signUpUrls';
import { buildURL, toURL } from '@clerk/shared/internal/clerk-js/url';
import type { DisplayConfigResource, LoadedClerk, SessionTask } from '@clerk/shared/types';

import type { SignUpProps } from './sign-up.types';

export type SignUpRedirectProps = Pick<
  SignUpProps,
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
  returnParams: URLSearchParams;
  task: (task: SessionTask, landing: SignUpLanding) => string;
}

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
  const linksWithClerkParams = urlsFor(query);
  const linksWithoutClerkParams = urlsFor(withoutClerkParams(query));

  const landings: Record<SignUpLanding, string> = {
    afterSignUp: redirectUrls.getAfterSignUpUrl(),
    afterSignIn: redirectUrls.getAfterSignInUrl(),
  };
  const signIn = clerk.buildUrlWithAuth(linksWithClerkParams.signInUrl);

  return {
    afterSignUp: clerk.buildUrlWithAuth(landings.afterSignUp),
    afterSignIn: clerk.buildUrlWithAuth(landings.afterSignIn),
    signIn,
    waitlist: clerk.buildUrlWithAuth(linksWithoutClerkParams.waitlistUrl),
    returnParams: redirectUrls.toSearchParams(),
    task: (task, landing) =>
      clerk.__internal_getOption('taskUrls')?.[task.key] ??
      buildURL(
        {
          base: clerk.buildUrlWithAuth(linksWithoutClerkParams.signInUrl),
          hashPath: getTaskEndpoint(task),
          hashSearchParams: { sign_in_force_redirect_url: toURL(landings[landing]).href },
        },
        { stringify: true },
      ),
  };
}
