import { describe, expect, it } from 'vitest';

import type { AuthSessionOverride } from '../../auth-flow/auth-flow.types';
import type { SignInRoute } from '../sign-in.routes';
import { correctRoute, nextFor } from '../sign-in.routes';
import type { SignInFactorTwoMethod, SignInResult } from '../sign-in.types';

const PASSWORD = { id: 'password', strategy: 'password' } as const;
const EMAIL_CODE = {
  id: 'email_code:idn_1',
  strategy: 'email_code',
  emailAddressId: 'idn_1',
  identifier: 'ada@example.com',
} as const;
const TOTP = { id: 'totp', strategy: 'totp' } as const;
const STAY = { type: 'stay' } as const;

const resultOf = (
  status: SignInResult['status'],
  startingMethod: SignInResult['startingMethod'],
  {
    noMethods = false,
    sessionId = 'sess_1',
    secondFactor = null,
  }: { noMethods?: boolean; sessionId?: string; secondFactor?: SignInFactorTwoMethod | null } = {},
): SignInResult => {
  const factors = {
    startingMethod,
    methods: startingMethod ? [startingMethod] : [],
    noMethods,
    factorTwo: {
      startingMethod: secondFactor,
      methods: secondFactor ? [secondFactor] : [],
      showsNewDeviceNotice: false,
    },
  };
  return status === 'complete' ? { status, sessionId, ...factors } : { status, ...factors };
};

describe('nextFor', () => {
  it.each<[string, SignInResult, SignInRoute, ReturnType<typeof nextFor>]>([
    [
      'moves to factor-one for a password',
      resultOf('first_factor', PASSWORD),
      'start',
      { type: 'route', route: 'factorOne' },
    ],
    [
      'moves to factor-one for a code',
      resultOf('first_factor', EMAIL_CODE),
      'start',
      { type: 'route', route: 'factorOne' },
    ],
    [
      'moves to factor-one when there are no first factors at all',
      resultOf('first_factor', null, { noMethods: true }),
      'start',
      { type: 'route', route: 'factorOne' },
    ],
    ['stays on start for a first factor with no screen', resultOf('first_factor', null), 'start', STAY],
    ['stays on factor-one for a first factor', resultOf('first_factor', PASSWORD), 'factorOne', STAY],
    [
      'finishes a complete sign-in with its session',
      resultOf('complete', PASSWORD),
      'factorOne',
      { type: 'finish', sessionId: 'sess_1' },
    ],
    ['finishes from start too', resultOf('complete', null), 'start', { type: 'finish', sessionId: 'sess_1' }],
    ['stays for an identifier', resultOf('identifier', null, { noMethods: true }), 'start', STAY],
    [
      'moves to factor-two for a second factor',
      resultOf('second_factor', PASSWORD, { secondFactor: TOTP }),
      'factorOne',
      { type: 'route', route: 'factorTwo' },
    ],
    [
      'moves to the new-device check',
      resultOf('client_trust', PASSWORD, { secondFactor: EMAIL_CODE }),
      'factorOne',
      { type: 'route', route: 'clientTrust' },
    ],
    [
      'moves to factor-two from start too',
      resultOf('second_factor', null, { secondFactor: TOTP }),
      'start',
      { type: 'route', route: 'factorTwo' },
    ],
    ['stays for a second factor with no screen', resultOf('second_factor', PASSWORD), 'factorOne', STAY],
    ['stays for a new-device check with no screen', resultOf('client_trust', PASSWORD), 'factorOne', STAY],
    [
      'stays on factor-two for a second factor',
      resultOf('second_factor', null, { secondFactor: TOTP }),
      'factorTwo',
      STAY,
    ],
    [
      'finishes a complete sign-in from factor-two',
      resultOf('complete', null),
      'factorTwo',
      { type: 'finish', sessionId: 'sess_1' },
    ],
    ['stays for a new password', resultOf('new_password', null), 'start', STAY],
    ['stays for a Protect check', resultOf('protect', null), 'start', STAY],
    ['stays for a transfer', resultOf('transfer', null), 'start', STAY],
    ['stays for an unknown status', resultOf('unknown', null), 'start', STAY],
  ])('%s', (_name, result, from, next) => {
    expect(nextFor(result, from)).toEqual(next);
  });
});

