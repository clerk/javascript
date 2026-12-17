import type { FieldFeedback } from '../../../components/form';
import type { SignInResetPasswordModel } from '../sign-in.model';
import type { SignInModelScope } from '../sign-in.scope.model';
import { saved } from '../sign-in.scope.model';
import { isResetStrategy } from '../sign-in.utils';

export function signInResetPassword(
  scope: SignInModelScope,
  validatePassword: (password: string) => Promise<FieldFeedback | undefined>,
): SignInResetPasswordModel {
  const { clerk, signIn, result, next } = scope;

  return {
    signInId: signIn.id,
    identifier: signIn.identifier ?? '',
    isRequired: result.status === 'new_password' && !isResetStrategy(signIn.firstFactorVerification.strategy),
    waitsOnSecondFactor: result.status === 'second_factor',
    validatePassword,
    resetPassword: ({ password, signOutOfOtherSessions }) =>
      result.status === 'complete'
        ? Promise.resolve(result)
        : saved(
            scope,
            async () =>
              next((await clerk.client.signIn.resetPassword({ password, signOutOfOtherSessions })).__internal_future),
            'password',
          ),
  };
}
