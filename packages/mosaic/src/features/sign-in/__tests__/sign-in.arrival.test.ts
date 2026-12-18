import { describe, expect, it } from 'vitest';

import type { AuthSessionPhase } from '../../auth-flow/auth-flow.types';
import { signInArrival } from '../sign-in.arrival';
import type { SignInRoute } from '../sign-in.routes';
import type { SignInStatus } from '../sign-in.types';

type Session = AuthSessionPhase<never>['type'];

describe('signInArrival', () => {
  it.each<[string, Session, boolean, SignInRoute, SignInStatus, 'visit' | 'leave']>([
    ['visits with no session', 'none', true, 'start', 'identifier', 'visit'],
    ['leaves when signed in, in single-session mode', 'active', true, 'start', 'identifier', 'leave'],
    ['visits to add an account when signed in, in multi-session mode', 'active', false, 'start', 'identifier', 'visit'],
    ['visits while a session is activating', 'activating', true, 'start', 'identifier', 'visit'],
    ['visits factor-one signed in, in multi-session mode', 'active', false, 'factorOne', 'first_factor', 'visit'],
    ['leaves factor-two signed in with no sign-in', 'active', false, 'factorTwo', 'identifier', 'leave'],
    ['leaves factor-two signed in with a first factor pending', 'active', false, 'factorTwo', 'first_factor', 'leave'],
    ['visits factor-two signed in with a finished sign-in', 'active', false, 'factorTwo', 'complete', 'visit'],
    [
      'visits the new-device check signed in with a finished sign-in',
      'active',
      false,
      'clientTrust',
      'complete',
      'visit',
    ],
    ['visits factor-two signed in with a new password pending', 'active', false, 'factorTwo', 'new_password', 'visit'],
    ['leaves the new-device check signed in with no sign-in', 'active', false, 'clientTrust', 'identifier', 'leave'],
    [
      'visits factor-two signed in with a second factor pending',
      'active',
      false,
      'factorTwo',
      'second_factor',
      'visit',
    ],
    [
      'visits factor-two signed in with the new-device check pending',
      'active',
      false,
      'factorTwo',
      'client_trust',
      'visit',
    ],
    ['visits factor-two signed out with no sign-in', 'none', false, 'factorTwo', 'identifier', 'visit'],
    ['visits factor-two while its session is activating', 'activating', false, 'factorTwo', 'complete', 'visit'],
    ['leaves the new password form signed in with no sign-in', 'active', false, 'resetPassword', 'identifier', 'leave'],
    [
      'visits the new password form signed in with a new password pending',
      'active',
      false,
      'resetPassword',
      'new_password',
      'visit',
    ],
    ['visits the new password form signed out with no sign-in', 'none', false, 'resetPassword', 'identifier', 'visit'],
    [
      'visits the new password form signed in with a finished sign-in',
      'active',
      false,
      'resetPassword',
      'complete',
      'visit',
    ],
  ])('%s', (_name, session, isSingleSession, route, status, intent) => {
    expect(
      signInArrival({
        session: { type: session } as AuthSessionPhase<never>,
        isSingleSession,
        forwardsSignedInVisitor: false,
        route,
        status,
      }),
    ).toEqual({ intent, sessionOnArrival: session });
  });

  it.each<[string, Session, 'visit' | 'leave']>([
    ['leaves when signed in, in multi-session mode', 'active', 'leave'],
    ['visits with no session', 'none', 'visit'],
    ['visits while a session is activating', 'activating', 'visit'],
  ])('forwarded to the OAuth consent screen, %s', (_name, session, intent) => {
    expect(
      signInArrival({
        session: { type: session } as AuthSessionPhase<never>,
        isSingleSession: false,
        forwardsSignedInVisitor: true,
        route: 'start',
        status: 'identifier',
      }),
    ).toEqual({ intent, sessionOnArrival: session });
  });
});
