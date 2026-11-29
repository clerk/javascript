import { lazy } from 'react';

import { fromEntries } from '../utils/fromEntries';
import type { Loadable } from './loadable';
import { createLoadable, gate } from './loadable';

const componentImportPaths = {
  SignIn: () => import(/* webpackChunkName: "signin" */ './../components/SignIn'),
  SignUp: () => import(/* webpackChunkName: "signup" */ './../components/SignUp'),
  UserAvatar: () => import(/* webpackChunkName: "useravatar" */ './../components/UserAvatar'),
  UserButton: () => import(/* webpackChunkName: "userbutton" */ './../components/UserButton'),
  UserProfile: () => import(/* webpackChunkName: "userprofile" */ './../components/UserProfile'),
  CreateOrganization: () => import(/* webpackChunkName: "createorganization" */ './../components/CreateOrganization'),
  OrganizationProfile: () =>
    import(/* webpackChunkName: "organizationprofile" */ './../components/OrganizationProfile'),
  InviteMembers: () => import(/* webpackChunkName: "invitemembers" */ './../components/InviteMembers'),
  OrganizationSwitcher: () =>
    import(/* webpackChunkName: "organizationswitcher" */ './../components/OrganizationSwitcher'),
  OrganizationList: () => import(/* webpackChunkName: "organizationlist" */ './../components/OrganizationList'),
  ImpersonationFab: () => import(/* webpackChunkName: "impersonationfab" */ './../components/ImpersonationFab'),
  GoogleOneTap: () => import(/* webpackChunkName: "onetap" */ './../components/GoogleOneTap'),
  BlankCaptchaModal: () => import(/* webpackChunkName: "blankcaptcha" */ './../components/BlankCaptchaModal'),
  ProtectCheckModal: () => import(/* webpackChunkName: "protectcheck" */ './../components/ProtectCheckModal'),
  UserVerification: () => import(/* webpackChunkName: "userverification" */ './../components/UserVerification'),
  Waitlist: () => import(/* webpackChunkName: "waitlist" */ './../components/Waitlist'),
  KeylessPrompt: () => import(/* webpackChunkName: "keylessPrompt" */ '../components/devPrompts/KeylessPrompt'),
  PricingTable: () => import(/* webpackChunkName: "pricingTable" */ '../components/PricingTable'),
  Checkout: () => import(/* webpackChunkName: "checkout" */ '../components/Checkout'),
  SessionTasks: () => import(/* webpackChunkName: "sessionTasks" */ '../components/SessionTasks'),
  TaskChooseOrganization: () =>
    import(/* webpackChunkName: "taskChooseOrganization" */ '../components/SessionTasks/tasks/TaskChooseOrganization'),
  TaskResetPassword: () =>
    import(/* webpackChunkName: "taskResetPassword" */ '../components/SessionTasks/tasks/TaskResetPassword'),
  TaskSetupMFA: () => import(/* webpackChunkName: "taskSetupMFA" */ '../components/SessionTasks/tasks/TaskSetupMfa'),
  PlanDetails: () => import(/* webpackChunkName: "planDetails" */ '../components/Plans/PlanDetails'),
  SubscriptionDetails: () => import(/* webpackChunkName: "subscriptionDetails" */ '../components/SubscriptionDetails'),
  APIKeys: () => import(/* webpackChunkName: "apiKeys" */ '../components/APIKeys/APIKeys'),
  ConfigureSSO: () => import(/* webpackChunkName: "configureSSO" */ '../components/ConfigureSSO/ConfigureSSO'),
  ConfigureDirectorySync: () =>
    import(
      /* webpackChunkName: "configureDirectorySync" */ '../components/ConfigureDirectorySync/ConfigureDirectorySync'
    ),
  OAuthConsent: () => import(/* webpackChunkName: "oauthConsent" */ '../components/OAuthConsent/OAuthConsent'),
  OAuthDeviceVerification: () =>
    import(
      /* webpackChunkName: "oauthDeviceVerification" */ '../components/OAuthDeviceVerification/OAuthDeviceVerification'
    ),
  EnableOrganizationsPrompt: () =>
    import(/* webpackChunkName: "enableOrganizationsPrompt" */ '../components/devPrompts/EnableOrganizationsPrompt'),
} as const;

type ComponentModules = {
  [Name in keyof typeof componentImportPaths]: Loadable<Awaited<ReturnType<(typeof componentImportPaths)[Name]>>>;
};

const componentModules: ComponentModules = fromEntries(
  Object.entries(componentImportPaths).map(([name, loader]) => [name, createLoadable<unknown>(name, loader)]),
);

export const SignIn = gate(componentModules.SignIn, module => module.SignIn);

export const SignInModal = gate(componentModules.SignIn, module => module.SignInModal);
export const GoogleOneTap = gate(componentModules.GoogleOneTap, module => module.OneTap);

export const UserVerification = gate(componentModules.UserVerification, module => module.UserVerification);

export const UserVerificationModal = gate(componentModules.UserVerification, module => module.UserVerificationModal);

export const EnableOrganizationsPrompt = gate(
  componentModules.EnableOrganizationsPrompt,
  module => module.EnableOrganizationsPrompt,
);

export const SignUp = gate(componentModules.SignUp, module => module.SignUp);

export const SignUpModal = gate(componentModules.SignUp, module => module.SignUpModal);

export const UserAvatar = gate(componentModules.UserAvatar, module => module.UserAvatar);

export const UserButton = gate(componentModules.UserButton, module => module.UserButton);

export const UserProfile = gate(componentModules.UserProfile, module => module.UserProfile);

export const UserProfileModal = gate(componentModules.UserProfile, module => module.UserProfileModal);

