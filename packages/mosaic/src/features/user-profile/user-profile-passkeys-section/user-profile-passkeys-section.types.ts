import type { ReactNode } from 'react';

import type { FieldFeedback } from '../../../components/form';

export type UserProfilePasskeyNameValidator = (name: string) => FieldFeedback | undefined;

export interface UserProfileRenamePasskeyValues {
  name: string;
}

export interface UserProfilePasskey {
  id: string;
  name: string;
  createdAtLabel?: string;
  lastUsedAtLabel?: string;
}

export interface UserProfilePasskeysSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk loads if nobody is signed in, if passkeys are turned off for your app, or if the user's enterprise connection doesn't allow adding sign-in methods. */
  fallback?: ReactNode;
}
