import { stringToFormattedPhoneString } from '@clerk/shared/phone';

import type { AuthFlowFacts, AuthFlowOutcome } from './auth-flow.types';

export function formatPhoneIdentifier(identifier: string): string {
  if (!identifier || identifier.includes('*')) {
    return identifier;
  }
  return stringToFormattedPhoneString(identifier);
}

export function flowOutcome<TaskKey extends string>({
  session,
  entry,
  finish,
  singleSession,
  isTaskReady,
  isSignedOutOnly,
}: AuthFlowFacts<TaskKey>): AuthFlowOutcome<TaskKey> {
  if (finish === 'finishing') {
    return { type: 'hold' };
  }
  switch (session.type) {
    case 'none':
      return { type: 'resource' };
    case 'activating':
      return finish === 'finalized' ? { type: 'done' } : { type: 'hold' };
    case 'task':
      return finish === 'finalized' && !isTaskReady ? { type: 'hold' } : session;
    case 'active':
      if (finish === 'finalized' || entry === 'task') {
        return { type: 'done' };
      }
      if (!singleSession) {
        return { type: 'resource' };
      }
      if (entry === 'active') {
        return { type: 'leave' };
      }
      return isSignedOutOnly ? { type: 'done' } : { type: 'resource' };
  }
}
