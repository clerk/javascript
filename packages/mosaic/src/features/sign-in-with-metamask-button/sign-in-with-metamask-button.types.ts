import type { AuthenticateWithMetamaskParams } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { ButtonProps } from '../../primitives/button';

export interface SignInWithMetamaskButtonProps
  extends Pick<AuthenticateWithMetamaskParams, 'redirectUrl'>, Omit<ButtonProps, 'ref'> {
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk loads if MetaMask isn't turned on as a
   * sign-in option for your app.
   */
  fallback?: ReactNode;
}
