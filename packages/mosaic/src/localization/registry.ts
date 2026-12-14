import { confirmationMessages } from '../blocks/confirm/confirm-shell.messages';
import { actionBarMessages } from '../components/action-bar/action-bar.messages';
import { avatarGroupMessages } from '../components/avatar-group/avatar-group.messages';
import { brandingMessages } from '../components/branding/branding.messages';
import { submitButtonMessages } from '../components/button/submit-button.messages';
import { chartMessages } from '../components/chart/chart.messages';
import { comboboxMessages } from '../components/combobox/combobox.messages';
import { copyButtonMessages } from '../components/copy-button/copy-button.messages';
import { dialogMessages } from '../components/dialog/dialog.messages';
import { formMessages } from '../components/form/form.messages';
import { paginationMessages } from '../components/pagination/pagination.messages';
import { phoneInputMessages } from '../components/phone-input/phone-input.messages';
import { profileMessages } from '../components/profile/profile.messages';
import { providerButtonMessages } from '../components/provider-button/provider-button.messages';
import { stepperMessages } from '../components/stepper/stepper.messages';
import { tagInputMessages } from '../components/tag-input/tag-input.messages';
import { toastMessages } from '../components/toast/toast.messages';
import { apiKeysTableMessages } from '../features/api-keys/api-keys-table.messages';
import { createOrganizationMessages } from '../features/create-organization/create-organization.messages';
import { inviteMembersButtonMessages } from '../features/invite-members-button/invite-members-button.messages';
import { oauthConsentMessages } from '../features/oauth-consent/oauth-consent.messages';
import { oauthDeviceVerificationMessages } from '../features/oauth-device-verification/oauth-device-verification.messages';
import { organizationListMessages } from '../features/organization-list/organization-list.messages';
import { organizationProfileMessages } from '../features/organization-profile/organization-profile.messages';
import { organizationProfileDangerSectionMessages } from '../features/organization-profile/organization-profile-danger-section/organization-profile-danger-section.messages';
import { invitationsTableTabMessages } from '../features/organization-profile/organization-profile-members-panel/invitations-table-tab.messages';
import { membersTableTabMessages } from '../features/organization-profile/organization-profile-members-panel/members-table-tab.messages';
import { organizationProfileInviteMembersMessages } from '../features/organization-profile/organization-profile-members-panel/organization-profile-invite-members.messages';
import { requestsTableTabMessages } from '../features/organization-profile/organization-profile-members-panel/requests-table-tab.messages';
import { organizationProfileProfileSectionMessages } from '../features/organization-profile/organization-profile-profile-section/organization-profile-profile-section.messages';
import { organizationProfileSecurityPanelMessages } from '../features/organization-profile/organization-profile-security-panel/organization-profile-security-panel.messages';
import { organizationSwitcherMessages } from '../features/organization-switcher/organization-switcher.messages';
import { reverificationMessages } from '../features/reverification/reverification.messages';
import { signInMessages } from '../features/sign-in/sign-in.messages';
import { signInButtonMessages } from '../features/sign-in-button/sign-in-button.messages';
import { signInWithMetamaskButtonMessages } from '../features/sign-in-with-metamask-button/sign-in-with-metamask-button.messages';
import { signOutButtonMessages } from '../features/sign-out-button/sign-out-button.messages';
import { signUpMessages } from '../features/sign-up/sign-up.messages';
import { signUpButtonMessages } from '../features/sign-up-button/sign-up-button.messages';
import { taskChooseOrganizationMessages } from '../features/task-choose-organization/task-choose-organization.messages';
import { taskResetPasswordMessages } from '../features/task-reset-password/task-reset-password.messages';
import { taskSetupMfaMessages } from '../features/task-setup-mfa/task-setup-mfa.messages';
import { userButtonMessages } from '../features/user-button/user-button.messages';
import { userProfileMessages } from '../features/user-profile/user-profile.messages';
import { userProfileActiveDevicesMessages } from '../features/user-profile/user-profile-active-devices-section/user-profile-active-devices.messages';
import { billingHistoryMessages } from '../features/user-profile/user-profile-billing-history-section/user-profile-billing-history-section.messages';
import { userProfileConnectedAccountsMessages } from '../features/user-profile/user-profile-connected-accounts-section/user-profile-connected-accounts-section.messages';
import { userProfileContactMessages } from '../features/user-profile/user-profile-contact.messages';
import { userProfileDangerSectionMessages } from '../features/user-profile/user-profile-danger-section/user-profile-danger-section.messages';
import { userProfileAddEmailMessages } from '../features/user-profile/user-profile-email-section/user-profile-add-email.messages';
import { userProfileEmailSectionMessages } from '../features/user-profile/user-profile-email-section/user-profile-email-section.messages';
import { userProfileEnterpriseAccountsMessages } from '../features/user-profile/user-profile-enterprise-accounts-section/user-profile-enterprise-accounts-section.messages';
import { userProfileAddAuthenticatorMessages } from '../features/user-profile/user-profile-mfa-section/user-profile-add-authenticator.messages';
import { userProfileAddSmsMessages } from '../features/user-profile/user-profile-mfa-section/user-profile-add-sms.messages';
import { userProfileAuthenticatorSetupMessages } from '../features/user-profile/user-profile-mfa-section/user-profile-authenticator-setup.messages';
import { userProfileBackupCodesMessages } from '../features/user-profile/user-profile-mfa-section/user-profile-backup-codes.messages';
import { userProfileMfaMessages } from '../features/user-profile/user-profile-mfa-section/user-profile-mfa-section.messages';
import { userProfilePasskeysMessages } from '../features/user-profile/user-profile-passkeys-section/user-profile-passkeys-section.messages';
import { userProfilePasswordSectionMessages } from '../features/user-profile/user-profile-password-section/user-profile-password-section.messages';
import { paymentMethodsMessages } from '../features/user-profile/user-profile-payment-methods-section/user-profile-payment-methods-section.messages';
import { userProfileAddPhoneMessages } from '../features/user-profile/user-profile-phone-section/user-profile-add-phone.messages';
import { userProfilePhoneSectionMessages } from '../features/user-profile/user-profile-phone-section/user-profile-phone-section.messages';
import { userProfileProfileSectionMessages } from '../features/user-profile/user-profile-profile-section/user-profile-profile-section.messages';
import { subscriptionMessages } from '../features/user-profile/user-profile-subscription-section/user-profile-subscription-section.messages';
import { userProfileWeb3WalletsMessages } from '../features/user-profile/user-profile-web3-wallets-section/user-profile-web3-wallets.messages';
import { waitlistMessages } from '../features/waitlist/waitlist.messages';
import { errorMessages } from './errors.messages';
import { roleMessages } from './roles.messages';

