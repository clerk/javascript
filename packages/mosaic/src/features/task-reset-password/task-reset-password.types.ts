import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { FieldFeedback } from '../../components/form';
import type { ReverificationController } from '../reverification';
import type { UserProfileEditPasswordValue } from '../user-profile/user-profile-password-section/user-profile-password-section.types';

export interface TaskResetPasswordValues {
  newPassword: string;
  confirmPassword: string;
  signOutOfOtherSessions: boolean;
}

export type TaskResetPasswordValue = Pick<UserProfileEditPasswordValue, 'newPassword' | 'signOutOfOtherSessions'>;

export type TaskResetPasswordStep = 'reset' | 'verify';

export type TaskResetPasswordModel =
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
      identifier?: string;
      validatePassword: (password: string) => Promise<FieldFeedback | undefined>;
      resetPassword: (value: TaskResetPasswordValue) => Promise<void>;
      reverification: ReverificationController;
      onSignOut: () => Promise<void>;
    };
