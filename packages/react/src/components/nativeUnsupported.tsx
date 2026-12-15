import type React from 'react';

export const createNativeUnsupportedComponent = (name: string): React.FunctionComponent<Record<string, unknown>> => {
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
export const OrganizationProfile = createNativeUnsupportedComponent('OrganizationProfile');
export const OrganizationSwitcher = createNativeUnsupportedComponent('OrganizationSwitcher');
export const PricingTable = createNativeUnsupportedComponent('PricingTable');
export const SignIn = createNativeUnsupportedComponent('SignIn');
export const SignUp = createNativeUnsupportedComponent('SignUp');
export const TaskChooseOrganization = createNativeUnsupportedComponent('TaskChooseOrganization');
export const TaskResetPassword = createNativeUnsupportedComponent('TaskResetPassword');
export const TaskSetupMFA = createNativeUnsupportedComponent('TaskSetupMFA');
export const UserAvatar = createNativeUnsupportedComponent('UserAvatar');
export const UserButton = createNativeUnsupportedComponent('UserButton');
export const UserProfile = createNativeUnsupportedComponent('UserProfile');
export const Waitlist = createNativeUnsupportedComponent('Waitlist');
export const InviteMembersButton = createNativeUnsupportedComponent('InviteMembersButton');
export const SignInButton = createNativeUnsupportedComponent('SignInButton');
export const SignInWithMetamaskButton = createNativeUnsupportedComponent('SignInWithMetamaskButton');
export const SignOutButton = createNativeUnsupportedComponent('SignOutButton');
export const SignUpButton = createNativeUnsupportedComponent('SignUpButton');
