import { describe, expect, it } from 'vitest';

import type { AuthSessionOverride } from '../../auth-flow/auth-flow.types';
import { correctRoute, nextFor } from '../sign-in.routes';
import type { SignInResult } from '../sign-in.types';

const PASSWORD = { strategy: 'password' } as const;
const EMAIL_CODE = { strategy: 'email_code', emailAddressId: 'idn_1', identifier: 'ada@example.com' } as const;
const STAY = { type: 'stay' } as const;

describe('nextFor', () => {
  it.each<[string, SignInResult, 'start' | 'factorOne', ReturnType<typeof nextFor>]>([
    [
      'moves to factor-one for a password',
      { status: 'first_factor', startingMethod: PASSWORD },
      'start',
      { type: 'route', route: 'factorOne' },
    ],
    [
      'moves to factor-one for a code',
      { status: 'first_factor', startingMethod: EMAIL_CODE },
      'start',
      { type: 'route', route: 'factorOne' },
    ],
    [
      'stays on start for a first factor with no screen',
      { status: 'first_factor', startingMethod: null },
      'start',
      STAY,
    ],
    ['stays on factor-one for a first factor', { status: 'first_factor', startingMethod: PASSWORD }, 'factorOne', STAY],
    [
      'finishes a complete sign-in with its session',
      { status: 'complete', sessionId: 'sess_1', startingMethod: PASSWORD },
      'factorOne',
      { type: 'finish', sessionId: 'sess_1' },
    ],
    [
      'finishes from start too',
      { status: 'complete', sessionId: 'sess_1', startingMethod: null },
      'start',
      { type: 'finish', sessionId: 'sess_1' },
    ],
    ['stays for an identifier', { status: 'identifier', startingMethod: null }, 'start', STAY],
    ['stays for a second factor', { status: 'second_factor', startingMethod: PASSWORD }, 'factorOne', STAY],
    ['stays for the new-device check', { status: 'client_trust', startingMethod: PASSWORD }, 'factorOne', STAY],
    ['stays for a new password', { status: 'new_password', startingMethod: null }, 'start', STAY],
    ['stays for a Protect check', { status: 'protect', startingMethod: null }, 'start', STAY],
    ['stays for a transfer', { status: 'transfer', startingMethod: null }, 'start', STAY],
    ['stays for an unknown status', { status: 'unknown', startingMethod: null }, 'start', STAY],
  ])('%s', (_name, result, from, next) => {
    expect(nextFor(result, from)).toEqual(next);
  });
});

describe('correctRoute', () => {
  it.each<[string, 'start' | 'factorOne', AuthSessionOverride<never>['type'], SignInResult, 'start' | 'factorOne']>([
    ['always shows start', 'start', 'none', { status: 'first_factor', startingMethod: PASSWORD }, 'start'],
    [
      'sends factor-one with no sign-in to start',
      'factorOne',
      'none',
      { status: 'identifier', startingMethod: null },
      'start',
    ],
    [
      'shows factor-one for a password',
      'factorOne',
      'none',
      { status: 'first_factor', startingMethod: PASSWORD },
      'factorOne',
    ],
    [
      'shows factor-one for a code',
      'factorOne',
      'none',
      { status: 'first_factor', startingMethod: EMAIL_CODE },
      'factorOne',
    ],
    [
      'sends factor-one with no method it draws to start',
      'factorOne',
      'none',
      { status: 'first_factor', startingMethod: null },
      'start',
    ],
    [
      'keeps factor-one for a status with no screen',
      'factorOne',
      'none',
      { status: 'second_factor', startingMethod: PASSWORD },
      'factorOne',
    ],
    [
      'keeps factor-one after an activation that failed',
      'factorOne',
      'none',
      { status: 'complete', sessionId: 's', startingMethod: null },
      'factorOne',
    ],
    [
      'keeps the route while finishing holds it',
      'factorOne',
      'hold',
      { status: 'identifier', startingMethod: null },
      'factorOne',
    ],
    [
      'keeps the route while leaving',
      'factorOne',
      'leave',
      { status: 'identifier', startingMethod: null },
      'factorOne',
    ],
    ['keeps the route once done', 'factorOne', 'done', { status: 'identifier', startingMethod: null }, 'factorOne'],
  ])('%s', (_name, route, override, result, shown) => {
    expect(correctRoute(route, { type: override } as AuthSessionOverride<never>, result)).toBe(shown);
  });
});
