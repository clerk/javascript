import { describe, expect, it } from 'vitest';

import type { AuthSessionOverride } from '../../auth-flow/auth-flow.types';
import type { SignInRoute, SignInTaskKey } from '../sign-in.routes';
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
const FINISH = { type: 'finish', sessionId: 'sess_1', afterReset: false } as const;
const FINISH_AFTER_RESET = { ...FINISH, afterReset: true } as const;

type Override = AuthSessionOverride<SignInTaskKey>;

const overrideOf = (type: Override['type']): Override =>
  type === 'task' ? { type, key: 'choose-organization' } : { type };

const resultOf = (
  status: SignInResult['status'],
  startingMethod: SignInResult['startingMethod'],
  {
    noMethods = false,
    opensOnProviders = false,
    sessionId = 'sess_1',
    secondFactor = null,
    isResettingPassword = false,
  }: {
    noMethods?: boolean;
    opensOnProviders?: boolean;
    sessionId?: string;
    secondFactor?: SignInFactorTwoMethod | null;
    isResettingPassword?: boolean;
  } = {},
): SignInResult => {
  const factors = {
    startingMethod,
    methods: startingMethod ? [startingMethod] : [],
    noMethods,
    opensOnProviders,
    resetMethod: null,
    isResettingPassword,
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
      { type: 'route', route: 'factorOne', replace: false },
    ],
    [
      'moves to factor-one for a code',
      resultOf('first_factor', EMAIL_CODE),
      'start',
      { type: 'route', route: 'factorOne', replace: false },
    ],
    [
      'moves to factor-one when there are no first factors at all',
      resultOf('first_factor', null, { noMethods: true }),
      'start',
      { type: 'route', route: 'factorOne', replace: false },
    ],
    [
      'moves to factor-one when only the social providers are left to offer',
      resultOf('first_factor', null, { opensOnProviders: true }),
      'start',
      { type: 'route', route: 'factorOne', replace: false },
    ],
    ['stays on factor-one for a first factor', resultOf('first_factor', PASSWORD), 'factorOne', STAY],
    ['finishes a complete sign-in with its session', resultOf('complete', PASSWORD), 'factorOne', FINISH],
    ['finishes from start too', resultOf('complete', null), 'start', FINISH],
    ['stays for an identifier', resultOf('identifier', null, { noMethods: true }), 'start', STAY],
    [
      'moves to factor-two for a second factor',
      resultOf('second_factor', PASSWORD, { secondFactor: TOTP }),
      'factorOne',
      { type: 'route', route: 'factorTwo', replace: false },
    ],
    [
      'moves to the new-device check',
      resultOf('client_trust', PASSWORD, { secondFactor: EMAIL_CODE }),
      'factorOne',
      { type: 'route', route: 'clientTrust', replace: false },
    ],
    [
      'moves to factor-two from start too',
      resultOf('second_factor', null, { secondFactor: TOTP }),
      'start',
      { type: 'route', route: 'factorTwo', replace: false },
    ],
    ['stays for a second factor with no screen', resultOf('second_factor', PASSWORD), 'factorOne', STAY],
    ['stays for a new-device check with no screen', resultOf('client_trust', PASSWORD), 'factorOne', STAY],
    [
      'stays on factor-two for a second factor',
      resultOf('second_factor', null, { secondFactor: TOTP }),
      'factorTwo',
      STAY,
    ],
    ['finishes a complete sign-in from factor-two', resultOf('complete', null), 'factorTwo', FINISH],
    [
      'moves to the new password form after a reset code, in place of factor-one',
      resultOf('new_password', PASSWORD),
      'factorOne',
      { type: 'route', route: 'resetPassword', replace: true },
    ],
    [
      'moves to factor-two after a reset code, keeping the new password form behind it',
      resultOf('second_factor', null, { secondFactor: TOTP, isResettingPassword: true }),
      'resetPassword',
      { type: 'route', route: 'factorTwo', replace: false },
    ],
    [
      'moves to factor-two in place of a required new password',
      resultOf('second_factor', PASSWORD, { secondFactor: TOTP }),
      'resetPassword',
      { type: 'route', route: 'factorTwo', replace: true },
    ],
    ['stays on the new password form for a new password', resultOf('new_password', null), 'resetPassword', STAY],
    [
      'finishes from the new password form with the success message',
      resultOf('complete', null),
      'resetPassword',
      FINISH_AFTER_RESET,
    ],
    [
      'finishes a second factor after a reset with the success message',
      resultOf('complete', null, { isResettingPassword: true }),
      'factorTwo',
      FINISH_AFTER_RESET,
    ],
    ['stays for a Protect check', resultOf('protect', null), 'start', STAY],
    ['stays for a transfer', resultOf('transfer', null), 'start', STAY],
    ['stays for an unknown status', resultOf('unknown', null), 'start', STAY],
    [
      'moves a return to factor-two for a second factor, in place of the return',
      resultOf('second_factor', null, { secondFactor: TOTP }),
      'ssoCallback',
      { type: 'route', route: 'factorTwo', replace: true },
    ],
  ])('%s', (_name, result, from, next) => {
    expect(nextFor(result, from)).toEqual(next);
  });
});

