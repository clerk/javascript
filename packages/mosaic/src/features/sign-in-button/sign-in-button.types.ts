import type { SignInProps as ClerkSignInProps } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { ButtonProps } from '../../primitives/button';

/** Everything `<SignInButton />` takes: where sign-in goes, the element it renders, and what stands in while Clerk loads. */
export interface SignInButtonProps
  extends
    Pick<
      ClerkSignInProps,
      | 'forceRedirectUrl'
      | 'fallbackRedirectUrl'
      | 'signUpForceRedirectUrl'
      | 'signUpFallbackRedirectUrl'
      | 'initialValues'
    >,
    Omit<ButtonProps, 'ref'> {
  /**
   * When set to `true`, the sign-in modal creates an account when the email address or phone number is new. Applies
   * only when `mode` is `'modal'`. With `'redirect'`, your sign-in page's own setting decides.
   */
  withSignUp?: ClerkSignInProps['withSignUp'];
  /**
   * Whether social sign-in in the modal redirects to the provider or opens it in a popup. Applies only
   * when `mode` is `'modal'`.
   */
  oauthFlow?: ClerkSignInProps['oauthFlow'];
  /**
   * Whether the button navigates to the sign-in page or opens sign-in in a modal.
   *
   * @default 'redirect'
   */
  mode?: 'redirect' | 'modal';
  /** Rendered while Clerk loads. */
  fallback?: ReactNode;
}
