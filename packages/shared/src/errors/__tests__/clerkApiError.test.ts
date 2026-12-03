import { describe, expect, it } from 'vitest';

import { ClerkAPIError } from '../clerkApiError';
import { errorToJSON } from '../parseError';

describe('ClerkAPIError remainingAttempts metadata', () => {
  it('converts remaining_attempts to remainingAttempts, including zero', () => {
    const error = new ClerkAPIError({
      code: 'form_password_validation_failed',
      message: 'Password is incorrect',
      meta: { remaining_attempts: 0 },
    });

    expect(error.meta.remainingAttempts).toBe(0);
  });

  it('serializes remainingAttempts as remaining_attempts', () => {
    const error = new ClerkAPIError({
      code: 'form_password_incorrect',
      message: 'Password is incorrect',
      meta: { remaining_attempts: 2 },
    });

    expect(errorToJSON(error).meta?.remaining_attempts).toBe(2);
  });
});

describe('ClerkAPIError lockoutExpiresInSeconds metadata', () => {
  const userLocked = {
    code: 'user_locked',
    message: 'Account locked',
    long_message: 'Your account is locked. You will be able to try again in 30 minutes.',
  };

  it('converts lockout_expires_in_seconds to lockoutExpiresInSeconds, including zero', () => {
    expect(
      new ClerkAPIError({ ...userLocked, meta: { lockout_expires_in_seconds: 1800 } }).meta.lockoutExpiresInSeconds,
    ).toBe(1800);
    expect(
      new ClerkAPIError({ ...userLocked, meta: { lockout_expires_in_seconds: 0 } }).meta.lockoutExpiresInSeconds,
    ).toBe(0);
  });

  it('keeps lockoutExpiresInSeconds through a JSON round trip, including zero', () => {
    for (const seconds of [1800, 0]) {
      const error = new ClerkAPIError({ ...userLocked, meta: { lockout_expires_in_seconds: seconds } });
      const wire = JSON.parse(JSON.stringify(errorToJSON(error)));

      expect(wire.meta.lockout_expires_in_seconds).toBe(seconds);
      expect(new ClerkAPIError(wire).meta.lockoutExpiresInSeconds).toBe(seconds);
    }
  });

  it('is undefined when the lockout has no expiry', () => {
    for (const json of [userLocked, { ...userLocked, meta: {} }]) {
      const error = new ClerkAPIError(json);

      expect(error.meta.lockoutExpiresInSeconds).toBeUndefined();
      expect(JSON.parse(JSON.stringify(errorToJSON(error))).meta).not.toHaveProperty('lockout_expires_in_seconds');
    }
  });
});
