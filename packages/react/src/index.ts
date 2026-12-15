import './polyfills';
import './types/appearance';
// Register React on the global shared modules registry.
// This enables @clerk/ui's shared variant to use the host app's React
// instead of bundling its own copy, reducing overall bundle size.
import '@clerk/ui/register';

export * from './index.shared';
export {
  APIKeys,
  CreateOrganization,
  GoogleOneTap,
  OAuthConsent,
  OAuthDeviceVerification,
  OrganizationList,
  OrganizationProfile,
  OrganizationSwitcher,
  PricingTable,
  SignIn,
  SignUp,
  TaskChooseOrganization,
  TaskResetPassword,
  TaskSetupMFA,
  UserAvatar,
  UserButton,
  UserProfile,
  Waitlist,
} from './components/uiComponents';
export { InviteMembersButton } from './components/InviteMembersButton';
export { SignInButton } from './components/SignInButton';
export { SignInWithMetamaskButton } from './components/SignInWithMetamaskButton';
export { SignOutButton } from './components/SignOutButton';
export { SignUpButton } from './components/SignUpButton';
