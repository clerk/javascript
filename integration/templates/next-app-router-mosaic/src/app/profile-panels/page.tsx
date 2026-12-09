import {
  OrganizationProfileAPIKeysPanel,
  OrganizationProfileGeneralPanel,
  OrganizationProfileMembersPanel,
  OrganizationProfileSecurityPanel,
  UIProvider,
  UserProfileAPIKeysPanel,
  UserProfileProfilePanel,
  UserProfileSecurityPanel,
} from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <UserProfileProfilePanel />
      <UserProfileSecurityPanel />
      <UserProfileAPIKeysPanel />
      <OrganizationProfileGeneralPanel />
      <OrganizationProfileMembersPanel />
      <OrganizationProfileSecurityPanel />
      <OrganizationProfileAPIKeysPanel />
    </UIProvider>
  );
}