describe('correctRoute', () => {
  it.each<[string, SignInRoute, Override['type'], SignInResult, SignInRoute]>([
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
    [
      'shows factor-one when only the social providers are left to offer',
      'factorOne',
      'none',
      resultOf('first_factor', null, { opensOnProviders: true }),
      'factorOne',
    ],
    [
      'keeps factor-one for a later status',
      'factorOne',
      'none',
      resultOf('second_factor', PASSWORD, { secondFactor: TOTP }),
      'factorOne',
    ],
    [
      'shows the new password form for a new password',
      'resetPassword',
      'none',
      resultOf('new_password', PASSWORD),
      'resetPassword',
    ],
    [
      'sends the new password form with no sign-in to start',
      'resetPassword',
      'none',
      resultOf('identifier', null),
      'start',
    ],
    [
      'sends the new password form to start while the sign-in still needs its first factor',
      'resetPassword',
      'none',
      resultOf('first_factor', PASSWORD),
      'start',
    ],
    [
      'keeps the new password form for a second factor after a reset code, so the reset moves on by itself',
      'resetPassword',
      'none',
      resultOf('second_factor', PASSWORD, { secondFactor: TOTP, isResettingPassword: true }),
      'resetPassword',
    ],
    [
      'moves the new password form to factor-two for a second factor after a password',
      'resetPassword',
      'none',
      resultOf('second_factor', PASSWORD, { secondFactor: TOTP }),
      'factorTwo',
    ],
    [
      'moves the new password form to the new-device check when the sign-in waits on it',
      'resetPassword',
      'none',
      resultOf('client_trust', PASSWORD, { secondFactor: EMAIL_CODE }),
      'clientTrust',
    ],
    [
      'moves factor-one to the new password form, as FAPI will not take its verified code again',
      'factorOne',
      'none',
      resultOf('new_password', PASSWORD),
      'resetPassword',
    ],
    [
      'moves factor-two to the new password form when the sign-in waits on that',
      'factorTwo',
      'none',
      resultOf('new_password', PASSWORD),
      'resetPassword',
    ],
    [
      'keeps the new password form after an activation that failed',
      'resetPassword',
      'none',
      resultOf('complete', null, { sessionId: 's' }),
      'resetPassword',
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
    [
      'moves a settled return to factor-two for a second factor',
      'ssoCallback',
      'none',
      resultOf('second_factor', null, { secondFactor: TOTP }),
      'factorTwo',
    ],
    [
      'moves a settled return to the new-device check',
      'ssoCallback',
      'none',
      resultOf('client_trust', null, { secondFactor: EMAIL_CODE }),
      'clientTrust',
    ],
    [
      'moves a settled return to factor-one for a first factor',
      'ssoCallback',
      'none',
      resultOf('first_factor', PASSWORD),
      'factorOne',
    ],
    [
      'sends a settled return whose first factor has no screen to start',
      'ssoCallback',
      'none',
      resultOf('first_factor', null),
      'start',
    ],
    ['sends a return with nothing to settle to start', 'ssoCallback', 'none', resultOf('identifier', null), 'start'],
    [
      'moves a settled return to the new password form',
      'ssoCallback',
      'none',
      resultOf('new_password', null),
      'resetPassword',
    ],
    ['sends a return under a Protect check to start', 'ssoCallback', 'none', resultOf('protect', null), 'start'],
    [
      'sends a return to start after an activation that failed',
      'ssoCallback',
      'none',
      resultOf('complete', null, { sessionId: 's' }),
      'start',
    ],
    ['keeps a return while it is settled', 'ssoCallback', 'hold', resultOf('second_factor', null), 'ssoCallback'],
    ['keeps the route while finishing holds it', 'factorOne', 'hold', resultOf('identifier', null), 'factorOne'],
    ['keeps the route while leaving', 'factorOne', 'leave', resultOf('identifier', null), 'factorOne'],
    ['keeps the route once done', 'factorOne', 'done', resultOf('identifier', null), 'factorOne'],
    ['moves start to a pending task', 'start', 'task', resultOf('identifier', null), 'taskChooseOrganization'],
    [
      'moves a sign-in route to a pending task',
      'factorTwo',
      'task',
      resultOf('second_factor', PASSWORD, { secondFactor: TOTP }),
      'taskChooseOrganization',
    ],
    [
      'keeps the task route while the flow holds',
      'taskChooseOrganization',
      'hold',
      resultOf('complete', null),
      'taskChooseOrganization',
    ],
    [
      'moves the task route to start once signed out',
      'taskChooseOrganization',
      'none',
      resultOf('identifier', null),
      'start',
    ],
    [
      'moves the task route to start once signed out, with the finished sign-in still in the client',
      'taskChooseOrganization',
      'none',
      resultOf('complete', null),
      'start',
    ],
  ])('%s', (_name, route, override, result, shown) => {
    expect(correctRoute(route, overrideOf(override), result)).toBe(shown);
  });
});
