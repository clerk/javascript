export const userProfileEmailSectionMessages = {
  label: 'Email',
  empty: 'No email addresses added',
  add: 'Add email',
  verify: 'Verify',
  remove: 'Remove email',
  removeDialog: {
    title: 'Remove email address?',
    description: '{emailAddress} will be removed from your account.',
    verifiedDescription: '{emailAddress} will be removed from your account. You won’t be able to use it to sign in.',
    confirm: 'Remove',
    cancel: 'Cancel',
  },
  linkClientMismatch: 'To verify this email address, open the link on the device and browser where you requested it',
} as const;
