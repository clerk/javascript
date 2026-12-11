import type { WaitlistProps as ClerkWaitlistProps } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { CardElevationProps } from '../../components/card';

export type WaitlistField = 'emailAddress';

export interface WaitlistValues {
  emailAddress: string;
}

export type WaitlistStep = 'form' | 'joined';

export type WaitlistModel =
  | { status: 'loading' }
  | {
      status: 'ready';
      initialEmailAddress: string;
      renderBranding: boolean;
      onJoinWaitlist: (emailAddress: string) => Promise<void>;
      onSignIn: () => void;
      onRedirect?: () => void;
    };

/** Everything `<Waitlist />` takes: where the user goes after joining, and where the "Sign in" link points. */
export interface WaitlistProps extends CardElevationProps {
  /**
   * Full URL or path to send the user to after they join the waitlist. They see a thank-you message for
   * two seconds first. When unset, the thank-you message stays on screen.
   */
  afterJoinWaitlistUrl?: ClerkWaitlistProps['afterJoinWaitlistUrl'];
  /**
   * Full URL or path of your sign-in page, where the "Sign in" link goes. Defaults to the `signInUrl`
   * you pass to Clerk, then to the one set in your app's settings in the Clerk Dashboard.
   */
  signInUrl?: ClerkWaitlistProps['signInUrl'];
  /** Rendered while Clerk loads. */
  fallback?: ReactNode;
}
