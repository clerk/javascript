import type { PhoneNumberResource } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { ReverificationController } from '../../reverification';

export interface UserProfileMfaMethod {
  id: string;
  type: 'sms' | 'authenticator' | 'backup-codes';
  label?: string;
  description?: string;
  isDefault?: boolean;
  canRemove?: boolean;
  canSetDefault?: boolean;
}

export type UserProfileMfaAddableMethod = 'sms' | 'authenticator' | 'backup-codes';

export interface MfaPhone extends Pick<PhoneNumberResource, 'id' | 'phoneNumber'> {
  verified: boolean;
}

export interface MfaEnrollmentResult {
  backupCodes: readonly string[];
}

export type SmsEnrollmentResult =
  | { status: 'needsVerification'; phone: MfaPhone }
  | ({ status: 'complete' } & MfaEnrollmentResult);

export type UserProfileMfaModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | {
      status: 'ready';
      userId: string;
      sessionId: string;
      applicationName: string;
      identifier: string;
      methods: readonly UserProfileMfaMethod[];
      addableMethods: readonly UserProfileMfaAddableMethod[];
      phones: readonly MfaPhone[];
      enrollPhoneNumber?: (phoneNumber: string) => Promise<SmsEnrollmentResult>;
      enrollSms?: (phoneId: string, code?: string) => Promise<SmsEnrollmentResult>;
      resendSms?: (phoneId: string) => Promise<void>;
      createAuthenticator?: () => Promise<{ secret: string; uri: string }>;
      verifyAuthenticator?: (code: string) => Promise<MfaEnrollmentResult>;
      generateBackupCodes?: () => Promise<readonly string[]>;
      remove: (methodId: string) => Promise<void>;
      setDefault?: (phoneId: string) => Promise<void>;
      removeReverification: ReverificationController;
      setDefaultReverification: ReverificationController;
      backupCodesReverification: ReverificationController;
      createPhoneReverification: ReverificationController;
      enrollSmsReverification: ReverificationController;
      authenticatorReverification: ReverificationController;
    };

/** Everything `<UserProfileMFASection />` takes. */
export interface UserProfileMfaSectionProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that your app allows neither SMS codes nor an authenticator app. */
  fallback?: ReactNode;
}
