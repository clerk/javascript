import type { ClerkError } from '@clerk/shared/error';
import type { GoogleIdentityServices } from '@clerk/shared/internal/clerk-js/googleIdentityServices';
import { loadGIS } from '@clerk/shared/internal/clerk-js/googleIdentityServices';
import { navigateToNextStepSignUp } from '@clerk/shared/internal/clerk-js/navigateToNextStepSignUp';
import { RedirectUrls } from '@clerk/shared/internal/clerk-js/redirectUrls';
import { buildURL } from '@clerk/shared/internal/clerk-js/url';
import { useClerk, useUser } from '@clerk/shared/react';
import type {
  GoogleOneTapProps,
  SignInFutureResource,
  SignInResource,
  SignInStatus,
  SignUpFutureResource,
  SignUpResource,
} from '@clerk/shared/types';

import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { navigateAfter, redirectOptions, taskUrlFor } from '../sign-up/sign-up.model';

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
  | { type: 'continue_sign_up'; signUp: SignUpResource };

function outcomeOf(resource: SignInResource | SignUpResource): GoogleOneTapOutcome {
  if ('missingFields' in resource) {
    return resource.status === 'complete'
      ? { type: 'signed_up', signUp: resource.__internal_future }
      : { type: 'continue_sign_up', signUp: resource };
  }
  return resource.status === 'complete'
    ? { type: 'signed_in', signIn: resource.__internal_future }
    : { type: 'continue_sign_in', signIn: resource.__internal_future };
}

function hashUrl(base: string, hashPath: string, hashSearch: Record<string, string> = {}): string {
  return buildURL({ base, hashPath, hashSearch: new URLSearchParams(hashSearch).toString() }, { stringify: true });
}

function signInHandOffUrl(
  signIn: SignInFutureResource,
  {
    signInUrl,
    resetPasswordBase,
    afterSignInUrl,
  }: { signInUrl: string; resetPasswordBase: string; afterSignInUrl: string },
): string {
  const forceRedirect = { sign_in_force_redirect_url: afterSignInUrl };
  const urls: Partial<Record<SignInStatus, string>> = {
    needs_first_factor: hashUrl(signInUrl, '/factor-one', forceRedirect),
    needs_second_factor: hashUrl(signInUrl, '/factor-two', forceRedirect),
    needs_new_password: hashUrl(resetPasswordBase, '/reset-password'),
    needs_protect_check: hashUrl(signInUrl, '/protect-check'),
  };
  return urls[signIn.protectCheck ? 'needs_protect_check' : signIn.status] ?? signInUrl;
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

  const { displayConfig } = environment;
  const signInUrl = clerk.__internal_getOption('signInUrl') || displayConfig.signInUrl;
  const signUpUrl = clerk.__internal_getOption('signUpUrl') || displayConfig.signUpUrl;
  const handOff = async (to: string) => {
    await router.navigate(clerk.buildUrlWithAuth(to));
  };
  const landOn = (destination: string, taskBase: string) =>
    navigateAfter(router, destination, { taskUrl: task => taskUrlFor(clerk, task, taskBase), keepsTask: () => false });

  return {
    status: 'ready',
    clientId,
    load: loadGIS,
    authenticate: async token => {
      const page = window.location.href;
      const redirectUrls = new RedirectUrls(redirectOptions(clerk), {
        signInForceRedirectUrl,
        signUpForceRedirectUrl,
        signInFallbackRedirectUrl: page,
        signUpFallbackRedirectUrl: page,
      });
      const afterSignInUrl = redirectUrls.getAfterSignInUrl();
      const afterSignUpUrl = redirectUrls.getAfterSignUpUrl();

      const outcome = outcomeOf(await clerk.authenticateWithGoogleOneTap({ token }));
      switch (outcome.type) {
        case 'signed_in':
          return run(() => outcome.signIn.finalize({ navigate: landOn(afterSignInUrl, signInUrl) }));
        case 'signed_up':
          return run(() => outcome.signUp.finalize({ navigate: landOn(afterSignUpUrl, signUpUrl) }));
        case 'continue_sign_in':
          await handOff(
            signInHandOffUrl(outcome.signIn, { signInUrl, resetPasswordBase: displayConfig.signInUrl, afterSignInUrl }),
          );
          return;
        case 'continue_sign_up':
          await navigateToNextStepSignUp({
            signUp: outcome.signUp,
            continueSignUpUrl: hashUrl(signUpUrl, '/continue', { sign_up_force_redirect_url: afterSignUpUrl }),
            verifyEmailAddressUrl: hashUrl(displayConfig.signUpUrl, '/verify-email-address'),
            verifyPhoneNumberUrl: hashUrl(displayConfig.signUpUrl, '/verify-phone-number'),
            signUpProtectCheckUrl: hashUrl(signUpUrl, '/protect-check'),
            enterpriseConnectionsUrl: hashUrl(signUpUrl, '/enterprise-connections'),
            navigate: handOff,
          });
          return;
      }
    },
  };
}
