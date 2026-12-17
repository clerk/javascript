import { isClerkAPIResponseError } from '@clerk/shared/error';
import { ERROR_CODES } from '@clerk/shared/internal/clerk-js/constants';
import type { ClerkAPIError, ClientResource } from '@clerk/shared/types';

import type { SignInStartModel } from '../sign-in.model';
import type { SignInModelScope } from '../sign-in.scope.model';
import { saved } from '../sign-in.scope.model';
import type { SignInIdentifierField } from '../sign-in.types';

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

export function signInStart(scope: SignInModelScope): SignInStartModel {
  const { clerk, environment, router, urls, next } = scope;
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
            return {
              status: 'complete',
              sessionId,
              startingMethod: null,
              methods: [],
              noMethods: false,
              resetMethod: null,
              isResettingPassword: false,
              factorTwo: { startingMethod: null, methods: [], showsNewDeviceNotice: false },
            };
          }
        },
        'identifier',
      ),
    signUp: signUpMode === 'public' ? () => void router.navigate(urls.signUp) : undefined,
    joinWaitlist: signUpMode === 'waitlist' ? () => void router.navigate(urls.waitlist) : undefined,
  };
}
