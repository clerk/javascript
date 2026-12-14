import type { AttemptFirstFactorParams } from '@clerk/shared/types';

import type { SignInFactorOneModel } from '../sign-in.model';
import type { SignInModelScope } from '../sign-in.scope.model';
import { saved } from '../sign-in.scope.model';
import type { SignInMethod } from '../sign-in.types';

function attemptParams(method: SignInMethod, value: string): AttemptFirstFactorParams {
  switch (method.strategy) {
    case 'password':
      return { strategy: 'password', password: value };
    case 'email_code':
    case 'phone_code':
      return { strategy: method.strategy, code: value };
  }
}

export function signInFactorOne(scope: SignInModelScope): SignInFactorOneModel {
  const { clerk, signIn, result, next } = scope;
  const verification = signIn.firstFactorVerification;

  return {
    signInId: signIn.id,
    identifier: signIn.identifier ?? '',
    startingMethod: result.startingMethod,
    needsCode: verification.status !== 'unverified' || verification.strategy !== result.startingMethod?.strategy,
    send: async method => {
      await clerk.client.signIn.prepareFirstFactor(
        method.strategy === 'email_code'
          ? { strategy: 'email_code', emailAddressId: method.emailAddressId }
          : { strategy: 'phone_code', phoneNumberId: method.phoneNumberId },
      );
    },
    verify: (method, value) =>
      result.status === 'complete'
        ? Promise.resolve(result)
        : saved(
            scope,
            async () => {
              const attempted = await clerk.client.signIn.attemptFirstFactor(attemptParams(method, value));
              return next(attempted.__internal_future);
            },
            method.strategy === 'password' ? 'password' : 'code',
          ),
  };
}
