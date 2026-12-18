import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TokenVerificationError } from '../../errors';
import {
  createJwt,
  mockEcJwk,
  mockJwks,
  mockJwt,
  mockJwtHeader,
  mockJwtPayload,
  mockM2MJwtPayload,
  mockOAuthAccessTokenJwtPayload,
  pemEncodedPublicKey,
  pemEncodedSignKey,
  publicJwks,
  signedJwt,
  someOtherPublicKey,
} from '../../fixtures';
import { mockSignedOAuthAccessTokenJwt, mockSignedOAuthAccessTokenJwtApplicationTyp } from '../../fixtures/machine';
import { base64url } from '../../util/rfc4648';
import { signJwt } from '../signJwt';
import { decodeJwt, hasValidSignature, verifyJwt } from '../verifyJwt';

const invalidTokenError = {
  reason: 'token-invalid',
  message: 'Invalid JWT form. A JWT consists of three parts separated by dots.',
};

describe('hasValidSignature(jwt, key)', () => {
  it('verifies the signature with a JWK formatted key', async () => {
    const { data: decodedResult } = decodeJwt(signedJwt);
    const { data: signatureResult } = decodedResult
      ? await hasValidSignature(decodedResult, publicJwks)
      : { data: false };

    expect(signatureResult).toBe(true);
  });

  it('verifies the signature with a PEM formatted key', async () => {
    const { data: decodedResult } = decodeJwt(signedJwt);
    const { data: signatureResult } = decodedResult
      ? await hasValidSignature(decodedResult, pemEncodedPublicKey)
      : { data: false };

    expect(signatureResult).toBe(true);
  });

  it('returns false if the key is not correct', async () => {
    const { data: decodedResult } = decodeJwt(signedJwt);
    const signatureResult = decodedResult
      ? await hasValidSignature(decodedResult, someOtherPublicKey)
      : { data: false };

    expect(signatureResult).toEqual({ data: false });
  });
});

describe('decodeJwt(jwt)', () => {
  it('decodes a valid JWT', () => {
    const { data } = decodeJwt(mockJwt);

    expect(data?.header).toEqual(mockJwtHeader);
    expect(data?.payload).toEqual(mockJwtPayload);
    // TODO: assert signature is instance of Uint8Array
  });

  it('returns an error if null is given as jwt', () => {
    const { errors: [error] = [] } = decodeJwt('null');
    expect(error).toMatchObject(invalidTokenError);
  });

  it('returns an error if undefined is given as jwt', () => {
    const { errors: [error] = [] } = decodeJwt('undefined');
    expect(error).toMatchObject(invalidTokenError);
  });

  it('returns an error if empty string is given as jwt', () => {
    const { errors: [error] = [] } = decodeJwt('');
    expect(error).toMatchObject(invalidTokenError);
  });

  it('throws an error if invalid string is given as jwt', () => {
    const { errors: [error] = [] } = decodeJwt('whatever');
    expect(error).toMatchObject(invalidTokenError);
  });

  it('throws an error if number is given as jwt', () => {
    const { errors: [error] = [] } = decodeJwt('42');
    expect(error).toMatchObject(invalidTokenError);
  });

  it('returns an error if the token segments are not valid base64url', () => {
    const { errors: [error] = [] } = decodeJwt('aaa.bbb.ccc');
    expect(error).toBeInstanceOf(TokenVerificationError);
    expect(error).toMatchObject({ reason: 'token-invalid' });
  });

  it('returns an error if the token segments do not decode to JSON', () => {
    const { errors: [error] = [] } = decodeJwt('YWJj.YWJj.YWJj');
    expect(error).toBeInstanceOf(TokenVerificationError);
    expect(error).toMatchObject({ reason: 'token-invalid' });
  });

  describe.each([
    [0, 'header'],
    [1, 'payload'],
  ])('when segment %i (%s) is not a JSON object', segmentIndex => {
    it.each([[null], [42], ['str'], [true], [[]]])('returns an error if it decodes to %j', value => {
      const parts = mockJwt.split('.');
      parts[segmentIndex] = base64url.stringify(new TextEncoder().encode(JSON.stringify(value)), { pad: false });

      const { errors: [error] = [] } = decodeJwt(parts.join('.'));
      expect(error).toBeInstanceOf(TokenVerificationError);
      expect(error).toMatchObject({ reason: 'token-invalid' });
    });
  });
});

