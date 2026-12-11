import type { ReactNode } from 'react';

import type { UserProfileManagedBy } from '../user-profile-managed-by';

export type UserProfileEditPasswordField = 'currentPassword' | 'newPassword' | 'confirmPassword';

export interface UserProfileEditPasswordValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  signOutOfOtherSessions: boolean;
}

export interface UserProfileEditPasswordValue {
  currentPassword?: string;
  newPassword: string;
  signOutOfOtherSessions: boolean;
}

export interface UserProfilePasswordSectionViewProps {
  action?: ReactNode;
  hasPassword?: boolean;
  /** Replaces the edit action with the enterprise provider’s name. */
  managedBy?: UserProfileManagedBy;
}

export type UserProfilePasswordPolicy =
  | { mode: 'set'; requiresCurrentPassword: false }
  | { mode: 'change'; requiresCurrentPassword: boolean };

/** Everything `<UserProfilePasswordSection />` takes. */
export interface UserProfilePasswordSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that your app doesn't use passwords. */
  fallback?: ReactNode;
}
