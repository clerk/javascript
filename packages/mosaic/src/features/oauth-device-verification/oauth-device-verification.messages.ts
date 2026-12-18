export const oauthDeviceVerificationMessages = {
  entry: {
    title: 'Verify a device',
    description: 'Enter the code shown on the device or app you want to authorize.',
    codeLabel: 'Device code',
    submit: 'Continue',
    submitting: 'Checking the code',
    invalidCode: 'Enter a valid 8-character code.',
    unknownCode: "We couldn't find that code. Check it and try again.",
  },
  confirmation: {
    title: 'Allow {oauthApplicationName} to access your account?',
    description: 'Confirm this request for {identifier}',
    organizationLabel: 'Grant access for:',
    scopeListTitle: 'This will allow {oauthApplicationName} access to:',
    privateMetadata: 'Your private metadata set by {applicationName}, which may include sensitive information',
    warning: 'Only approve this request if you started it on your other device.',
    offlineAccessNotice: "You'll stay signed in until you sign out or revoke access.",
    approve: 'Approve',
    approving: 'Approving the request',
    deny: 'Deny',
    denying: 'Denying the request',
  },
  outcome: {
    approved: {
      title: 'Device approved',
      description: 'You approved this request. Return to your device to continue.',
    },
    alreadyApproved: { title: "You've approved this", description: 'Return to your device to continue.' },
    denied: { title: 'Access denied', description: 'You denied this request. Return to your device.' },
    alreadyDenied: {
      title: 'This request was denied',
      description: 'Start over on your device if you want to try again.',
    },
    consumed: {
      title: 'This code has already been used',
      description: 'Your device is authorized. You can close this window.',
    },
    alreadyDecided: {
      title: 'This request was already completed',
      description: 'It was decided elsewhere. Return to your device.',
    },
    expired: { title: 'This code expired', description: 'Start over on your device.' },
    rateLimited: { title: 'Too many attempts', description: 'Wait before trying another code.' },
    error: { title: 'We could not verify this code', description: 'Check your connection and try again.' },
  },
  tryAnotherCode: 'Enter another code',
} as const;
