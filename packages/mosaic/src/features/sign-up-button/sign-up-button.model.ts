import { useClerk } from '@clerk/shared/react';
import type { SignUpProps } from '@clerk/shared/types';

import { useGetPortalContainer } from '../../primitives/portal';

export type SignUpButtonOptions = Pick<
  SignUpProps,
  'forceRedirectUrl' | 'fallbackRedirectUrl' | 'signInForceRedirectUrl' | 'signInFallbackRedirectUrl' | 'initialValues'
> & {
  /**
   * Data saved to the new user's `unsafeMetadata` when they sign up. The user can change it later, so
   * don't trust it for anything sensitive. Applies only when `mode` is `'modal'`. With `'redirect'`,
   * pass it to `<SignUp />` on your sign-up page instead.
   */
  unsafeMetadata?: SignUpProps['unsafeMetadata'];
  /**
   * Whether social sign-up in the modal redirects to the provider or opens it in a popup. Applies only
   * when `mode` is `'modal'`.
   */
  oauthFlow?: SignUpProps['oauthFlow'];
  /**
   * Whether the button navigates to the sign-up page or opens sign-up in a modal.
   *
   * @default 'redirect'
   */
  mode?: 'redirect' | 'modal';
};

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
