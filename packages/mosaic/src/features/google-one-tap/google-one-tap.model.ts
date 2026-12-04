import type { ClerkError } from '@clerk/shared/error';
import type { GoogleIdentityServices } from '@clerk/shared/internal/clerk-js/googleIdentityServices';
import { loadGIS } from '@clerk/shared/internal/clerk-js/googleIdentityServices';
import { buildURL } from '@clerk/shared/internal/clerk-js/url';
import { useClerk, useUser } from '@clerk/shared/react';
import type {
  GoogleOneTapProps,
  SignInFutureResource,
  SignInResource,
  SignUpFutureResource,
  SignUpResource,
} from '@clerk/shared/types';

import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { navigateAfter, signUpResumeUrl, taskUrlFor, transferRoute } from '../sign-up/sign-up.model';

export type GoogleIdentity = GoogleIdentityServices;

export type GoogleOneTapRedirects = Pick<GoogleOneTapProps, 'signInForceRedirectUrl' | 'signUpForceRedirectUrl'>;

export type GoogleOneTapModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | {
      status: 'ready';
      clientId: string;
      load: () => Promise<GoogleIdentity>;
      authenticate: (token: string) => Promise<void>;
    };

type GoogleOneTapOutcome =
  | { type: 'signed_in'; signIn: SignInFutureResource }
  | { type: 'signed_up'; signUp: SignUpFutureResource }
  | { type: 'continue_sign_in'; signIn: SignInFutureResource }
  | { type: 'continue_sign_up' };

function outcomeOf(resource: SignInResource | SignUpResource): GoogleOneTapOutcome {
  if ('missingFields' in resource) {
    return resource.status === 'complete'
      ? { type: 'signed_up', signUp: resource.__internal_future }
      : { type: 'continue_sign_up' };
  }
  return resource.status === 'complete'
    ? { type: 'signed_in', signIn: resource.__internal_future }
    : { type: 'continue_sign_in', signIn: resource.__internal_future };
}

function redirectParams(
  query: URLSearchParams,
  flow: 'sign_in' | 'sign_up',
  forceRedirectUrl: string | null | undefined,
): URLSearchParams {
  const params = new URLSearchParams(query);
  if (forceRedirectUrl && !params.has(`${flow}_force_redirect_url`)) {
    params.set(`${flow}_force_redirect_url`, forceRedirectUrl);
  }
  if (!params.has(`${flow}_fallback_redirect_url`)) {
    params.set(`${flow}_fallback_redirect_url`, window.location.href);
  }
  return params;
}

async function run(call: () => Promise<{ error: ClerkError | null }>): Promise<void> {
  const { error } = await call();
  if (error) {
    throw error;
  }
}

export function useGoogleOneTapModel({
  signInForceRedirectUrl,
  signUpForceRedirectUrl,
}: GoogleOneTapRedirects): GoogleOneTapModel {
  const clerk = useClerk();
  const { user } = useUser();
  const environment = useMosaicEnvironment();
  const router = useMosaicRouter();

  if (!clerk.loaded || !environment || user === undefined) {
    return { status: 'loading' };
  }

  const clientId = environment.displayConfig.googleOneTapClientId;
  if (user || !clientId) {
    return { status: 'hidden' };
  }

  const signUpUrl = clerk.__internal_getOption('signUpUrl') || environment.displayConfig.signUpUrl;

  return {
    status: 'ready',
    clientId,
    load: loadGIS,
    authenticate: async token => {
      const query = router.getSearchParams();
      const afterSignInUrl = clerk.buildAfterSignInUrl({
        params: redirectParams(query, 'sign_in', signInForceRedirectUrl),
      });
      const afterSignUpUrl = clerk.buildAfterSignUpUrl({
        params: redirectParams(query, 'sign_up', signUpForceRedirectUrl),
      });
      const signInUrl = clerk.buildSignInUrl({ signInForceRedirectUrl: afterSignInUrl });
      const landOn = (destination: string) =>
        navigateAfter(router, destination, {
          taskUrl: task => taskUrlFor(clerk, task, signInUrl),
          keepsTask: () => false,
        });

      const outcome = outcomeOf(await clerk.authenticateWithGoogleOneTap({ token }));
      switch (outcome.type) {
        case 'signed_in':
          return run(() => outcome.signIn.finalize({ navigate: landOn(afterSignInUrl) }));
        case 'signed_up':
          return run(() => outcome.signUp.finalize({ navigate: landOn(afterSignUpUrl) }));
        case 'continue_sign_in':
          await router.navigate(
            buildURL({ base: signInUrl, hashPath: transferRoute(outcome.signIn) }, { stringify: true }),
          );
          return;
        case 'continue_sign_up':
          await router.navigate(clerk.buildUrlWithAuth(signUpResumeUrl(signUpUrl, afterSignUpUrl)));
          return;
      }
    },
  };
}