export const CreateOrganization = gate(componentModules.CreateOrganization, module => module.CreateOrganization);

export const CreateOrganizationModal = gate(
  componentModules.CreateOrganization,
  module => module.CreateOrganizationModal,
);

export const OrganizationProfile = gate(componentModules.OrganizationProfile, module => module.OrganizationProfile);

export const OrganizationProfileModal = gate(
  componentModules.OrganizationProfile,
  module => module.OrganizationProfileModal,
);

export const InviteMembersModal = gate(componentModules.InviteMembers, module => module.InviteMembersModal);

export const OrganizationSwitcher = gate(componentModules.OrganizationSwitcher, module => module.OrganizationSwitcher);

export const OrganizationList = gate(componentModules.OrganizationList, module => module.OrganizationList);

export const Waitlist = gate(componentModules.Waitlist, module => module.Waitlist);

export const WaitlistModal = gate(componentModules.Waitlist, module => module.WaitlistModal);

export const BlankCaptchaModal = gate(componentModules.BlankCaptchaModal, module => module.BlankCaptchaModal);

export const ProtectCheckModal = gate(componentModules.ProtectCheckModal, module => module.ProtectCheckModal);

export const ImpersonationFab = gate(componentModules.ImpersonationFab, module => module.ImpersonationFab);
export const KeylessPrompt = gate(componentModules.KeylessPrompt, module => module.KeylessPrompt);

export const PricingTable = gate(componentModules.PricingTable, module => module.PricingTable);

export const APIKeys = gate(componentModules.APIKeys, module => module.APIKeys);

export const ConfigureSSO = gate(componentModules.ConfigureSSO, module => module.ConfigureSSO);

export const ConfigureDirectorySync = gate(
  componentModules.ConfigureDirectorySync,
  module => module.ConfigureDirectorySync,
);

export const Checkout = gate(componentModules.Checkout, module => module.Checkout);

export const TaskChooseOrganization = gate(
  componentModules.TaskChooseOrganization,
  module => module.TaskChooseOrganization,
);

export const TaskResetPassword = gate(componentModules.TaskResetPassword, module => module.TaskResetPassword);

export const TaskSetupMFA = gate(componentModules.TaskSetupMFA, module => module.TaskSetupMFA);

export const PlanDetails = gate(componentModules.PlanDetails, module => module.PlanDetails);

export const SubscriptionDetails = gate(componentModules.SubscriptionDetails, module => module.SubscriptionDetails);

export const OAuthConsent = gate(componentModules.OAuthConsent, module => module.OAuthConsent);

export const OAuthDeviceVerification = gate(
  componentModules.OAuthDeviceVerification,
  module => module.OAuthDeviceVerification,
);

export const SessionTasks = lazy(() =>
  componentModules.SessionTasks.load().then(module => ({ default: module.SessionTasks })),
);

export const preloadComponent = async (component: unknown) => {
  return componentModules[component as keyof typeof componentModules]?.load();
};

export const ClerkComponents = {
  SignIn,
  SignUp,
  UserAvatar,
  UserButton,
  UserProfile,
  UserVerification,
  EnableOrganizationsPrompt,
  OrganizationSwitcher,
  OrganizationList,
  OrganizationProfile,
  CreateOrganization,
  SignInModal,
  SignUpModal,
  UserProfileModal,
  OrganizationProfileModal,
  InviteMembersModal,
  CreateOrganizationModal,
  UserVerificationModal,
  GoogleOneTap,
  Waitlist,
  WaitlistModal,
  BlankCaptchaModal,
  ProtectCheckModal,
  PricingTable,
  Checkout,
  PlanDetails,
  APIKeys,
  ConfigureSSO,
  ConfigureDirectorySync,
  OAuthConsent,
  OAuthDeviceVerification,
  SubscriptionDetails,
  TaskChooseOrganization,
  TaskResetPassword,
  TaskSetupMFA,
};

export type ClerkComponentName = keyof typeof ClerkComponents;

export type ModalModuleName =
  | 'SignInModal'
  | 'SignUpModal'
  | 'UserProfileModal'
  | 'UserVerificationModal'
  | 'OrganizationProfileModal'
  | 'InviteMembersModal'
  | 'CreateOrganizationModal'
  | 'WaitlistModal'
  | 'BlankCaptchaModal'
  | 'ProtectCheckModal';

export const modalModules: { [Name in ModalModuleName]: Loadable<Record<Name, unknown>> } = {
  SignInModal: componentModules.SignIn,
  SignUpModal: componentModules.SignUp,
  UserProfileModal: componentModules.UserProfile,
  UserVerificationModal: componentModules.UserVerification,
  OrganizationProfileModal: componentModules.OrganizationProfile,
  InviteMembersModal: componentModules.InviteMembers,
  CreateOrganizationModal: componentModules.CreateOrganization,
  WaitlistModal: componentModules.Waitlist,
  BlankCaptchaModal: componentModules.BlankCaptchaModal,
  ProtectCheckModal: componentModules.ProtectCheckModal,
};

export const modalCompanionModules: Partial<Record<ModalModuleName, Loadable<unknown>[]>> = {
  SignInModal: [componentModules.SignUp, componentModules.Waitlist],
  SignUpModal: [componentModules.SignIn, componentModules.Waitlist],
  WaitlistModal: [componentModules.SignIn],
};

export type DrawerModuleName = 'Checkout' | 'PlanDetails' | 'SubscriptionDetails';

export const drawerModules: { [Name in DrawerModuleName]: Loadable<Record<Name, unknown>> } = {
  Checkout: componentModules.Checkout,
  PlanDetails: componentModules.PlanDetails,
  SubscriptionDetails: componentModules.SubscriptionDetails,
};
