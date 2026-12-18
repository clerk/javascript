import type { TaskResetPasswordProps as ClerkTaskResetPasswordProps } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { CardElevationProps } from '../../components/card';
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
      onSignOut: () => Promise<unknown>;
    };

export interface TaskResetPasswordProps extends CardElevationProps {
  /**
   * Full URL or path to navigate to once the user's session has no tasks left. When the user finishes
   * this task and another one is still waiting, they go to that task first. If the session's current
   * task isn't resetting their password when this renders, it navigates here right away. Defaults to
   * your app's after-sign-in URL.
   */
  redirectUrlComplete?: ClerkTaskResetPasswordProps['redirectUrlComplete'];
  /** Rendered while Clerk loads. */
  fallback?: ReactNode;
}
