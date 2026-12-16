import { describe, expect, it } from 'vitest';

import { signInMessages } from '../sign-in.messages';
import type { SignInCodeMethod, SignInMethod, SignInOverlay, SignInScreen } from '../sign-in.types';
import type { FirstFactorVerificationState } from '../sign-in.utils';
import {
  initialPreparedMethodId,
  methodLabel,
  needsFirstFactorCode,
  otherMethods,
  signInScreen,
} from '../sign-in.utils';

const PASSWORD: SignInMethod = { id: 'password', strategy: 'password' };
const EMAIL_A: SignInCodeMethod = {
  id: 'email_code:idn_a',
  strategy: 'email_code',
  emailAddressId: 'idn_a',
  identifier: 'ada@example.com',
};
const EMAIL_B: SignInCodeMethod = {
  id: 'email_code:idn_b',
  strategy: 'email_code',
  emailAddressId: 'idn_b',
  identifier: 'ada.work@example.com',
};
const PHONE: SignInCodeMethod = {
  id: 'phone_code:idn_p',
  strategy: 'phone_code',
  phoneNumberId: 'idn_p',
  identifier: '+15555550100',
};

describe('initialPreparedMethodId', () => {
  it('returns null when a second email address could hold the code', () => {
    expect(
      initialPreparedMethodId(EMAIL_A, [EMAIL_A, EMAIL_B], { status: 'unverified', strategy: 'email_code' }),
    ).toBeNull();
  });

  it.each<[string, SignInMethod | null, FirstFactorVerificationState, string | null]>([
    [
      'returns the starting code id when an unverified code is already out',
      EMAIL_A,
      { status: 'unverified', strategy: 'email_code' },
      EMAIL_A.id,
    ],
    ['returns null when no code has been sent yet', EMAIL_A, { status: null, strategy: null }, null],
    [
      'returns null when the pending verification is for a different strategy',
      EMAIL_A,
      { status: 'unverified', strategy: 'phone_code' },
      null,
    ],
    [
      'returns null when the starting method is password',
      PASSWORD,
      { status: 'unverified', strategy: 'email_code' },
      null,
    ],
    ['returns null when there is no starting method', null, { status: 'unverified', strategy: 'email_code' }, null],
    ['returns null when the previous code expired', EMAIL_A, { status: 'expired', strategy: 'email_code' }, null],
  ])('%s', (_name, startingMethod, verification, expected) => {
    expect(initialPreparedMethodId(startingMethod, [EMAIL_A, PHONE, PASSWORD], verification)).toBe(expected);
  });
});

describe('needsFirstFactorCode', () => {
  it.each<[string, SignInCodeMethod, FirstFactorVerificationState, string | null, boolean]>([
    ['sends when nothing has been prepared', EMAIL_A, { status: null, strategy: null }, null, true],
    [
      'skips when the same method is already unverified',
      EMAIL_A,
      { status: 'unverified', strategy: 'email_code' },
      EMAIL_A.id,
      false,
    ],
    [
      'skips when the same method is already verified',
      EMAIL_A,
      { status: 'verified', strategy: 'email_code' },
      EMAIL_A.id,
      false,
    ],
    [
      'sends for a second email address even while the first is unverified',
      EMAIL_B,
      { status: 'unverified', strategy: 'email_code' },
      EMAIL_A.id,
      true,
    ],
    [
      'sends when returning after another strategy was prepared',
      EMAIL_A,
      { status: 'unverified', strategy: 'phone_code' },
      PHONE.id,
      true,
    ],
    [
      'sends after a reload on password even if a code was sent before',
      EMAIL_A,
      { status: 'unverified', strategy: 'email_code' },
      null,
      true,
    ],
    [
      'sends when the prepared verification expired',
      EMAIL_A,
      { status: 'expired', strategy: 'email_code' },
      EMAIL_A.id,
      true,
    ],
    [
      'sends when the prepared verification failed',
      EMAIL_A,
      { status: 'failed', strategy: 'email_code' },
      EMAIL_A.id,
      true,
    ],
  ])('%s', (_name, method, verification, preparedMethodId, expected) => {
    expect(needsFirstFactorCode(method, verification, preparedMethodId)).toBe(expected);
  });
});

describe('signInScreen', () => {
  it.each<[string, SignInMethod | null, readonly SignInOverlay[], boolean, SignInScreen]>([
    ['shows the password card for password', PASSWORD, [], false, 'password'],
    ['shows the code card for a code method', PHONE, [], false, 'code'],
    ['shows the methods list over a card', EMAIL_A, ['methods'], false, 'methods'],
    ['shows help over the methods list', EMAIL_A, ['methods', 'help'], false, 'help'],
    ['shows help over a card with no other method', PASSWORD, ['help'], false, 'help'],
    ['shows no-methods when the sign-in has no first factor', null, [], true, 'noMethods'],
    ['falls back to the password card when no method has a screen yet', null, [], false, 'password'],
  ])('%s', (_name, method, overlay, noMethods, expected) => {
    expect(signInScreen('factorOne', method, overlay, noMethods)).toBe(expected);
  });

  it('shows start on the start route whatever factor-one holds', () => {
    expect(signInScreen('start', EMAIL_A, ['methods'], false)).toBe('start');
  });
});

describe('otherMethods', () => {
  it.each<[string, SignInMethod | null, readonly SignInMethod[]]>([
    ['drops the card method and keeps the rest in order', EMAIL_A, [EMAIL_B, PHONE, PASSWORD]],
    ['keeps a second email address, matched by id', EMAIL_B, [EMAIL_A, PHONE, PASSWORD]],
    ['keeps every method when there is no card method', null, [EMAIL_A, EMAIL_B, PHONE, PASSWORD]],
  ])('%s', (_name, method, expected) => {
    expect(otherMethods([EMAIL_A, EMAIL_B, PHONE, PASSWORD], method)).toEqual(expected);
  });
});

describe('methodLabel', () => {
  it.each<[SignInMethod, string]>([
    [PASSWORD, 'Sign in with your password'],
    [EMAIL_A, 'Email code to ada@example.com'],
    [PHONE, 'Send SMS code to +1 (555) 555-0100'],
  ])('labels %o', (method, expected) => {
    expect(methodLabel(method, signInMessages)).toBe(expected);
  });
});
