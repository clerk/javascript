import { useClerk } from '@clerk/shared/react';

import { useGetPortalContainer } from '../../primitives/portal';
import type { SignInButtonProps } from './sign-in-button.types';

export type SignInButtonOptions = Pick<
  SignInButtonProps,
  | 'forceRedirectUrl'
  | 'fallbackRedirectUrl'
  | 'signUpForceRedirectUrl'
  | 'signUpFallbackRedirectUrl'
  | 'initialValues'
  | 'withSignUp'
  | 'oauthFlow'
  | 'mode'
>;

export type SignInButtonModel = { status: 'loading' } | { status: 'ready'; onSignIn: () => Promise<unknown> | void };

export function useSignInButtonModel({ mode = 'redirect', ...options }: SignInButtonOptions): SignInButtonModel {
  const clerk = useClerk();
  const getContainer = useGetPortalContainer();

  if (!clerk.loaded) {
    return { status: 'loading' };
  }

  return {
    status: 'ready',
    onSignIn:
      mode === 'modal'
        ? () => clerk.openSignIn({ ...options, getContainer })
        : () =>
            clerk.redirectToSignIn({
              signInForceRedirectUrl: options.forceRedirectUrl,
              signInFallbackRedirectUrl: options.fallbackRedirectUrl,
              signUpForceRedirectUrl: options.signUpForceRedirectUrl,
              signUpFallbackRedirectUrl: options.signUpFallbackRedirectUrl,
              initialValues: options.initialValues,
            }),
  };
}
