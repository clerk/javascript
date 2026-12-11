import { useClerk } from '@clerk/shared/react';

import { useGetPortalContainer } from '../../primitives/portal';
import type { SignUpButtonProps } from './sign-up-button.types';

export type SignUpButtonOptions = Pick<
  SignUpButtonProps,
  | 'forceRedirectUrl'
  | 'fallbackRedirectUrl'
  | 'signInForceRedirectUrl'
  | 'signInFallbackRedirectUrl'
  | 'initialValues'
  | 'unsafeMetadata'
  | 'oauthFlow'
  | 'mode'
>;

export type SignUpButtonModel = { status: 'loading' } | { status: 'ready'; onSignUp: () => Promise<unknown> | void };

export function useSignUpButtonModel({ mode = 'redirect', ...options }: SignUpButtonOptions): SignUpButtonModel {
  const clerk = useClerk();
  const getContainer = useGetPortalContainer();

  if (!clerk.loaded) {
    return { status: 'loading' };
  }

  return {
    status: 'ready',
    onSignUp:
      mode === 'modal'
        ? () => clerk.openSignUp({ ...options, getContainer })
        : () =>
            clerk.redirectToSignUp({
              signUpForceRedirectUrl: options.forceRedirectUrl,
              signUpFallbackRedirectUrl: options.fallbackRedirectUrl,
              signInForceRedirectUrl: options.signInForceRedirectUrl,
              signInFallbackRedirectUrl: options.signInFallbackRedirectUrl,
              initialValues: options.initialValues,
            }),
  };
}
