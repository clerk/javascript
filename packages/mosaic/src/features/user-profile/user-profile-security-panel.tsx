import type { ReactNode } from 'react';

import { UserProfileActiveDevicesSection } from './user-profile-active-devices-section/user-profile-active-devices-section';
import { UserProfileMfaSection } from './user-profile-mfa-section/user-profile-mfa-section';
import { UserProfilePasskeysSection } from './user-profile-passkeys-section/user-profile-passkeys-section';
import { UserProfilePasswordSection } from './user-profile-password-section/user-profile-password-section';
import { UserProfileSecurityPanelView } from './user-profile-security-panel.view';
import { useUserProfileUserModel } from './user-profile-user.model';

/** Everything `<UserProfileSecurityPanel />` takes. */
export interface UserProfileSecurityPanelProps {
  /**
   * The sections to render, in order, in place of the default ones: password, passkeys, two-step
   * verification and active devices.
   */
  children?: ReactNode;
}

/**
 * The Security page of `<UserProfile />` on its own: a titled panel with the password, passkeys, 2-step
 * verification and active devices sections. Pass sections as `children` to choose which ones it shows and in what
 * order. Each section reads the user from Clerk and hides itself when the instance turns its feature off. The panel
 * renders nothing when nobody is signed in.
 *
 * @example
 * ```tsx
 * <UserProfileSecurityPanel />
 * ```
 *
 * @example
 * ```tsx
 * <UserProfileSecurityPanel>
 *   <UserProfilePasswordSection />
 *   <UserProfileActiveDevicesSection />
 * </UserProfileSecurityPanel>
 * ```
 */
export function UserProfileSecurityPanel({ children }: UserProfileSecurityPanelProps) {
  const model = useUserProfileUserModel();
  if (model.status === 'hidden') {
    return null;
  }
  return (
    <UserProfileSecurityPanelView>
      {children ?? (
        <>
          <UserProfilePasswordSection />
          <UserProfilePasskeysSection />
          <UserProfileMfaSection />
          <UserProfileActiveDevicesSection />
        </>
      )}
    </UserProfileSecurityPanelView>
  );
}
