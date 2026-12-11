import type { ReactNode } from 'react';

import { UserProfileConnectedAccountsSection } from './user-profile-connected-accounts-section/user-profile-connected-accounts-section';
import { UserProfileDangerSection } from './user-profile-danger-section/user-profile-danger-section';
import { UserProfileEmailSection } from './user-profile-email-section/user-profile-email-section';
import { UserProfileEnterpriseAccountsSection } from './user-profile-enterprise-accounts-section/user-profile-enterprise-accounts-section';
import { UserProfilePhoneSection } from './user-profile-phone-section/user-profile-phone-section';
import { UserProfileProfilePanelView } from './user-profile-profile-panel.view';
import { UserProfileProfileSection } from './user-profile-profile-section/user-profile-profile-section';
import { useUserProfileUserModel } from './user-profile-user.model';
import { UserProfileWeb3WalletsSection } from './user-profile-web3-wallets-section/user-profile-web3-wallets-section';

/** Everything `<UserProfileProfilePanel />` takes. */
export interface UserProfileProfilePanelProps {
  /**
   * The sections to render, in order, in place of the default ones: profile, email addresses, phone
   * numbers, connected accounts, enterprise accounts, Web3 wallets and the danger zone.
   */
  children?: ReactNode;
}

/**
 * The Account page of `<UserProfile />` on its own: a titled panel with the profile, email, phone, connected
 * accounts, enterprise accounts, Web3 wallets and danger sections. Pass sections as `children` to choose which
 * ones it shows and in what order. Each section reads the user from Clerk and hides itself when the instance turns
 * its feature off. The panel renders nothing when nobody is signed in.
 *
 * @example
 * ```tsx
 * <UserProfileProfilePanel />
 * ```
 *
 * @example
 * ```tsx
 * <UserProfileProfilePanel>
 *   <UserProfileProfileSection />
 *   <UserProfileEmailSection />
 * </UserProfileProfilePanel>
 * ```
 */
export function UserProfileProfilePanel({ children }: UserProfileProfilePanelProps) {
  const model = useUserProfileUserModel();
  if (model.status === 'hidden') {
    return null;
  }
  return (
    <UserProfileProfilePanelView>
      {children ?? (
        <>
          <UserProfileProfileSection />
          <UserProfileEmailSection />
          <UserProfilePhoneSection />
          <UserProfileConnectedAccountsSection />
          <UserProfileEnterpriseAccountsSection />
          <UserProfileWeb3WalletsSection />
          <UserProfileDangerSection />
        </>
      )}
    </UserProfileProfilePanelView>
  );
}
