import { describe, expect, it } from 'vitest';

import type { AuthSessionPhase } from '../../auth-flow/auth-flow.types';
import { signInArrival } from '../sign-in.arrival';

describe('signInArrival', () => {
  it.each<[string, AuthSessionPhase<never>['type'], boolean, 'visit' | 'leave']>([
    ['visits with no session', 'none', true, 'visit'],
    ['leaves when signed in, in single-session mode', 'active', true, 'leave'],
    ['visits to add an account when signed in, in multi-session mode', 'active', false, 'visit'],
    ['visits while a session is activating', 'activating', true, 'visit'],
  ])('%s', (_name, session, isSingleSession, intent) => {
    expect(signInArrival({ session: { type: session } as AuthSessionPhase<never>, isSingleSession })).toEqual({
      intent,
      sessionOnArrival: session,
    });
  });
});
