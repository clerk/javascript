import { describe, expect, it } from 'vitest';

import { signInMessages } from '../sign-in.messages';
import type {
  SignInCodeMethod,
  SignInFactorTwoMethod,
  SignInMethod,
  SignInOverlay,
  SignInScreen,
  SignInStatus,
} from '../sign-in.types';
import type { FactorVerificationState } from '../sign-in.utils';
import {
  factorTwoMethodLabel,
  initialPreparedMethodId,
  methodLabel,
  needsCodeSent,
  otherMethods,
  showsNewDeviceNotice,
  signInScreen,
  startingFactorTwoMethod,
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

const TOTP: SignInFactorTwoMethod = { id: 'totp', strategy: 'totp' };
const BACKUP_CODE: SignInFactorTwoMethod = { id: 'backup_code', strategy: 'backup_code' };

describe('initialPreparedMethodId', () => {
  it('returns null when a second email address could hold the code', () => {
    expect(
      initialPreparedMethodId(EMAIL_A, [EMAIL_A, EMAIL_B], { status: 'unverified', strategy: 'email_code' }),
    ).toBeNull();
  });

  it.each<[string, SignInMethod | SignInFactorTwoMethod | null, FactorVerificationState, string | null]>([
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
    [
      'returns null when the starting method is an authenticator app',
      TOTP,
      { status: 'unverified', strategy: 'totp' },
      null,
    ],
    ['returns null when there is no starting method', null, { status: 'unverified', strategy: 'email_code' }, null],
    ['returns null when the previous code expired', EMAIL_A, { status: 'expired', strategy: 'email_code' }, null],
  ])('%s', (_name, startingMethod, verification, expected) => {
    expect(initialPreparedMethodId(startingMethod, [EMAIL_A, PHONE, PASSWORD], verification)).toBe(expected);
  });
});

describe('needsCodeSent', () => {
  it.each<[string, SignInCodeMethod, FactorVerificationState, string | null, boolean]>([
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
    expect(needsCodeSent(method, verification, preparedMethodId)).toBe(expected);
  });
});

describe('signInScreen', () => {
  const NO_FACTOR_TWO = { method: null, overlay: [] };

  it.each<[string, SignInMethod | null, readonly SignInOverlay[], boolean, SignInScreen]>([
    ['shows the password card for password', PASSWORD, [], false, 'password'],
    ['shows the code card for a code method', PHONE, [], false, 'code'],
    ['shows the methods list over a card', EMAIL_A, ['methods'], false, 'methods'],
    ['shows help over the methods list', EMAIL_A, ['methods', 'help'], false, 'help'],
    ['shows help over a card with no other method', PASSWORD, ['help'], false, 'help'],
    ['shows no-methods when the sign-in has no first factor', null, [], true, 'noMethods'],
    ['falls back to the password card when no method has a screen yet', null, [], false, 'password'],
  ])('%s', (_name, method, overlay, noMethods, expected) => {
    expect(signInScreen('factorOne', { method, overlay }, NO_FACTOR_TWO, noMethods)).toBe(expected);
  });

  it('shows start on the start route whatever the factors hold', () => {
    const factorOne = { method: EMAIL_A, overlay: ['methods'] as const };
    const factorTwo = { method: TOTP, overlay: ['help'] as const };
    expect(signInScreen('start', factorOne, factorTwo, false)).toBe('start');
  });

  it('shows loading on a provider return whatever the factors hold', () => {
    const factorOne = { method: EMAIL_A, overlay: ['methods'] as const };
    const factorTwo = { method: TOTP, overlay: ['help'] as const };
    expect(signInScreen('ssoCallback', factorOne, factorTwo, false)).toBe('loading');
  });

  it.each<[string, SignInFactorTwoMethod | null, readonly SignInOverlay[], SignInScreen]>([
    ['shows the code card for an authenticator app', TOTP, [], 'factorTwoCode'],
    ['shows the code card for an SMS code', PHONE, [], 'factorTwoCode'],
    ['shows the code card for an email code', EMAIL_A, [], 'factorTwoCode'],
    ['shows the backup code card for a backup code', BACKUP_CODE, [], 'factorTwoBackupCode'],
    ['shows the second-factor list over a card', TOTP, ['methods'], 'factorTwoMethods'],
    ['shows help over the second-factor list', TOTP, ['methods', 'help'], 'factorTwoHelp'],
    ['shows loading when a finished sign-in has no second factor to draw', null, [], 'loading'],
  ])('%s, on factor-two and on the new-device check', (_name, method, overlay, expected) => {
    const factorOne = { method: PASSWORD, overlay: ['methods'] as const };
    expect(signInScreen('factorTwo', factorOne, { method, overlay }, false)).toBe(expected);
    expect(signInScreen('clientTrust', factorOne, { method, overlay }, false)).toBe(expected);
  });
});

describe('startingFactorTwoMethod', () => {
  it.each<[string, readonly SignInFactorTwoMethod[], SignInFactorTwoMethod | null]>([
    ['prefers the authenticator app', [BACKUP_CODE, PHONE, TOTP], TOTP],
    ['then an SMS code', [BACKUP_CODE, EMAIL_A, PHONE], PHONE],
    ['then the first one listed', [EMAIL_A, BACKUP_CODE], EMAIL_A],
    ['has none when the sign-in lists none it draws', [], null],
  ])('%s', (_name, methods, expected) => {
    expect(startingFactorTwoMethod(methods)).toBe(expected);
  });
});

describe('showsNewDeviceNotice', () => {
  it.each<[string, SignInStatus, 'new' | 'known' | undefined, boolean, boolean]>([
    ['shows on the new-device check', 'client_trust', 'new', false, true],
    ['shows on the new-device check whatever second factors the instance has', 'client_trust', 'new', true, true],
    [
      'shows on a second factor from a new client when the instance has none of its own',
      'second_factor',
      'new',
      false,
      true,
    ],
    ['hides on a second factor the instance has of its own', 'second_factor', 'new', true, false],
    ['hides on a second factor from a known client', 'second_factor', 'known', false, false],
    ['hides on a second factor with no client trust state', 'second_factor', undefined, false, false],
  ])('%s', (_name, status, clientTrustState, hasSecondFactorAttribute, expected) => {
    expect(showsNewDeviceNotice(status, clientTrustState, hasSecondFactorAttribute)).toBe(expected);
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

describe('factorTwoMethodLabel', () => {
  it.each<[SignInFactorTwoMethod, string]>([
    [TOTP, 'Use your authenticator app'],
    [BACKUP_CODE, 'Use a backup code'],
    [EMAIL_A, 'Email code to ada@example.com'],
    [PHONE, 'Send SMS code to +1 (555) 555-0100'],
  ])('labels %o', (method, expected) => {
    expect(factorTwoMethodLabel(method, signInMessages)).toBe(expected);
  });
});
