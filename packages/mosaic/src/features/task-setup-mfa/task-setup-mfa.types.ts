import type { TaskSetupMFAProps as ClerkTaskSetupMFAProps } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { CardElevationProps } from '../../components/card';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { ReverificationController } from '../reverification';
import type {
  MfaEnrollmentResult,
  MfaPhone,
  SmsEnrollmentResult,
} from '../user-profile/user-profile-mfa-section/user-profile-mfa-section.types';

export type TaskSetupMfaMethod = 'authenticator' | 'sms';

export type TaskSetupMfaStep = 'select' | TaskSetupMfaMethod | 'success' | 'verify';

export interface AuthenticatorSetup {
  secret: string;
  uri: string;
}

export type TaskSetupMfaModel =
  | { status: 'loading' }
  | { status: 'unavailable'; onLeave: () => void }
  | {
      status: 'ready';
      userId: string;
      sessionId: string;
      isOnTask: boolean;
      onLeave: () => void;
      renderBranding: boolean;
      applicationLogo?: ApplicationLogoProps;
      applicationName: string;
      identifier: string;
      methods: readonly TaskSetupMfaMethod[];
      phones: readonly MfaPhone[];
      enrollPhoneNumber?: (phoneNumber: string) => Promise<SmsEnrollmentResult>;
      enrollSms?: (phoneId: string, code?: string) => Promise<SmsEnrollmentResult>;
      resendSms?: (phoneId: string) => Promise<void>;
      createAuthenticator?: () => Promise<AuthenticatorSetup>;
      verifyAuthenticator?: (code: string) => Promise<MfaEnrollmentResult>;
      onComplete: () => Promise<void>;
      onSignOut: () => Promise<void>;
      createPhoneReverification: ReverificationController;
      enrollSmsReverification: ReverificationController;
      authenticatorReverification: ReverificationController;
    };

export interface TaskSetupMFAProps extends CardElevationProps {
  /**
   * Full URL or path to send the user to once their session has no tasks left. If another task is
   * still waiting, the user goes to that task first. Defaults to your app's after-sign-in URL.
   */
  redirectUrlComplete?: ClerkTaskSetupMFAProps['redirectUrlComplete'];
  /** Rendered while Clerk loads. */
  fallback?: ReactNode;
}
