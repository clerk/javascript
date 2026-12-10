import {
  OrganizationProfileDangerSection,
  OrganizationProfileProfileSection,
  UIProvider,
  UserProfileActiveDevicesSection,
  UserProfileConnectedAccountsSection,
  UserProfileDangerSection,
  UserProfileEmailSection,
  UserProfileEnterpriseAccountsSection,
  UserProfileMFASection,
  UserProfilePasskeysSection,
  UserProfilePasswordSection,
  UserProfilePhoneSection,
  UserProfileProfileSection,
  UserProfileWeb3WalletsSection,
} from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <UserProfileProfileSection />
      <UserProfileEmailSection />
      <UserProfilePhoneSection />
      <UserProfileConnectedAccountsSection />
      <UserProfileEnterpriseAccountsSection />
      <UserProfileWeb3WalletsSection />
      <UserProfilePasswordSection />
      <UserProfilePasskeysSection />
      <UserProfileMFASection />
      <UserProfileActiveDevicesSection />
      <UserProfileDangerSection />
      <OrganizationProfileProfileSection />
      <OrganizationProfileDangerSection afterLeaveOrganizationUrl='/user-profile' />
    </UIProvider>
  );
}
