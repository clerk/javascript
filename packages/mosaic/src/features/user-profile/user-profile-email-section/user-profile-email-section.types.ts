import type { ReactNode, Ref } from 'react';

import type { AuthEmailLinkStatusValue } from '../../../blocks/auth';
import type { ConfirmController } from '../../../blocks/confirm';
import type { DialogFocusTarget } from '../../../components/dialog';
import type { ReverificationController } from '../../reverification';
import type { UserProfileContactRow, UserProfileEmail, UserProfileEmailVerifier } from '../user-profile-contact.types';
import type { UserProfileAddEmailController } from './user-profile-add-email.controller';

export interface UserProfileEmailSectionViewProps {
  emails: UserProfileContactRow[];
  canAdd: boolean;
  isDisabled: boolean;
  verification: UserProfileAddEmailController;
  error: string | undefined;
  rowRef: Ref<HTMLDivElement>;
  registerTrigger: (id: string) => Ref<HTMLButtonElement>;
  remove?: ConfirmController<UserProfileEmail>;
  finalFocus: DialogFocusTarget;
  verificationFinalFocus: DialogFocusTarget;
  setPrimaryReverification: ReverificationController;
  setPrimaryFinalFocus: DialogFocusTarget;
  onVerify: (id: string) => void;
  onSetPrimary: (id: string) => void;
}

export type UserProfileEmailSectionModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | {
      status: 'ready';
      userId: string;
      emails: UserProfileEmail[];
      username?: string;
      onCreateEmail?: (emailAddress: string) => Promise<UserProfileEmailVerifier>;
      getEmailVerifier: (id: string) => UserProfileEmailVerifier;
      onSetPrimaryEmail: (id: string) => Promise<void>;
      onRemoveEmail?: (id: string) => Promise<void>;
      removeReverification: ReverificationController;
      setPrimaryReverification: ReverificationController;
      createReverification: ReverificationController;
    };

export type ReadyEmailSectionModel = Extract<UserProfileEmailSectionModel, { status: 'ready' }>;

export type UserProfileEmailLinkStatus = Extract<
  AuthEmailLinkStatusValue,
  'signed-in-other-tab' | 'expired' | 'failed' | 'client-mismatch'
>;

export interface UserProfileEmailLinkReturn {
  status: UserProfileEmailLinkStatus | undefined;
  forget: () => void;
}

/** Everything `<UserProfileEmailSection />` takes. */
export interface UserProfileEmailSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that the user has no email addresses and can't add one. */
  fallback?: ReactNode;
}
