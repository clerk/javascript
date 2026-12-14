import type { SignInFactorOneModel } from '../sign-in.model';
import type { SignInModelScope } from '../sign-in.scope.model';
import { saved } from '../sign-in.scope.model';

export function signInFactorOne(scope: SignInModelScope): SignInFactorOneModel {
  const { clerk, signIn, result, next } = scope;

  return {
    identifier: signIn.identifier ?? '',
    attempt: password =>
      result.status === 'complete'
        ? Promise.resolve(result)
        : saved(
            scope,
            async () => {
              const attempted = await clerk.client.signIn.attemptFirstFactor({ strategy: 'password', password });
              return next(attempted.__internal_future);
            },
            'password',
          ),
  };
}
