import type { AuthenticateWithMetamaskParams } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { ButtonProps } from '../../primitives/button';

/** Everything `<SignInWithMetamaskButton />` takes: where to go after, the element it renders, and what stands in while Clerk loads. */
export interface SignInWithMetamaskButtonProps
  extends Pick<AuthenticateWithMetamaskParams, 'redirectUrl'>, Omit<ButtonProps, 'ref'> {
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk answers that MetaMask is not turned on as a
   * sign-in option for your app.
   */
  fallback?: ReactNode;
}
