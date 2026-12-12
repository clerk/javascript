import { describe, expect, it } from 'vitest';

import type { SignInCodeMethod, SignInMethod } from '../sign-in.types';
import type { FirstFactorVerificationState } from '../sign-in-factor-one/sign-in-factor-one.model';
import { initialPreparedMethodId, needsFirstFactorCode } from '../sign-in-factor-one/sign-in-factor-one.model';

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
    expect(initialPreparedMethodId(startingMethod, verification)).toBe(expected);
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
