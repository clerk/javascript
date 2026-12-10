import { getAlternativePhoneCodeProviderData } from '@clerk/shared/alternativePhoneCode';
import type { ClerkError } from '@clerk/shared/error';
import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';

import { save } from '../../../utils/errors';
import type { SignUpVerificationModel } from '../sign-up.model';
import type { SignUpModelScope } from '../sign-up.scope.model';
import { run } from '../sign-up.scope.model';

export function signUpCodeVerification(
  { signUp, next }: SignUpModelScope,
  step: SignUpNextStep,
): { email: SignUpVerificationModel; phone: SignUpVerificationModel } {
  const phoneChannel = signUp.verifications.phoneNumber.channel;

  const verify = async (attempt: () => Promise<{ error: ClerkError | null }>) => {
    if (signUp.status !== 'complete') {
      await save(() => run(attempt), ['code']);
    }
    return next(signUp);
  };

  return {
    email: {
      target: signUp.emailAddress ?? '',
      needsCode: step.type === 'verify_email' && !step.sent,
      send: () => run(() => signUp.verifications.sendEmailCode()),
      verify: code => verify(() => signUp.verifications.verifyEmailCode({ code })),
    },
    phone: {
      target: signUp.phoneNumber ?? '',
      needsCode: step.type === 'verify_phone' && !step.sent,
      provider: getAlternativePhoneCodeProviderData(phoneChannel)?.name,
      send: ({ channel } = {}) => run(() => signUp.verifications.sendPhoneCode({ channel: channel ?? phoneChannel })),
      verify: code => verify(() => signUp.verifications.verifyPhoneCode({ code })),
    },
  };
}
