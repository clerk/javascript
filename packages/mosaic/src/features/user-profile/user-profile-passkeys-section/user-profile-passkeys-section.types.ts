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

/** Everything `<UserProfilePasskeysSection />` takes. */
export interface UserProfilePasskeysSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that the user can't use passkeys. */
  fallback?: ReactNode;
}
