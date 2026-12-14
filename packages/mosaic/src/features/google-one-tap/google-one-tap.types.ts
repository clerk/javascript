import type { GoogleOneTapProps as ClerkGoogleOneTapProps } from '@clerk/shared/types';

export type GoogleOneTapProps = Omit<
  ClerkGoogleOneTapProps,
  'appearance' | 'signInForceRedirectUrl' | 'signUpForceRedirectUrl'
> & {
  /**
   * Full URL or path to navigate to after the user signs in with One Tap. When neither this nor
   * Clerk's options set one, the user stays on the current page.
   */
  signInForceRedirectUrl?: ClerkGoogleOneTapProps['signInForceRedirectUrl'];
  /**
   * Full URL or path to navigate to after the user signs up with One Tap. When neither this nor
   * Clerk's options set one, the user stays on the current page.
   */
  signUpForceRedirectUrl?: ClerkGoogleOneTapProps['signUpForceRedirectUrl'];
};
