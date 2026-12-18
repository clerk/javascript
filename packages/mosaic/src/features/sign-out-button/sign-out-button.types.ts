import type { SignOutOptions } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { ButtonProps } from '../../primitives/button';

export interface SignOutButtonProps extends Omit<ButtonProps, 'ref'> {
  /**
   * Full URL or path to navigate to after signing out.
   *
   * @default your app's after-sign-out URL (`afterSignOutUrl`)
   */
  redirectUrl?: SignOutOptions['redirectUrl'];
  /**
   * The session to sign out, leaving the user's other signed-in accounts signed in. Without it, the button
   * signs out every account signed in on this device.
   */
  sessionId?: SignOutOptions['sessionId'];
  /** Rendered while Clerk loads. Nothing renders once Clerk loads if nobody is signed in. */
  fallback?: ReactNode;
}
