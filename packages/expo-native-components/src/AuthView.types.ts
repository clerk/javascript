import type { ReactElement } from 'react';

import type { EmbeddedNavigationProps } from './EmbeddedNavigation.types';

/**
 * Authentication mode that determines which flows are available to the user.
 *
 * - `'signInOrUp'` - Allows users to choose between signing in or creating a new account (default)
 * - `'signIn'` - Restricts to sign-in flows only
 * - `'signUp'` - Restricts to sign-up flows only
 */
export type AuthViewMode = 'signIn' | 'signUp' | 'signInOrUp';

/**
 * Email strategy for sign-in and sign-up email verification.
 *
 * - `'email_code'` - A one-time code sent by email
 * - `'email_link'` - A link sent by email
 */
export type AuthViewEmailStrategy = 'email_code' | 'email_link';

/**
 * Props for the AuthView component.
 *
 * AuthView renders a native authentication UI inline (fills parent container).
 * Use `useAuth()`, `useUser()`, or `useSession()` to react to authentication
 * state changes.
 */
export interface AuthViewProps extends EmbeddedNavigationProps {
  /**
   * Replaces the dashboard-configured logo with custom React Native content.
   *
   * The native authentication UI does not apply sizing, spacing, or accessibility
   * attributes to this content. The provided element must define its own layout
   * and accessibility behavior.
   */
  logo?: ReactElement;

  /**
   * Authentication mode that determines which flows are available.
   *
   * - `'signInOrUp'` - Users can choose between signing in or creating an account
   * - `'signIn'` - Only sign-in flows are available
   * - `'signUp'` - Only sign-up flows are available
   *
   * @default 'signInOrUp'
   */
  mode?: AuthViewMode;

  /**
   * Whether the authentication view can be dismissed by the user.
   *
   * When `true`, a dismiss button appears in the navigation bar.
   *
   * When `false`, the user must complete authentication to close the view.
   * Use this for flows where authentication is required to proceed.
   *
   * @default true
   */
  isDismissible?: boolean;

  /**
   * Preferred email strategy for sign-in and sign-up email verification.
   *
   * For sign-in, it applies only when sign-in would start on an email strategy
   * and the preferred strategy is available for the same email address. A
   * passkey or password first factor is not replaced. When omitted, a sign-in
   * starting on an email strategy uses the email link when both are available.
   *
   * For sign-up, it applies when the instance enables the preferred strategy
   * for email verification. A verification already in progress keeps its
   * current strategy. When omitted, sign-up uses the email link when available.
   */
  preferredEmailStrategy?: AuthViewEmailStrategy;

  /**
   * Whether `AuthView` remembers the sign-in identifier (such as an email address or
   * phone number) between launches and prefills it on the sign-in screen.
   *
   * Set to `false` on shared devices so the next person does not see the previous
   * user's identifier. Turning it off also clears any identifier stored by an
   * earlier launch, and identifiers typed while it is off are kept in memory only.
   *
   * @default true
   */
  persistIdentifiers?: boolean;

  /**
   * Metadata to attach to the user when this `AuthView` creates a sign-up, including a sign-in
   * that transfers to a sign-up. Sign-ins to an existing account don't send it.
   *
   * It is stored as the new user's `unsafeMetadata`, so it is part of the `user.created` webhook.
   * Values must be JSON: strings, numbers, booleans, `null`, arrays and objects.
   */
  unsafeMetadata?: Record<string, unknown>;

  /**
   * Maximum height of the Clerk application logo, in density-independent pixels.
   *
   * @default 44
   */
  logoMaxHeight?: number;

  /**
   * Turns on [Restore Credentials](https://developer.android.com/identity/sign-in/restore-credentials)
   * so users stay signed in when they move to a new Android device. Android only and opt-in;
   * ignored on iOS.
   *
   * When `true`, on the first launch after the app is installed or restored onto a device, a
   * signed-out `AuthView` in `signIn` or `signInOrUp` mode tries to sign in silently with the restore
   * credential that Android device setup transferred from the user's old device, and falls back to
   * the usual sign-in UI if there is none. Later launches don't try again, so a user whose session
   * ended is not signed back in silently.
   *
   * After a sign-in or sign-up, `AuthView` creates a restore credential for the signed-in user in
   * the background, replacing the one this device created for that user before. A device holds one
   * restore credential, which belongs to the user who most recently signed in. Restore credentials
   * are passkeys named "Android restore key".
   *
   * On Android, whether or not this prop is set, the device's restore credential is deleted when a
   * signed-in user leaves the device: they sign out from JavaScript or native code, their session is
   * revoked, or it times out from inactivity. A session that reaches its maximum lifetime keeps the
   * credential, so the user can still be restored on a new device. Deletion is best effort: if
   * Android fails to delete the credential, the failure is logged and not retried.
   *
   * Requires passkeys to be enabled as a first factor for your Clerk instance.
   *
   * @default false
   */
  enableRestoreCredentials?: boolean;

  /**
   * Called when the native authentication view requests dismissal.
   *
   * This fires when the user dismisses the view, or when the native auth flow
   * finishes and the app-owned presentation should close.
   */
  onDismiss?: () => void;
}
