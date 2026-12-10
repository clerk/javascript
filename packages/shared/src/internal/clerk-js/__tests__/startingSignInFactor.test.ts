import { describe, expect, it } from 'vitest';

import type { SignInFactor, SignInResource } from '../../../types';
import { determineStartingSignInFactor } from '../startingSignInFactor';

describe('determineStartingSignInFactor', () => {
  describe('with password as the preferred sign in strategy', () => {
    it('selects password if available', () => {
      const signIn = {
        supportedFirstFactors: [
          {
            strategy: 'password',
          },
        ],
      } as unknown as SignInResource;
      expect(determineStartingSignInFactor(signIn.supportedFirstFactors, signIn.identifier, 'password', false)).toEqual(
        {
          strategy: 'password',
        },
      );
    });

    it('selects based on user input in the previous step if password is not available', () => {
      const signIn = {
        identifier: 'jdoe@example.com',
        supportedFirstFactors: [
          {
            strategy: 'email_code',
            safeIdentifier: 'ccoe@example.com',
          },
          {
            strategy: 'phone_code',
            safeIdentifier: 'jdoe@example.com',
          },
        ],
      } as unknown as SignInResource;
      expect(determineStartingSignInFactor(signIn.supportedFirstFactors, signIn.identifier, 'password', false)).toEqual(
        {
          strategy: 'phone_code',
          safeIdentifier: 'jdoe@example.com',
        },
      );
    });

    it('selects by prioritizing email_code if all the above fail', () => {
      const signIn = {
        identifier: undefined,
        supportedFirstFactors: [
          {
            strategy: 'phone_code',
            safeIdentifier: 'jdoe@example.com',
          },
          {
            strategy: 'email_code',
            safeIdentifier: 'ccoe@example.com',
          },
        ],
      } as unknown as SignInResource;
      expect(determineStartingSignInFactor(signIn.supportedFirstFactors, signIn.identifier, 'password', false)).toEqual(
        {
          strategy: 'email_code',
          safeIdentifier: 'ccoe@example.com',
        },
      );
    });

    it('selects phone_code if all the above fail', () => {
      const signIn = {
        identifier: undefined,
        supportedFirstFactors: [
          {
            strategy: 'phone_code',
            safeIdentifier: 'jdoe@example.com',
          },
        ],
      } as unknown as SignInResource;
      expect(determineStartingSignInFactor(signIn.supportedFirstFactors, signIn.identifier, 'password', false)).toEqual(
        {
          strategy: 'phone_code',
          safeIdentifier: 'jdoe@example.com',
        },
      );
    });

    it('returns null if every other scenario', () => {
      const signIn = {
        identifier: undefined,
        supportedFirstFactors: [],
      } as unknown as SignInResource;
      expect(
        determineStartingSignInFactor(signIn.supportedFirstFactors, signIn.identifier, 'password', false),
      ).toBeNull();
    });
  });

  describe('with OTP as the preferred sign in strategy', () => {
    it('selects based on user input in the previous step', () => {
      const signIn = {
        identifier: 'jdoe@example.com',
        supportedFirstFactors: [
          {
            strategy: 'password',
          },
          {
            strategy: 'email_code',
            safeIdentifier: 'ccoe@example.com',
          },
          {
            strategy: 'phone_code',
            safeIdentifier: 'jdoe@example.com',
          },
        ],
      } as unknown as SignInResource;
      expect(determineStartingSignInFactor(signIn.supportedFirstFactors, signIn.identifier, 'otp', false)).toEqual({
        strategy: 'phone_code',
        safeIdentifier: 'jdoe@example.com',
      });
    });

    it('selects by prioritizing email_code if the above fails', () => {
      const signIn = {
        identifier: undefined,
        supportedFirstFactors: [
          {
            strategy: 'password',
          },
          {
            strategy: 'phone_code',
            safeIdentifier: 'jdoe@example.com',
          },
          {
            strategy: 'email_code',
            safeIdentifier: 'ccoe@example.com',
          },
        ],
      } as unknown as SignInResource;
      expect(determineStartingSignInFactor(signIn.supportedFirstFactors, signIn.identifier, 'otp', false)).toEqual({
        strategy: 'email_code',
        safeIdentifier: 'ccoe@example.com',
      });
    });

    it('selects phone_code if all the above fail', () => {
      const signIn = {
        identifier: undefined,
        supportedFirstFactors: [
          {
            strategy: 'password',
          },
          {
            strategy: 'phone_code',
            safeIdentifier: 'jdoe@example.com',
          },
        ],
      } as unknown as SignInResource;
      expect(determineStartingSignInFactor(signIn.supportedFirstFactors, signIn.identifier, 'otp', false)).toEqual({
        strategy: 'phone_code',
        safeIdentifier: 'jdoe@example.com',
      });
    });

    it('selects password as a last resort if available', () => {
      const signIn = {
        supportedFirstFactors: [
          {
            strategy: 'password',
          },
        ],
      } as unknown as SignInResource;
      expect(determineStartingSignInFactor(signIn.supportedFirstFactors, signIn.identifier, 'otp', false)).toEqual({
        strategy: 'password',
      });
    });

    it('returns null if every other scenario', () => {
      const signIn = {
        identifier: undefined,
        supportedFirstFactors: [],
      } as unknown as SignInResource;
      expect(determineStartingSignInFactor(signIn.supportedFirstFactors, signIn.identifier, 'otp', false)).toBeNull();
    });
  });

  it('sorts the factors it is given in place', () => {
    const factors = [
      { strategy: 'phone_code', safeIdentifier: '+15555550100' },
      { strategy: 'email_code', safeIdentifier: 'jdoe@example.com' },
    ] as SignInFactor[];

    determineStartingSignInFactor(factors, null, 'otp', false);

    expect(factors.map(factor => factor.strategy)).toEqual(['email_code', 'phone_code']);
  });
});
