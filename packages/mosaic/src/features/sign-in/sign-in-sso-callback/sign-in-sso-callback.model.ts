import { ERROR_CODES } from '@clerk/shared/internal/clerk-js/constants';
import { navigateToNextStepSignUp } from '@clerk/shared/internal/clerk-js/navigateToNextStepSignUp';
import type { ClerkAPIError } from '@clerk/shared/types';

import { SaveError, UNEXPECTED_ERROR } from '../../../utils/errors';
import type { SignInSsoCallbackModel } from '../sign-in.model';
import type { SignInModelScope } from '../sign-in.scope.model';
import type { SignInReturned } from '../sign-in.types';

const SHOWN_RETURN_ERRORS: readonly string[] = [
  ERROR_CODES.NOT_ALLOWED_TO_SIGN_UP,
  ERROR_CODES.OAUTH_ACCESS_DENIED,
  ERROR_CODES.NOT_ALLOWED_ACCESS,
  ERROR_CODES.SAML_USER_ATTRIBUTE_MISSING,
  ERROR_CODES.OAUTH_EMAIL_DOMAIN_RESERVED_BY_SAML,
  ERROR_CODES.USER_LOCKED,
  ERROR_CODES.EXTERNAL_ACCOUNT_NOT_FOUND,
  ERROR_CODES.SIGN_UP_MODE_RESTRICTED,
  ERROR_CODES.SIGN_UP_MODE_RESTRICTED_WAITLIST,
  ERROR_CODES.ENTERPRISE_SSO_USER_ATTRIBUTE_MISSING,
  ERROR_CODES.ENTERPRISE_SSO_EMAIL_ADDRESS_DOMAIN_MISMATCH,
  ERROR_CODES.ENTERPRISE_SSO_HOSTED_DOMAIN_MISMATCH,
  ERROR_CODES.SAML_EMAIL_ADDRESS_DOMAIN_MISMATCH,
  ERROR_CODES.ORGANIZATION_MEMBERSHIP_QUOTA_EXCEEDED_FOR_SSO,
  ERROR_CODES.CAPTCHA_INVALID,
  ERROR_CODES.FRAUD_DEVICE_BLOCKED,
  ERROR_CODES.FRAUD_ACTION_BLOCKED,
  ERROR_CODES.SIGNUP_RATE_LIMIT_EXCEEDED,
  ERROR_CODES.USER_BANNED,
  ERROR_CODES.USER_DEACTIVATED,
];

function shownError(failure: ClerkAPIError): SaveError {
  return new SaveError({
    global: SHOWN_RETURN_ERRORS.includes(failure.code)
      ? { code: failure.code, message: failure.longMessage || failure.message }
      : UNEXPECTED_ERROR,
  });
}

export function signInSsoCallback({
  clerk,
  signIn,
  router,
  urls,
  provider,
  result,
}: SignInModelScope): SignInSsoCallbackModel {
  const failure = signIn.firstFactorVerification.error;
  const transfers = result.status === 'transfer' && provider.transferable !== false;
  const signedIn = signIn.existingSession?.sessionId;

  const transfer = async (): Promise<SignInReturned> => {
    const signUp = await clerk.client.signUp.create({ transfer: true, unsafeMetadata: provider.unsafeMetadata });
    if (signUp.status === 'complete' && signUp.createdSessionId) {
      return { type: 'finish', sessionId: signUp.createdSessionId, landing: 'afterSignUp' };
    }
    if (signUp.status !== 'missing_requirements') {
      throw new SaveError({ global: UNEXPECTED_ERROR });
    }
    await navigateToNextStepSignUp({
      signUp,
      ...urls.signUpHandOff,
      navigate: to => Promise.resolve(router.navigate(clerk.buildUrlWithAuth(to))),
    });
    return { type: 'leave' };
  };

  const settle = async (): Promise<SignInReturned> => {
    if (result.status === 'complete') {
      return { type: 'finish', sessionId: result.sessionId, landing: 'afterSignIn' };
    }
    if (transfers) {
      return transfer();
    }
    if (signedIn) {
      return { type: 'finish', sessionId: signedIn, landing: 'afterSignIn' };
    }
    if (failure) {
      throw shownError(failure);
    }
    return { type: 'place' };
  };

  return {
    isRefused: Boolean(failure) && result.status !== 'complete' && !transfers && !signedIn,
    strategy: signIn.firstFactorVerification.strategy ?? clerk.client.lastAuthenticationStrategy ?? undefined,
    complete: async () => {
      try {
        return await settle();
      } catch (cause) {
        await clerk.client.signIn.create({}).catch(() => undefined);
        throw cause;
      }
    },
  };
}
