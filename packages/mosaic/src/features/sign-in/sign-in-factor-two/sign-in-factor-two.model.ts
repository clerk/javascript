import type { SignInFactorTwoModel } from '../sign-in.model';
import type { SignInModelScope } from '../sign-in.scope.model';
import { saved } from '../sign-in.scope.model';
import type { FactorVerificationState } from '../sign-in.utils';
import { initialPreparedMethodId, needsCodeSent, showsNewDeviceNotice } from '../sign-in.utils';

export function signInFactorTwo(scope: SignInModelScope): SignInFactorTwoModel {
  const { clerk, environment, signIn, result, next } = scope;
  const { startingMethod, methods } = result.factorTwo;
  const verification: FactorVerificationState = {
    status: signIn.secondFactorVerification.status,
    strategy: signIn.secondFactorVerification.strategy,
  };

  return {
    signInId: signIn.id,
    startingMethod,
    methods,
    showsNewDeviceNotice: showsNewDeviceNotice(
      result.status,
      signIn.clientTrustState,
      Object.values(environment.userSettings.attributes).some(attribute => attribute.used_for_second_factor),
    ),
    initialPreparedMethodId: initialPreparedMethodId(startingMethod, methods, verification),
    needsCode: (method, preparedMethodId) => needsCodeSent(method, verification, preparedMethodId),
    send: async method => {
      await clerk.client.signIn.prepareSecondFactor(
        method.strategy === 'email_code'
          ? { strategy: 'email_code', emailAddressId: method.emailAddressId }
          : { strategy: 'phone_code', phoneNumberId: method.phoneNumberId },
      );
    },
    verify: (strategy, code) =>
      result.status === 'complete'
        ? Promise.resolve(result)
        : saved(
            scope,
            async () => next((await clerk.client.signIn.attemptSecondFactor({ strategy, code })).__internal_future),
            'code',
          ),
  };
}