export const mosaicMessages = {
  toast: toastMessages,
  combobox: comboboxMessages,
  tagInput: tagInputMessages,
  dialog: dialogMessages,
  confirmation: confirmationMessages,
  avatarGroup: avatarGroupMessages,
  phoneInput: phoneInputMessages,
  providerButton: providerButtonMessages,
  submitButton: submitButtonMessages,
  stepper: stepperMessages,
  pagination: paginationMessages,
  copyButton: copyButtonMessages,
  actionBar: actionBarMessages,
  branding: brandingMessages,
  userButton: userButtonMessages,
  organizationSwitcher: organizationSwitcherMessages,
  userProfile: {
    ...userProfileMessages,
    billingHistory: billingHistoryMessages,
    paymentMethods: paymentMethodsMessages,
    subscription: subscriptionMessages,
    profile: userProfileProfileSectionMessages,
    contact: userProfileContactMessages,
    email: { ...userProfileEmailSectionMessages, addDialog: userProfileAddEmailMessages },
    phone: { ...userProfilePhoneSectionMessages, addDialog: userProfileAddPhoneMessages },
    connectedAccounts: userProfileConnectedAccountsMessages,
    enterpriseAccounts: userProfileEnterpriseAccountsMessages,
    web3Wallets: userProfileWeb3WalletsMessages,
    password: userProfilePasswordSectionMessages,
    passkeys: userProfilePasskeysMessages,
    mfa: {
      ...userProfileMfaMessages,
      addSms: userProfileAddSmsMessages,
      addAuthenticator: userProfileAddAuthenticatorMessages,
      authenticatorSetup: userProfileAuthenticatorSetupMessages,
      backupCodes: userProfileBackupCodesMessages,
    },
    activeDevices: userProfileActiveDevicesMessages,
    danger: userProfileDangerSectionMessages,
  },
  organizationProfile: {
    ...organizationProfileMessages,
    profile: organizationProfileProfileSectionMessages,
    members: {
      list: membersTableTabMessages,
      invitations: invitationsTableTabMessages,
      requests: requestsTableTabMessages,
      invite: organizationProfileInviteMembersMessages,
    },
    danger: organizationProfileDangerSectionMessages,
    security: organizationProfileSecurityPanelMessages,
  },
  inviteMembersButton: inviteMembersButtonMessages,
  apiKeys: apiKeysTableMessages,
  createOrganization: createOrganizationMessages,
  organizationList: organizationListMessages,
  taskChooseOrganization: taskChooseOrganizationMessages,
  reverification: reverificationMessages,
  profile: profileMessages,
  form: formMessages,
  chart: chartMessages,
  errors: errorMessages,
  roles: roleMessages,
  oauthConsent: oauthConsentMessages,
  oauthDeviceVerification: oauthDeviceVerificationMessages,
  waitlist: waitlistMessages,
  signIn: signInMessages,
  taskSetupMfa: taskSetupMfaMessages,
  taskResetPassword: taskResetPasswordMessages,
  signInButton: signInButtonMessages,
  signInWithMetamaskButton: signInWithMetamaskButtonMessages,
  signUpButton: signUpButtonMessages,
  signUp: signUpMessages,
  signOutButton: signOutButtonMessages,
};

export type MosaicMessages = typeof mosaicMessages;
