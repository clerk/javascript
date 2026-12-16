import type React from 'react';

const createNativeUnsupportedComponent = (name: string): React.FunctionComponent<Record<string, unknown>> => {
  const NativeUnsupportedComponent = (): never => {
    throw new Error(`<${name} /> is not supported in React Native environments.`);
  };
  NativeUnsupportedComponent.displayName = name;
  return NativeUnsupportedComponent;
};

export const APIKeys = createNativeUnsupportedComponent('APIKeys');
export const CreateOrganization = createNativeUnsupportedComponent('CreateOrganization');
export const GoogleOneTap = createNativeUnsupportedComponent('GoogleOneTap');
export const OAuthConsent = createNativeUnsupportedComponent('OAuthConsent');
export const OAuthDeviceVerification = createNativeUnsupportedComponent('OAuthDeviceVerification');
export const OrganizationList = createNativeUnsupportedComponent('OrganizationList');
export const OrganizationProfile = Object.assign(createNativeUnsupportedComponent('OrganizationProfile'), {
  Page: createNativeUnsupportedComponent('OrganizationProfile.Page'),
  Link: createNativeUnsupportedComponent('OrganizationProfile.Link'),
});
export const OrganizationSwitcher = Object.assign(createNativeUnsupportedComponent('OrganizationSwitcher'), {
  OrganizationProfilePage: createNativeUnsupportedComponent('OrganizationSwitcher.OrganizationProfilePage'),
  OrganizationProfileLink: createNativeUnsupportedComponent('OrganizationSwitcher.OrganizationProfileLink'),
  __experimental_Outlet: createNativeUnsupportedComponent('OrganizationSwitcher.__experimental_Outlet'),
});
export const PricingTable = createNativeUnsupportedComponent('PricingTable');
export const SignIn = createNativeUnsupportedComponent('SignIn');
export const SignUp = createNativeUnsupportedComponent('SignUp');
export const TaskChooseOrganization = createNativeUnsupportedComponent('TaskChooseOrganization');
export const TaskResetPassword = createNativeUnsupportedComponent('TaskResetPassword');
export const TaskSetupMFA = createNativeUnsupportedComponent('TaskSetupMFA');
export const UserAvatar = createNativeUnsupportedComponent('UserAvatar');
export const UserButton = Object.assign(createNativeUnsupportedComponent('UserButton'), {
  UserProfilePage: createNativeUnsupportedComponent('UserButton.UserProfilePage'),
  UserProfileLink: createNativeUnsupportedComponent('UserButton.UserProfileLink'),
  MenuItems: createNativeUnsupportedComponent('UserButton.MenuItems'),
  Action: createNativeUnsupportedComponent('UserButton.Action'),
  Link: createNativeUnsupportedComponent('UserButton.Link'),
  __experimental_Outlet: createNativeUnsupportedComponent('UserButton.__experimental_Outlet'),
});
export const UserProfile = Object.assign(createNativeUnsupportedComponent('UserProfile'), {
  Page: createNativeUnsupportedComponent('UserProfile.Page'),
  Link: createNativeUnsupportedComponent('UserProfile.Link'),
});
export const Waitlist = createNativeUnsupportedComponent('Waitlist');
export const InviteMembersButton = createNativeUnsupportedComponent('InviteMembersButton');
export const SignInButton = createNativeUnsupportedComponent('SignInButton');
export const SignInWithMetamaskButton = createNativeUnsupportedComponent('SignInWithMetamaskButton');
export const SignOutButton = createNativeUnsupportedComponent('SignOutButton');
export const SignUpButton = createNativeUnsupportedComponent('SignUpButton');
