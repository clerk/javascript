export const taskResetPasswordMessages = {
  title: 'Reset your password',
  description: 'Your account requires a new password before you can continue',
  newPasswordLabel: 'New password',
  confirmPasswordLabel: 'Confirm password',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  signOutOfOtherSessionsLabel: 'Sign out of all other devices',
  submit: 'Reset password',
  pending: 'Resetting password',
  passwordsMatch: 'Passwords match.',
  errors: {
    mismatch: "Passwords don't match.",
  },
  signOut: {
    signedInAs: 'Signed in as {identifier}',
    action: 'Sign out',
  },
} as const;
