import { iconImageUrl } from '@clerk/shared/constants';
import { isClerkAPIResponseError } from '@clerk/shared/error';
import { ERROR_CODES } from '@clerk/shared/internal/clerk-js/constants';
import { OAUTH_PROVIDERS } from '@clerk/shared/oauth';
import type { ClerkAPIError, ClientResource, UserSettingsResource } from '@clerk/shared/types';

import { isMonochromeProvider } from '../../../utils/provider';
import type { SignInStartModel } from '../sign-in.model';
import type { SignInModelScope } from '../sign-in.scope.model';
import { saved } from '../sign-in.scope.model';
import type { SignInIdentifierField, SignInProvider, SignInResult } from '../sign-in.types';

const OAUTH_PREFIX = /^oauth_(custom_)?/;

function toIdentifierField(identifiers: readonly string[]): SignInIdentifierField {
  if (!identifiers.includes('username')) {
    return 'email';
  }
  return identifiers.includes('email_address') ? 'email-or-username' : 'username';
}

function signedInSessionId(cause: unknown, client: ClientResource): string | null {
  if (!isClerkAPIResponseError(cause)) {
    return null;
  }
  const error: ClerkAPIError | undefined = cause.errors[0];
  if (error?.code === ERROR_CODES.SESSION_EXISTS) {
    return client.lastActiveSessionId;
  }
  return error?.code === 'identifier_already_signed_in' ? (error.meta?.sessionId ?? null) : null;
}

function signedInWith(sessionId: string): SignInResult {
  return {
    status: 'complete',
    sessionId,
    startingMethod: null,
    methods: [],
    noMethods: false,
    opensOnProviders: false,
    resetMethod: null,
    isResettingPassword: false,
    factorTwo: { startingMethod: null, methods: [], showsNewDeviceNotice: false },
  };
}

export function oauthProviders(userSettings: UserSettingsResource): SignInProvider[] {
  return userSettings.authenticatableSocialStrategies
    .flatMap((strategy): SignInProvider[] => {
      const known = OAUTH_PROVIDERS.find(provider => provider.strategy === strategy);
      if (known) {
        return [
          {
            id: strategy,
            name: known.name,
            iconUrl: iconImageUrl(known.provider),
            monochromeIcon: isMonochromeProvider(known.provider),
          },
        ];
      }
      const custom = strategy.startsWith('oauth_custom_') ? userSettings.social[strategy] : undefined;
      return custom ? [{ id: strategy, name: custom.name, iconUrl: custom.logo_url || '' }] : [];
    })
    .sort((a, b) => a.id.replace(OAUTH_PREFIX, '').localeCompare(b.id.replace(OAUTH_PREFIX, '')));
}

export function signInStart(scope: SignInModelScope): SignInStartModel {
  const { clerk, environment, signIn, router, urls, provider, next } = scope;
  const { userSettings } = environment;
  const signUpMode = userSettings.signUp.mode;

  return {
    identifierField: toIdentifierField(userSettings.enabledFirstFactorIdentifiers),
    create: identifier =>
      saved(
        scope,
        async () => {
          try {
            return next((await clerk.client.signIn.create({ identifier })).__internal_future);
          } catch (cause) {
            const sessionId = signedInSessionId(cause, clerk.client);
            if (!sessionId) {
              throw cause;
            }
            return signedInWith(sessionId);
          }
        },
        'identifier',
      ),
    providers: oauthProviders(userSettings),
    sso: async strategy => {
      let target = signIn;
      if (signIn.id) {
        await signIn.reset();
        target = clerk.client.signIn.__internal_future;
      }
      const { error } = await target.sso({
        strategy,
        redirectCallbackUrl: urls.callback(),
        redirectUrl: urls.afterSignIn,
        oidcPrompt: provider.oidcPrompt,
      });
      if (!error) {
        // `sso` leaves only when FAPI's sign-in names the provider's page, and resolves without an error when it does
        // not. `ui`'s `authenticateWithRedirect` throws there, so start shows why instead of waiting on a page that
        // never opens.
        const { status, externalVerificationRedirectURL } = target.firstFactorVerification;
        if (status !== 'unverified' || !externalVerificationRedirectURL) {
          throw new Error(
            `Clerk started the ${strategy} sign-in with no provider page to leave for (status ${status}).`,
          );
        }
        return undefined;
      }
      const sessionId = signedInSessionId(error, clerk.client);
      if (!sessionId) {
        throw error;
      }
      return signedInWith(sessionId);
    },
    signUp: signUpMode === 'public' ? () => void router.navigate(urls.signUp) : undefined,
    joinWaitlist: signUpMode === 'waitlist' ? () => void router.navigate(urls.waitlist) : undefined,
  };
}
