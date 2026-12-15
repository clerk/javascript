import type { AttemptFirstFactorParams, PrepareFirstFactorParams } from '@clerk/shared/types';

import type { SignInFactorOneModel } from '../sign-in.model';
import type { SignInModelScope } from '../sign-in.scope.model';
import { saved } from '../sign-in.scope.model';
import type { SignInFactorOneCodeMethod, SignInMethod } from '../sign-in.types';
import type { FactorVerificationState } from '../sign-in.utils';
import { initialPreparedMethodId, needsCodeSent } from '../sign-in.utils';

function attemptParams(method: SignInMethod, value: string): AttemptFirstFactorParams {
  switch (method.strategy) {
    case 'password':
      return { strategy: 'password', password: value };
    case 'email_code':
    case 'phone_code':
    case 'reset_password_email_code':
    case 'reset_password_phone_code':
      return { strategy: method.strategy, code: value };
  }
}

function prepareParams(method: SignInFactorOneCodeMethod): PrepareFirstFactorParams {
  switch (method.strategy) {
    case 'email_code':
    case 'reset_password_email_code':
      return { strategy: method.strategy, emailAddressId: method.emailAddressId };
    case 'phone_code':
    case 'reset_password_phone_code':
      return { strategy: method.strategy, phoneNumberId: method.phoneNumberId };
  }
}

export function signInFactorOne(scope: SignInModelScope): SignInFactorOneModel {
  const { clerk, signIn, result, supportEmail, next } = scope;
  const verification: FactorVerificationState = {
    status: signIn.firstFactorVerification.status,
    strategy: signIn.firstFactorVerification.strategy,
  };

  return {
    signInId: signIn.id,
    identifier: signIn.identifier ?? '',
    startingMethod: result.startingMethod,
    methods: result.methods,
    noMethods: result.noMethods,
    resetMethod: result.resetMethod,
    initialPreparedMethodId: initialPreparedMethodId(result.startingMethod, result.methods, verification),
    needsCode: (method, preparedMethodId) => needsCodeSent(method, verification, preparedMethodId),
    send: async method => {
      await clerk.client.signIn.prepareFirstFactor(prepareParams(method));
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
    supportEmail,
  };
}
