import { stringToFormattedPhoneString } from '@clerk/shared/phone';

import type { AuthSessionOverride, AuthSessionOverrideFacts } from './auth-flow.types';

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
  isTaskLoaded,
  isSignedOutOnly,
}: AuthSessionOverrideFacts<TaskKey>): AuthSessionOverride<TaskKey> {
  if (isShowingResult) {
    return { type: 'none' };
  }
  if (finalizeStatus === 'running') {
    return { type: 'hold' };
  }
  switch (session.type) {
    case 'none':
      return { type: 'none' };
    case 'activating':
      return finalizeStatus === 'succeeded' ? { type: 'done' } : { type: 'hold' };
    case 'task':
      return finalizeStatus === 'succeeded' && !isTaskLoaded ? { type: 'hold' } : session;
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