describe('verifyJwt(jwt, options)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(mockJwtPayload.iat * 1000));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the valid JWT payload if valid key & issuer & azp is given', async () => {
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: mockJwtPayload.iss,
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
    };
    const { data } = await verifyJwt(mockJwt, inputVerifyJwtOptions);
    expect(data).toEqual(mockJwtPayload);
  });

  it('rejects an RS256 JWT with an EC JWK as an invalid signature', async () => {
    const token = createJwt({ header: { ...mockJwtHeader, alg: 'RS256' } });

    const { errors } = await verifyJwt(token, { key: mockEcJwk });

    expect(errors?.[0].reason).toBe('token-invalid-signature');
  });

  it('returns the valid JWT payload if valid key & issuer list & azp is given', async () => {
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: ['https://clerk.other-app.com', mockJwtPayload.iss],
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
    };
    const { data } = await verifyJwt(mockJwt, inputVerifyJwtOptions);
    expect(data).toEqual(mockJwtPayload);
  });

  it('returns an error if the issuer string does not match the iss claim', async () => {
    const { errors: [error] = [] } = await verifyJwt(mockJwt, {
      key: mockJwks.keys[0],
      issuer: 'https://clerk.another-app.com',
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
    });
    expect(error?.reason).toBe('token-invalid-issuer');
    expect(error?.message).toContain('Invalid JWT issuer claim (iss)');
  });

  it('returns an error if no issuer in the list matches the iss claim', async () => {
    const { errors: [error] = [] } = await verifyJwt(mockJwt, {
      key: mockJwks.keys[0],
      issuer: ['https://clerk.another-app.com', 'https://clerk.other-app.com'],
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
    });
    expect(error?.reason).toBe('token-invalid-issuer');
  });

  it('does not validate the iss claim when no issuer is provided', async () => {
    const { data, errors } = await verifyJwt(mockJwt, {
      key: mockJwks.keys[0],
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
    });
    expect(errors).toBeUndefined();
    expect(data).toEqual(mockJwtPayload);
  });

  it('returns the valid JWT payload if valid key & issuer & list of azp (with empty string) is given', async () => {
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: mockJwtPayload.iss,
      authorizedParties: ['', 'https://accounts.inspired.puma-74.lcl.dev'],
    };
    const { data } = await verifyJwt(mockJwt, inputVerifyJwtOptions);
    expect(data).toEqual(mockJwtPayload);
  });

  it('returns the reason of the failure when verifications fail', async () => {
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: mockJwtPayload.iss,
      authorizedParties: ['', 'https://accounts.inspired.puma-74.lcl.dev'],
    };
    const { errors: [error] = [] } = await verifyJwt('invalid-jwt', inputVerifyJwtOptions);
    expect(error).toMatchObject(invalidTokenError);
  });

  it('verifies JWT with default headerType (JWT)', async () => {
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: mockJwtPayload.iss,
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
    };
    const { data } = await verifyJwt(mockJwt, inputVerifyJwtOptions);
    expect(data).toEqual(mockJwtPayload);
  });

  it('verifies JWT with explicit headerType as string', async () => {
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: mockJwtPayload.iss,
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      headerType: 'JWT',
    };
    const { data } = await verifyJwt(mockJwt, inputVerifyJwtOptions);
    expect(data).toEqual(mockJwtPayload);
  });

  it('verifies OAuth JWT with headerType as array including at+jwt', async () => {
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      headerType: ['at+jwt', 'application/at+jwt'],
    };
    const { data } = await verifyJwt(mockSignedOAuthAccessTokenJwt, inputVerifyJwtOptions);
    expect(data).toBeDefined();
    expect(data?.sub).toBe('user_2vYVtestTESTtestTESTtestTESTtest');
  });

  it('verifies OAuth JWT with headerType as array including application/at+jwt', async () => {
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      headerType: ['at+jwt', 'application/at+jwt'],
    };
    const { data } = await verifyJwt(mockSignedOAuthAccessTokenJwtApplicationTyp, inputVerifyJwtOptions);
    expect(data).toBeDefined();
    expect(data?.sub).toBe('user_2vYVtestTESTtestTESTtestTESTtest');
  });

  it('rejects JWT when headerType does not match', async () => {
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: mockJwtPayload.iss,
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      headerType: 'at+jwt',
    };
    const { errors: [error] = [] } = await verifyJwt(mockJwt, inputVerifyJwtOptions);
    expect(error).toBeDefined();
    expect(error?.message).toContain('Invalid JWT type');
    expect(error?.message).toContain('Expected "at+jwt"');
  });

  it('rejects JWT with missing type when headerType is configured', async () => {
    const jwtWithoutTyp = createJwt({
      header: { typ: undefined },
    });
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: mockJwtPayload.iss,
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      headerType: 'at+jwt',
    };
    const { errors: [error] = [] } = await verifyJwt(jwtWithoutTyp, inputVerifyJwtOptions);
    expect(error).toBeDefined();
    expect(error?.message).toContain('Invalid JWT type undefined');
    expect(error?.message).toContain('Expected "at+jwt"');
  });

  it('rejects OAuth JWT when headerType does not match', async () => {
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      headerType: 'JWT',
    };
    const { errors: [error] = [] } = await verifyJwt(mockSignedOAuthAccessTokenJwt, inputVerifyJwtOptions);
    expect(error).toBeDefined();
    expect(error?.message).toContain('Invalid JWT type');
    expect(error?.message).toContain('Expected "JWT"');
  });

  it('rejects JWT when headerType array does not include the token type', async () => {
    const jwtWithCustomTyp = createJwt({
      header: { typ: 'custom-type', kid: 'ins_2GIoQhbUpy0hX7B2cVkuTMinXoD' },
      payload: mockOAuthAccessTokenJwtPayload,
    });

    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      headerType: ['at+jwt', 'application/at+jwt'],
    };
    const { errors: [error] = [] } = await verifyJwt(jwtWithCustomTyp, inputVerifyJwtOptions);
    expect(error).toBeDefined();
    expect(error?.message).toContain('Invalid JWT type');
    expect(error?.message).toContain('Expected "at+jwt, application/at+jwt"');
  });

  it('verifies JWT when array aud includes the configured audience', async () => {
    const audience = 'https://my-resource.example.com';
    const { data: jwtWithArrayAud } = await signJwt(
      {
        ...mockM2MJwtPayload,
        aud: ['https://other-resource.example.com', audience],
      },
      pemEncodedSignKey,
      {
        algorithm: mockJwtHeader.alg,
        header: mockJwtHeader,
      },
    );

    const { data } = await verifyJwt(jwtWithArrayAud || '', {
      key: pemEncodedPublicKey,
      audience,
    });

    expect(data?.aud).toEqual(['https://other-resource.example.com', audience]);
  });

  it('rejects JWT when array aud does not include the configured audience', async () => {
    const { data: jwtWithArrayAud } = await signJwt(
      {
        ...mockM2MJwtPayload,
        aud: ['https://attacker.example.com'],
      },
      pemEncodedSignKey,
      {
        algorithm: mockJwtHeader.alg,
        header: mockJwtHeader,
      },
    );

    const { errors: [error] = [] } = await verifyJwt(jwtWithArrayAud || '', {
      key: pemEncodedPublicKey,
      audience: 'https://my-resource.example.com',
    });

    expect(error).toBeDefined();
    expect(error?.message).toContain('Invalid JWT audience claim array');
  });

  it.each([
    ['a number', 123],
    ['an object', { aud: 'https://my-resource.example.com' }],
    ['an array with a non-string entry', ['https://my-resource.example.com', 42]],
  ])('rejects JWT when aud is %s and audience is configured', async (_name, aud) => {
    const { data: jwt } = await signJwt({ ...mockM2MJwtPayload, aud }, pemEncodedSignKey, {
      algorithm: mockJwtHeader.alg,
      header: mockJwtHeader,
    });

    const { errors: [error] = [] } = await verifyJwt(jwt || '', {
      key: pemEncodedPublicKey,
      audience: 'https://my-resource.example.com',
    });

    expect(error).toBeDefined();
    expect(error?.message).toContain('Expected a string or an array of strings');
  });

  it('rejects an expired JWT when clockSkewInMs is explicitly 0', async () => {
    vi.setSystemTime(new Date((mockJwtPayload.exp + 1) * 1000));
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: mockJwtPayload.iss,
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      clockSkewInMs: 0,
    };
    const { errors: [error] = [] } = await verifyJwt(mockJwt, inputVerifyJwtOptions);
    expect(error).toBeDefined();
    expect(error?.message).toContain('JWT is expired');
  });

  it('accepts a recently expired JWT within the default clock skew when clockSkewInMs is undefined', async () => {
    vi.setSystemTime(new Date((mockJwtPayload.exp + 1) * 1000));
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: mockJwtPayload.iss,
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
    };
    const { data } = await verifyJwt(mockJwt, inputVerifyJwtOptions);
    expect(data).toEqual(mockJwtPayload);
  });

  it('falls back to the default clock skew when clockSkewInMs is NaN', async () => {
    vi.setSystemTime(new Date((mockJwtPayload.exp + 1) * 1000));
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: mockJwtPayload.iss,
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      clockSkewInMs: Number.NaN,
    };
    const { data } = await verifyJwt(mockJwt, inputVerifyJwtOptions);
    expect(data).toEqual(mockJwtPayload);

    vi.setSystemTime(new Date((mockJwtPayload.exp + 60) * 1000));
    const { errors: [error] = [] } = await verifyJwt(mockJwt, inputVerifyJwtOptions);
    expect(error?.message).toContain('JWT is expired');
  });

  it('falls back to the default clock skew when clockSkewInMs is Infinity', async () => {
    vi.setSystemTime(new Date((mockJwtPayload.exp + 3600) * 1000));
    const inputVerifyJwtOptions = {
      key: mockJwks.keys[0],
      issuer: mockJwtPayload.iss,
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      clockSkewInMs: Number.POSITIVE_INFINITY,
    };
    const { errors: [error] = [] } = await verifyJwt(mockJwt, inputVerifyJwtOptions);
    expect(error?.message).toContain('JWT is expired');
  });
});
