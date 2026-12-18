import { stringToFormattedPhoneString } from '@clerk/shared/phone';

import type {
  AuthSessionOverride,
  AuthSessionOverrideFacts,
  AuthSessionPhase,
  AuthTaskStatus,
} from './auth-flow.types';

export function formatPhoneIdentifier(identifier: string): string {
  if (!identifier || identifier.includes('*')) {
    return identifier;
  }
  return stringToFormattedPhoneString(identifier);
}

export function sessionOverride<TaskKey extends string>({
  session,
  sessionOnArrival,
  arrivedForResult,
  isShowingResult,
  finalizeStatus,
  isSingleSession,
  task,
  isSignedOutOnly,
}: AuthSessionOverrideFacts<TaskKey>): AuthSessionOverride<TaskKey> {
  if (isShowingResult) {
    return { type: 'none' };
  }
  // An action on the task screen can drop the session from under it: signing out empties it before the browser leaves.
  if (finalizeStatus === 'running' || task === 'busy') {
    return { type: 'hold' };
  }
  switch (session.type) {
    case 'none':
      return { type: 'none' };
    case 'activating':
      return finalizeStatus === 'succeeded' ? { type: 'done' } : { type: 'hold' };
    case 'task':
      return finalizeStatus === 'succeeded' && task === 'loading' ? { type: 'hold' } : session;
    case 'active':
      return activeSessionOverride({
        sessionOnArrival: arrivedForResult ? 'none' : sessionOnArrival,
        finalizeStatus,
        isSingleSession,
        isSignedOutOnly,
      });
  }
}

function activeSessionOverride({
  sessionOnArrival,
  finalizeStatus,
  isSingleSession,
  isSignedOutOnly,
}: Pick<
  AuthSessionOverrideFacts,
  'sessionOnArrival' | 'finalizeStatus' | 'isSingleSession' | 'isSignedOutOnly'
>): AuthSessionOverride<never> {
  if (finalizeStatus === 'succeeded' || sessionOnArrival === 'task') {
    return { type: 'done' };
  }
  if (!isSingleSession) {
    return { type: 'none' };
  }
  if (sessionOnArrival === 'active') {
    return { type: 'leave' };
  }
  return isSignedOutOnly ? { type: 'done' } : { type: 'none' };
}

// The card shows the task the session names. An action on a task, such as signing out, can drop that session while it
// runs, so once the session names no task a busy task still holds the card. A task that hands off to the next one in the
// card holds until the page changes, and the next task's route is that change.
export function hostedTaskStatus<TaskKey extends string>(
  session: AuthSessionPhase<TaskKey>,
  statuses: Record<TaskKey, AuthTaskStatus>,
): AuthTaskStatus {
  if (session.type === 'task') {
    return statuses[session.key];
  }
  return Object.values<AuthTaskStatus>(statuses).includes('busy') ? 'busy' : 'ready';
}
