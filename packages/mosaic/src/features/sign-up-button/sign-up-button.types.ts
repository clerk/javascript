import type { SignUpProps as ClerkSignUpProps } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { ButtonProps } from '../../primitives/button';

/** Everything `<SignUpButton />` takes: where sign-up goes, the element it renders, and what stands in while Clerk loads. */
export interface SignUpButtonProps
  extends
    Pick<
      ClerkSignUpProps,
      | 'forceRedirectUrl'
      | 'fallbackRedirectUrl'
      | 'signInForceRedirectUrl'
      | 'signInFallbackRedirectUrl'
      | 'initialValues'
    >,
    Omit<ButtonProps, 'ref'> {
  /**
   * Data saved to the new user's `unsafeMetadata` when they sign up. The user can change it later, so
   * don't trust it for anything sensitive. Applies only when `mode` is `'modal'`. With `'redirect'`,
   * pass it to `<SignUp />` on your sign-up page instead.
   */
  unsafeMetadata?: ClerkSignUpProps['unsafeMetadata'];
  /**
   * Whether social sign-up in the modal redirects to the provider or opens it in a popup. Applies only
   * when `mode` is `'modal'`.
   */
  oauthFlow?: ClerkSignUpProps['oauthFlow'];
  /**
   * Whether the button navigates to the sign-up page or opens sign-up in a modal.
   *
   * @default 'redirect'
   */
  mode?: 'redirect' | 'modal';
  /** Rendered while Clerk loads. */
  fallback?: ReactNode;
}
