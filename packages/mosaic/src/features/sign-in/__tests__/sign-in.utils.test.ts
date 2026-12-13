import type { PreferredSignInStrategy, SignInStrategy } from '@clerk/shared/types';
import { describe, expect, it } from 'vitest';

import type { SignInMethod } from '../sign-in.types';
import { pickStartingMethod } from '../sign-in.utils';

const PASSWORD = { strategy: 'password' } as const;

describe('pickStartingMethod', () => {
  it.each<[string, PreferredSignInStrategy, SignInStrategy[], SignInMethod | null]>([
    ['starts on the password the instance prefers', 'password', ['password'], PASSWORD],
    ['starts on the password the instance prefers over a code', 'password', ['email_code', 'password'], PASSWORD],
    ['starts on the password when the instance prefers codes and has none to send', 'otp', ['password'], PASSWORD],
    ['has no start when the instance prefers codes and the sign-in lists one', 'otp', ['password', 'email_code'], null],
    [
      'has no start when the instance prefers codes and the sign-in lists a link',
      'otp',
      ['password', 'email_link'],
      null,
    ],
    ['has no start when a passkey is listed too', 'password', ['password', 'passkey'], null],
    ['has no start for a passkey alone', 'password', ['passkey'], null],
    ['has no start without a password', 'password', ['email_code'], null],
    ['has no start with no methods', 'password', [], null],
  ])('%s', (_name, preferred, strategies, starting) => {
    expect(pickStartingMethod(strategies, preferred)).toEqual(starting);
  });
});
