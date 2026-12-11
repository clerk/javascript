import type { SignOutOptions } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { ButtonProps } from '../../primitives/button';

/** Everything `<SignOutButton />` takes: which session to end and where to go after, the element it renders, and what stands in while Clerk loads. */
export interface SignOutButtonProps extends Omit<ButtonProps, 'ref'> {
  /**
   * Full URL or path to navigate to after signing out.
   *
   * @default your app's after-sign-out URL (`afterSignOutUrl`)
   */
  redirectUrl?: SignOutOptions['redirectUrl'];
  /**
   * The session to sign out, leaving the user's other signed-in accounts signed in. Without it, every
   * account signed in on this device is signed out.
   */
  sessionId?: SignOutOptions['sessionId'];
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in. */
  fallback?: ReactNode;
}
