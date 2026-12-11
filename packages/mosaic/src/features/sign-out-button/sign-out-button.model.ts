import { useClerk, useUser } from '@clerk/shared/react';
import type { SignOutOptions } from '@clerk/shared/types';

export type SignOutButtonOptions = {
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
};

export type SignOutButtonModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | { status: 'ready'; onSignOut: () => Promise<unknown> };

export function useSignOutButtonModel({ redirectUrl, sessionId }: SignOutButtonOptions): SignOutButtonModel {
  const clerk = useClerk();
  const { isLoaded, user } = useUser();

  if (!isLoaded) {
    return { status: 'loading' };
  }

  if (!user) {
    return { status: 'hidden' };
  }

  return { status: 'ready', onSignOut: () => clerk.signOut({ redirectUrl, sessionId }) };
}
