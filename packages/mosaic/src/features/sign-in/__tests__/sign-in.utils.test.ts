import type { PreferredSignInStrategy } from '@clerk/shared/types';
import { describe, expect, it } from 'vitest';

import type { SignInMethod } from '../sign-in.types';
import { pickStartingMethod } from '../sign-in.utils';

const PASSWORD = { strategy: 'password' } as const;
const PASSKEY = { strategy: 'passkey' } as const;

describe('pickStartingMethod', () => {
  it.each<[string, PreferredSignInStrategy, SignInMethod[], SignInMethod | null]>([
    ['starts on the password the instance prefers', 'password', [PASSWORD], PASSWORD],
    ['has no start when a passkey is listed too', 'password', [PASSWORD, PASSKEY], null],
    ['has no start for a passkey alone', 'password', [PASSKEY], null],
    ['has no start with no methods', 'password', [], null],
    ['has no start when the instance prefers codes', 'otp', [PASSWORD], null],
  ])('%s', (_name, preferred, methods, starting) => {
    expect(pickStartingMethod(methods, preferred)).toEqual(starting);
  });
});