describe('correctRoute', () => {
  it.each<[string, SignInRoute, AuthSessionOverride<never>['type'], SignInResult, SignInRoute]>([
    ['always shows start', 'start', 'none', resultOf('first_factor', PASSWORD), 'start'],
    [
      'sends factor-one with no sign-in to start',
      'factorOne',
      'none',
      resultOf('identifier', null, { noMethods: true }),
      'start',
    ],
    ['shows factor-one for a password', 'factorOne', 'none', resultOf('first_factor', PASSWORD), 'factorOne'],
    ['shows factor-one for a code', 'factorOne', 'none', resultOf('first_factor', EMAIL_CODE), 'factorOne'],
    [
      'shows factor-one when the sign-in has no first factors at all',
      'factorOne',
      'none',
      resultOf('first_factor', null, { noMethods: true }),
      'factorOne',
    ],
    ['sends factor-one with no method it draws to start', 'factorOne', 'none', resultOf('first_factor', null), 'start'],
    [
      'keeps factor-one for a later status',
      'factorOne',
      'none',
      resultOf('second_factor', PASSWORD, { secondFactor: TOTP }),
      'factorOne',
    ],
    [
      'shows factor-two for a second factor',
      'factorTwo',
      'none',
      resultOf('second_factor', PASSWORD, { secondFactor: TOTP }),
      'factorTwo',
    ],
    [
      'shows the new-device check when the sign-in waits on it',
      'clientTrust',
      'none',
      resultOf('client_trust', PASSWORD, { secondFactor: EMAIL_CODE }),
      'clientTrust',
    ],
    [
      'moves factor-two to the new-device check when the sign-in waits on that',
      'factorTwo',
      'none',
      resultOf('client_trust', PASSWORD, { secondFactor: EMAIL_CODE }),
      'clientTrust',
    ],
    [
      'moves the new-device check to factor-two when the sign-in waits on that',
      'clientTrust',
      'none',
      resultOf('second_factor', PASSWORD, { secondFactor: TOTP }),
      'factorTwo',
    ],
    ['sends factor-two with no sign-in to start', 'factorTwo', 'none', resultOf('identifier', null), 'start'],
    [
      'sends the new-device check with no sign-in to start',
      'clientTrust',
      'none',
      resultOf('identifier', null),
      'start',
    ],
    [
      'sends factor-two to start while the sign-in still needs its first factor',
      'factorTwo',
      'none',
      resultOf('first_factor', PASSWORD),
      'start',
    ],
    [
      'sends factor-two with no second factor it draws to start',
      'factorTwo',
      'none',
      resultOf('second_factor', PASSWORD),
      'start',
    ],
    [
      'keeps factor-two after an activation that failed',
      'factorTwo',
      'none',
      resultOf('complete', null, { sessionId: 's' }),
      'factorTwo',
    ],
    [
      'keeps the new-device check after an activation that failed',
      'clientTrust',
      'none',
      resultOf('complete', null, { sessionId: 's' }),
      'clientTrust',
    ],
    [
      'keeps factor-one after an activation that failed',
      'factorOne',
      'none',
      resultOf('complete', null, { sessionId: 's' }),
      'factorOne',
    ],
    ['keeps the route while finishing holds it', 'factorOne', 'hold', resultOf('identifier', null), 'factorOne'],
    ['keeps the route while leaving', 'factorOne', 'leave', resultOf('identifier', null), 'factorOne'],
    ['keeps the route once done', 'factorOne', 'done', resultOf('identifier', null), 'factorOne'],
  ])('%s', (_name, route, override, result, shown) => {
    expect(correctRoute(route, { type: override } as AuthSessionOverride<never>, result)).toBe(shown);
  });
});
