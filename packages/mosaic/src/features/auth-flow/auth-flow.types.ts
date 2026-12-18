export interface AuthFlowValues {
  identifier: string;
  emailAddress: string;
  phoneNumber: string;
  password: string;
  code: string;
  backupCode: string;
  firstName: string;
  lastName: string;
  username: string;
  newPassword: string;
  confirmPassword: string;
  signOutOfOtherSessions: boolean;
  legalAccepted: boolean;
}

export interface AuthFlowSubmitEvent {
  preventDefault: () => void;
}

export type AuthSessionPhase<TaskKey extends string = string> =
  | { type: 'none' }
  | { type: 'activating' }
  | { type: 'task'; key: TaskKey }
  | { type: 'active' };

export type AuthFinalizeStatus = 'idle' | 'running' | 'failed' | 'succeeded';

/** The task screen the card embeds: still loading, ready to show, or running an action the visitor started on it, such as signing out. */
export type AuthTaskStatus = 'loading' | 'ready' | 'busy';

export type AuthSessionOverride<TaskKey extends string = string> =
  | { type: 'none' }
  | { type: 'hold' }
  | { type: 'task'; key: TaskKey }
  | { type: 'leave' }
  | { type: 'done' };

export interface AuthSessionOverrideFacts<TaskKey extends string = string> {
  session: AuthSessionPhase<TaskKey>;
  sessionOnArrival: AuthSessionPhase['type'];
  /** The visitor arrived to see the result of something they started elsewhere, such as an email link, not as a visitor who is signed in. */
  arrivedForResult: boolean;
  /** The flow is showing that result, which the session does not override. */
  isShowingResult: boolean;
  finalizeStatus: AuthFinalizeStatus;
  isSingleSession: boolean;
  task: AuthTaskStatus;
  isSignedOutOnly: boolean;
}
