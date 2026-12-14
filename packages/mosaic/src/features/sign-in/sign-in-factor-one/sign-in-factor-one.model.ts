import type { AttemptFirstFactorParams, VerificationResource } from '@clerk/shared/types';

import type { SignInFactorOneModel } from '../sign-in.model';
import type { SignInModelScope } from '../sign-in.scope.model';
import { saved } from '../sign-in.scope.model';
import type { SignInCodeMethod, SignInMethod } from '../sign-in.types';

export type FirstFactorVerificationState = Pick<VerificationResource, 'status' | 'strategy'>;

/**
 * The starting method's id when a code is already out on arrival, matching `ui`'s `lastPreparedFactorKeyRef`
 * initialization so a reload on a code card does not send a second code.
 */
export function initialPreparedMethodId(
  startingMethod: SignInMethod | null,
  verification: FirstFactorVerificationState,
): string | null {
  if (!startingMethod || startingMethod.strategy === 'password') {
    return null;
  }
  return verification.status === 'unverified' && verification.strategy === startingMethod.strategy
    ? startingMethod.id
    : null;
}

/**
 * Whether opening `method` needs a code sent. Skips when this mount already prepared the same method (by id, so a
 * second email address still sends) and its verification is still pending or verified, as `ui`'s code form checks.
 */
export function needsFirstFactorCode(
  method: SignInCodeMethod,
  verification: FirstFactorVerificationState,
  preparedMethodId: string | null,
): boolean {
  const active = verification.status === 'unverified' || verification.status === 'verified';
  return !(preparedMethodId === method.id && active && verification.strategy === method.strategy);
}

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
  const { clerk, signIn, result, supportEmail, next } = scope;
  const verification: FirstFactorVerificationState = {
    status: signIn.firstFactorVerification.status,
    strategy: signIn.firstFactorVerification.strategy,
  };

  return {
    signInId: signIn.id,
    identifier: signIn.identifier ?? '',
    startingMethod: result.startingMethod,
    methods: result.methods,
    noMethods: result.noMethods,
    initialPreparedMethodId: initialPreparedMethodId(result.startingMethod, verification),
    needsCode: (method, preparedMethodId) => needsFirstFactorCode(method, verification, preparedMethodId),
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
    emailSupport: () => {
      if (supportEmail) {
        window.location.assign(`mailto:${supportEmail}`);
      }
    },
  };
}
