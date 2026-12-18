import { describe, expect, it } from 'vitest';

import type { AuthSessionPhase } from '../../auth-flow/auth-flow.types';
import type { SignInArrival } from '../sign-in.arrival';
import { signInArrival } from '../sign-in.arrival';
import type { SignInRoute, SignInTaskKey } from '../sign-in.routes';
import type { SignInStatus } from '../sign-in.types';

type Session = AuthSessionPhase<SignInTaskKey>['type'];

const phaseOf = (session: Session): AuthSessionPhase<SignInTaskKey> =>
  session === 'task' ? { type: 'task', key: 'choose-organization' } : { type: session };

describe('signInArrival', () => {
  it.each<[string, Session, boolean, SignInRoute, SignInStatus, 'visit' | 'leave']>([
    ['visits with no session', 'none', true, 'start', 'identifier', 'visit'],
    ['leaves when signed in, in single-session mode', 'active', true, 'start', 'identifier', 'leave'],
    ['visits to add an account when signed in, in multi-session mode', 'active', false, 'start', 'identifier', 'visit'],
    ['visits while a session is activating', 'activating', true, 'start', 'identifier', 'visit'],
    ['visits with a task the card shows, in single-session mode', 'task', true, 'start', 'identifier', 'visit'],
    ['visits factor-two with a task the card shows', 'task', false, 'factorTwo', 'identifier', 'visit'],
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
        session: phaseOf(session),
        isSingleSession,
        forwardsSignedInVisitor: false,
        route,
        status,
        isReturnRefused: false,
        isSetActiveRunning: false,
      }),
    ).toEqual({ intent, route, sessionOnArrival: session });
  });

  it.each<[string, Session, boolean, SignInRoute, SignInStatus, boolean, SignInArrival['intent']]>([
    ['settles a return on sso-callback', 'none', true, 'ssoCallback', 'second_factor', false, 'return'],
    ['settles a return with nothing to settle', 'none', true, 'ssoCallback', 'identifier', false, 'return'],
    ['settles a return on start when the provider left an error', 'none', true, 'start', 'identifier', true, 'return'],
    ['settles a new account on start', 'none', true, 'start', 'transfer', true, 'return'],
    [
      'settles a return signed in, in multi-session mode',
      'active',
      false,
      'ssoCallback',
      'identifier',
      false,
      'return',
    ],
    ['visits start with no error', 'none', true, 'start', 'identifier', false, 'visit'],
    ['visits factor-one with an error left on the sign-in', 'none', true, 'factorOne', 'first_factor', true, 'visit'],
    [
      'does not settle a return again while its session is activating',
      'activating',
      true,
      'ssoCallback',
      'complete',
      false,
      'visit',
    ],
    [
      'leaves sso-callback signed in, in single-session mode',
      'active',
      true,
      'ssoCallback',
      'identifier',
      false,
      'leave',
    ],
    [
      'leaves start with an error signed in, in single-session mode',
      'active',
      true,
      'start',
      'identifier',
      true,
      'leave',
    ],
  ])('%s', (_name, session, isSingleSession, route, status, isReturnRefused, intent) => {
    expect(
      signInArrival({
        session: phaseOf(session),
        isSingleSession,
        forwardsSignedInVisitor: false,
        route,
        status,
        isReturnRefused,
        isSetActiveRunning: false,
      }),
    ).toEqual({ intent, route, sessionOnArrival: session });
  });

  it.each<[string, SignInRoute, boolean]>([
    ['sso-callback', 'ssoCallback', false],
    ['start with an error', 'start', true],
  ])('does not settle a return on %s while setActive is running', (_name, route, isReturnRefused) => {
    expect(
      signInArrival({
        session: { type: 'none' },
        isSingleSession: true,
        forwardsSignedInVisitor: false,
        route,
        status: 'complete',
        isReturnRefused,
        isSetActiveRunning: true,
      }),
    ).toEqual({ intent: 'visit', route, sessionOnArrival: 'none' });
  });

  it.each<[string, Session, 'visit' | 'leave']>([
    ['leaves when signed in, in multi-session mode', 'active', 'leave'],
    ['visits with no session', 'none', 'visit'],
    ['visits while a session is activating', 'activating', 'visit'],
  ])('forwarded to the OAuth consent screen, %s', (_name, session, intent) => {
    expect(
      signInArrival({
        session: phaseOf(session),
        isSingleSession: false,
        forwardsSignedInVisitor: true,
        route: 'start',
        status: 'identifier',
        isReturnRefused: false,
        isSetActiveRunning: false,
      }),
    ).toEqual({ intent, route: 'start', sessionOnArrival: session });
  });
});
