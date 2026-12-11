import type { GoogleOneTapProps as ClerkGoogleOneTapProps } from '@clerk/shared/types';

/** Everything `<GoogleOneTap />` takes: how Google shows the prompt, and where the user lands after it. */
export type GoogleOneTapProps = Omit<
  ClerkGoogleOneTapProps,
  'appearance' | 'signInForceRedirectUrl' | 'signUpForceRedirectUrl'
> & {
  /**
   * Full URL or path to send the user to after they sign in with One Tap. When neither this nor
   * Clerk's options set one, the user stays on the current page.
   */
  signInForceRedirectUrl?: ClerkGoogleOneTapProps['signInForceRedirectUrl'];
  /**
   * Full URL or path to send the user to after they sign up with One Tap. When neither this nor
   * Clerk's options set one, the user stays on the current page.
   */
  signUpForceRedirectUrl?: ClerkGoogleOneTapProps['signUpForceRedirectUrl'];
};
