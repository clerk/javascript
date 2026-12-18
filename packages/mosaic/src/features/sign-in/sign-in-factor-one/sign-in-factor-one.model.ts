import { isPasswordCompromisedError, isPasswordPwnedError } from '@clerk/shared/error';
import type { PrepareFirstFactorParams } from '@clerk/shared/types';

import { save } from '../../../utils/errors';
import type { SignInFactorOneModel } from '../sign-in.model';
import type { SignInModelScope } from '../sign-in.scope.model';
import { saved } from '../sign-in.scope.model';
import type { SignInFactorOneCodeMethod, SignInPasswordOutcome, SignInPasswordRejection } from '../sign-in.types';
import type { FactorVerificationState } from '../sign-in.utils';
import { initialPreparedMethodId, needsCodeSent } from '../sign-in.utils';

function passwordRejection(cause: unknown): SignInPasswordRejection | null {
  if (isPasswordPwnedError(cause)) {
    return 'pwned';
  }
  return isPasswordCompromisedError(cause) ? 'compromised' : null;
}

async function verifyPassword(scope: SignInModelScope, password: string): Promise<SignInPasswordOutcome> {
  const { clerk, result, next } = scope;
  let outcome: SignInPasswordOutcome = { type: 'next', result };
  await save(async () => {
    try {
      const attempted = await clerk.client.signIn.attemptFirstFactor({ strategy: 'password', password });
      outcome = { type: 'next', result: next(attempted.__internal_future) };
    } catch (cause) {
      const reason = passwordRejection(cause);
      if (!reason) {
        throw cause;
      }
      outcome = { type: 'rejected', reason };
    }
  }, ['password']);
  return outcome;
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
    opensOnProviders: result.opensOnProviders,
    resetMethod: result.resetMethod,
    initialPreparedMethodId: initialPreparedMethodId(result.startingMethod, result.methods, verification),
    needsCode: (method, preparedMethodId) => needsCodeSent(method, verification, preparedMethodId),
    send: async method => {
      await clerk.client.signIn.prepareFirstFactor(prepareParams(method));
    },
    verify: (method, code) =>
      result.status === 'complete'
        ? Promise.resolve(result)
        : saved(
            scope,
            async () => {
              const attempted = await clerk.client.signIn.attemptFirstFactor({ strategy: method.strategy, code });
              return next(attempted.__internal_future);
            },
            'code',
          ),
    verifyPassword: password =>
      result.status === 'complete' ? Promise.resolve({ type: 'next', result }) : verifyPassword(scope, password),
    supportEmail,
  };
}
