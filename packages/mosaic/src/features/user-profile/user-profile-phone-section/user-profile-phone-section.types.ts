import type { ReactNode, Ref } from 'react';

import type { ConfirmController } from '../../../blocks/confirm';
import type { DialogFocusTarget } from '../../../components/dialog';
import type { CountryIso } from '../../../components/phone-input';
import type { ReverificationController } from '../../reverification';
import type { UserProfileContactRow, UserProfilePhone, UserProfilePhoneVerifier } from '../user-profile-contact.types';
import type { UserProfileAddPhoneController } from './user-profile-add-phone.controller';

export interface UserProfilePhoneSectionViewProps {
  phones: UserProfileContactRow[];
  defaultPhoneCountry?: CountryIso;
  canAdd: boolean;
  isDisabled: boolean;
  verification: UserProfileAddPhoneController;
  error: string | undefined;
  rowRef: Ref<HTMLDivElement>;
  registerTrigger: (id: string) => Ref<HTMLButtonElement>;
  remove?: ConfirmController<UserProfilePhone>;
  finalFocus: DialogFocusTarget;
  verificationFinalFocus: DialogFocusTarget;
  setPrimaryReverification: ReverificationController;
  setPrimaryFinalFocus: DialogFocusTarget;
  onVerify: (id: string) => void;
  onSetPrimary: (id: string) => void;
}

export type UserProfilePhoneSectionModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | {
      status: 'ready';
      userId: string;
      phones: UserProfilePhone[];
      defaultPhoneCountry?: CountryIso;
      onCreatePhone?: (phoneNumber: string) => Promise<UserProfilePhoneVerifier>;
      getPhoneVerifier: (id: string) => UserProfilePhoneVerifier;
      onSetPrimaryPhone: (id: string) => Promise<void>;
      onRemovePhone?: (id: string) => Promise<void>;
      removeReverification: ReverificationController;
      setPrimaryReverification: ReverificationController;
      createReverification: ReverificationController;
    };

export type ReadyPhoneSectionModel = Extract<UserProfilePhoneSectionModel, { status: 'ready' }>;

/** Everything `<UserProfilePhoneSection />` takes. */
export interface UserProfilePhoneSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that the user has no phone numbers and can't add one. */
  fallback?: ReactNode;
}
