import { http, HttpResponse } from 'msw';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { APIKey, IdPOAuthAccessToken, M2MToken } from '../../api';
import { MachineTokenVerificationError, MachineTokenVerificationErrorCode } from '../../errors';
import {
  createJwt,
  mockEcJwk,
  mockJwks,
  mockJwt,
  mockJwtPayload,
  mockM2MJwtPayload,
  mockOAuthAccessTokenJwtPayload,
  pemEncodedPublicKey,
  pemEncodedSignKey,
  signingJwks,
  someOtherPublicKey,
} from '../../fixtures';
import {
  mockSignedOAuthAccessTokenJwt,
  mockSignedOAuthAccessTokenJwtApplicationTyp,
  mockVerificationResults,
} from '../../fixtures/machine';
import { signJwt } from '../../jwt/signJwt';
import { server, validateHeaders } from '../../mock-server';
import { runtime } from '../../runtime';
import { JWT_CATEGORY_JWT_TEMPLATE, JWT_CATEGORY_M2M_TOKEN, JWT_CATEGORY_SESSION_TOKEN } from '../jwtCategories';
import { verifyMachineAuthToken, verifyToken } from '../verify';

async function createSignedOAuthJwt(
  payload: Record<string, unknown> = mockOAuthAccessTokenJwtPayload,
  typ: 'at+jwt' | 'application/at+jwt' | 'JWT' = 'at+jwt',
) {
  const { data } = await signJwt(payload, signingJwks, {
    algorithm: 'RS256',
    header: { typ, kid: 'ins_2GIoQhbUpy0hX7B2cVkuTMinXoD' },
  });
  return data!;
}

async function createSignedRs384SessionJwt() {
  const { data } = await signJwt({ ...mockJwtPayload }, pemEncodedSignKey, {
    algorithm: 'RS384',
    header: { typ: 'JWT', kid: 'ins_2GIoQhbUpy0hX7B2cVkuTMinXoD', cat: JWT_CATEGORY_SESSION_TOKEN },
  });
  return data!;
}

async function createRsaKeyPair(modulusLength: number) {
  const { privateKey, publicKey } = await runtime.crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const spki = new Uint8Array(await runtime.crypto.subtle.exportKey('spki', publicKey));
  const body = btoa(String.fromCharCode(...spki));
  const pem = `-----BEGIN PUBLIC KEY-----\n${body.match(/.{1,64}/g)!.join('\n')}\n-----END PUBLIC KEY-----`;
  const signingJwk = await runtime.crypto.subtle.exportKey('jwk', privateKey);
  return { body, pem, signingJwk };
}

async function createSignedSessionJwt(signingJwk: JsonWebKey, kid: string) {
  const { data } = await signJwt({ ...mockJwtPayload }, signingJwk, {
    algorithm: 'RS256',
    header: { typ: 'JWT', kid, cat: JWT_CATEGORY_SESSION_TOKEN },
  });
  return data!;
}

async function createSignedM2MJwt(
  payload: Record<string, unknown> = mockM2MJwtPayload,
  cat: string | null = JWT_CATEGORY_M2M_TOKEN,
) {
  const { data } = await signJwt(payload, signingJwks, {
    algorithm: 'RS256',
    header: { typ: 'JWT', kid: 'ins_2GIoQhbUpy0hX7B2cVkuTMinXoD', ...(cat !== null ? { cat } : {}) },
  });
  return data!;
}

describe('tokens.verify(token, options)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(mockJwtPayload.iat * 1000));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('verifies the provided session JWT', async () => {
    server.use(
      http.get(
        'https://api.clerk.test/v1/jwks',
        validateHeaders(() => {
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    const { data } = await verifyToken(mockJwt, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      skipJwksCache: true,
    });

    expect(data).toEqual(mockJwtPayload);
  });

  describe('when the JWKS also lists an EC key', () => {
    beforeEach(() => {
      server.use(
        http.get('https://api.clerk.test/v1/jwks', () => HttpResponse.json({ keys: [mockJwks.keys[0], mockEcJwk] })),
      );
    });

    it('verifies an RS256 session JWT', async () => {
      const { data, errors } = await verifyToken(mockJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
        skipJwksCache: true,
      });

      expect(errors).toBeUndefined();
      expect(data).toEqual(mockJwtPayload);
    });

    it('rejects an ES256 session JWT with token-invalid-algorithm', async () => {
      const { errors } = await verifyToken(createJwt({ header: { alg: 'ES256', kid: mockEcJwk.kid } }), {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
        skipJwksCache: true,
      });

      expect(errors?.[0].reason).toBe('token-invalid-algorithm');
    });
  });

  describe('with a jwtKey', () => {
    const kid = 'ins_jwt_key';
    let keyA: Awaited<ReturnType<typeof createRsaKeyPair>>;
    let keyB: Awaited<ReturnType<typeof createRsaKeyPair>>;
    let tokenA: string;
    let tokenB: string;

    beforeAll(async () => {
      [keyA, keyB] = await Promise.all([createRsaKeyPair(3072), createRsaKeyPair(3072)]);
    });

    beforeEach(async () => {
      [tokenA, tokenB] = await Promise.all([
        createSignedSessionJwt(keyA.signingJwk, kid),
        createSignedSessionJwt(keyB.signingJwk, kid),
      ]);
    });

    it('verifies a token signed by a 3072-bit key', async () => {
      const { data, errors } = await verifyToken(tokenA, { jwtKey: keyA.pem });

      expect(errors).toBeUndefined();
      expect(data).toEqual(mockJwtPayload);
    });

    it('verifies only the token signed by its own key when two keys share a kid', async () => {
      await expect(verifyToken(tokenA, { jwtKey: keyA.pem })).resolves.toMatchObject({ data: mockJwtPayload });
      await expect(verifyToken(tokenB, { jwtKey: keyB.pem })).resolves.toMatchObject({ data: mockJwtPayload });

      const { errors: errorsAB } = await verifyToken(tokenA, { jwtKey: keyB.pem });
      const { errors: errorsBA } = await verifyToken(tokenB, { jwtKey: keyA.pem });
      expect(errorsAB?.[0].reason).toBe('token-invalid-signature');
      expect(errorsBA?.[0].reason).toBe('token-invalid-signature');
    });

    it.each([
      ['a one-line PEM with literal \\n escapes', () => keyA.pem.replace(/\n/g, '\\n')],
      ['a one-line PEM with literal \\r\\n escapes', () => keyA.pem.replace(/\n/g, '\\r\\n')],
      ['a base64 body without PEM armor', () => keyA.body],
      ['a one-line PEM wrapped in double quotes', () => `"${keyA.pem.replace(/\n/g, '\\n')}"`],
      ['a PEM wrapped in single quotes', () => `'${keyA.pem}'`],
      ['a base64url body', () => keyA.body.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')],
    ])('verifies with %s', async (_label, jwtKey) => {
      const { data, errors } = await verifyToken(tokenA, { jwtKey: jwtKey() });

      expect(errors).toBeUndefined();
      expect(data).toEqual(mockJwtPayload);
    });

    it.each(['not-a-public-key', 'not-a-key'])('rejects the jwtKey %s with token-invalid-signature', async jwtKey => {
      const { errors } = await verifyToken(tokenA, { jwtKey });

      expect(errors?.[0].reason).toBe('token-invalid-signature');
    });

    it.each([
      ['comma-separated PEMs', () => `${keyA.pem},${keyB.pem}`],
      ['comma-separated one-line PEMs', () => `${keyA.pem},${keyB.pem}`.replace(/\n/g, '\\n')],
      ['comma-separated base64 bodies', () => `${keyA.body},${keyB.body}`],
      ['an array of PEMs', () => [keyA.pem, keyB.pem]],
    ])('verifies a token signed by either key in %s', async (_label, jwtKey) => {
      await expect(verifyToken(tokenA, { jwtKey: jwtKey() })).resolves.toMatchObject({ data: mockJwtPayload });
      await expect(verifyToken(tokenB, { jwtKey: jwtKey() })).resolves.toMatchObject({ data: mockJwtPayload });
    });

    it('verifies tokens from a 2048-bit key and a 3072-bit key pinned together', async () => {
      const token2048 = await createSignedSessionJwt(signingJwks, kid);
      const jwtKey = `${pemEncodedPublicKey},${keyA.pem}`;

      await expect(verifyToken(token2048, { jwtKey })).resolves.toMatchObject({ data: mockJwtPayload });
      await expect(verifyToken(tokenA, { jwtKey })).resolves.toMatchObject({ data: mockJwtPayload });
    });

    it.each(['not-a-public-key', 'not-a-key', ''])(
      'skips the jwtKey entry %j and verifies with the next key',
      async entry => {
        await expect(verifyToken(tokenA, { jwtKey: `${entry},${keyA.pem}` })).resolves.toMatchObject({
          data: mockJwtPayload,
        });
      },
    );

    it('skips a missing jwtKey array entry and verifies with the next key', async () => {
      const jwtKey = [undefined as unknown as string, keyA.pem];

      await expect(verifyToken(tokenA, { jwtKey })).resolves.toMatchObject({ data: mockJwtPayload });
    });

    it('rejects a token signed by none of the jwtKey entries with token-invalid-signature', async () => {
      const { errors } = await verifyToken(tokenA, { jwtKey: `${keyB.pem},${pemEncodedPublicKey}` });

      expect(errors?.[0].reason).toBe('token-invalid-signature');
    });
  });

  describe('when a pinned jwtKey and secretKey are both set', () => {
    let jwksRequests: number;

    beforeEach(() => {
      jwksRequests = 0;
      server.use(
        http.get('https://api.clerk.test/v1/jwks', () => {
          jwksRequests++;
          return HttpResponse.json(mockJwks);
        }),
      );
    });

    it('verifies an RS384 token with the pinned jwtKey without fetching JWKS', async () => {
      const { data, errors } = await verifyToken(await createSignedRs384SessionJwt(), {
        apiUrl: 'https://api.clerk.test',
        jwtKey: pemEncodedPublicKey,
        secretKey: 'a-valid-key',
        skipJwksCache: true,
      });

      expect(errors).toBeUndefined();
      expect(data).toEqual(mockJwtPayload);
      expect(jwksRequests).toBe(0);
    });

    it('does not fetch JWKS when the pinned jwtKey fails the signature check', async () => {
      const { errors } = await verifyToken(mockJwt, {
        apiUrl: 'https://api.clerk.test',
        jwtKey: someOtherPublicKey,
        secretKey: 'a-valid-key',
        skipJwksCache: true,
      });

      expect(errors?.[0].reason).toBe('token-invalid-signature');
      expect(jwksRequests).toBe(0);
    });

    it('does not fetch JWKS when no key in a comma-separated jwtKey verifies the token', async () => {
      const { errors } = await verifyToken(mockJwt, {
        apiUrl: 'https://api.clerk.test',
        jwtKey: `not-a-key,${someOtherPublicKey}`,
        secretKey: 'a-valid-key',
        skipJwksCache: true,
      });

      expect(errors?.[0].reason).toBe('token-invalid-signature');
      expect(jwksRequests).toBe(0);
    });

    it.each([
      ['an empty array', []],
      ['an array of unset values', [undefined as unknown as string, undefined as unknown as string]],
      ['an array of empty strings', ['', '']],
    ])('verifies with the JWKS like an unset jwtKey when jwtKey is %s', async (_label, jwtKey) => {
      const { data, errors } = await verifyToken(mockJwt, {
        apiUrl: 'https://api.clerk.test',
        jwtKey,
        secretKey: 'a-valid-key',
        skipJwksCache: true,
      });

      expect(errors).toBeUndefined();
      expect(data).toEqual(mockJwtPayload);
      expect(jwksRequests).toBe(1);
    });

    it('verifies an M2M JWT with the second key of a comma-separated jwtKey without fetching JWKS', async () => {
      const result = await verifyMachineAuthToken(await createSignedM2MJwt(), {
        apiUrl: 'https://api.clerk.test',
        jwtKey: `${someOtherPublicKey},${pemEncodedPublicKey}`,
        secretKey: 'a-valid-key',
      });

      expect(result.errors).toBeUndefined();
      expect(result.tokenType).toBe('m2m_token');
      expect(jwksRequests).toBe(0);
    });
  });

  it('continues accepting session JWTs without aud when audience is configured', async () => {
    server.use(http.get('https://api.clerk.test/v1/jwks', () => HttpResponse.json(mockJwks)));

    const result = await verifyToken(mockJwt, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
      audience: 'https://resource.example.com',
    });

    expect(result.data).toEqual(mockJwtPayload);
    expect(result.errors).toBeUndefined();
  });

  it('rejects the token when the provided issuer option does not match the iss claim', async () => {
    server.use(
      http.get(
        'https://api.clerk.test/v1/jwks',
        validateHeaders(() => {
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    const { data, errors } = await verifyToken(mockJwt, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      issuer: 'https://clerk.another-app.com',
      skipJwksCache: true,
    });

    expect(data).toBeUndefined();
    expect(errors?.[0].reason).toBe('token-invalid-issuer');
  });

  it('verifies the token by fetching the JWKs from Backend API when secretKey is provided', async () => {
    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(() => {
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    const { data } = await verifyToken(mockJwt, {
      secretKey: 'a-valid-key',
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      skipJwksCache: true,
    });

    expect(data).toEqual(mockJwtPayload);
  });

  it('returns signature error before claims error when both are invalid', async () => {
    server.use(
      http.get(
        'https://api.clerk.test/v1/jwks',
        validateHeaders(() => {
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    // Create a JWT with expired claims AND an invalid signature
    const expiredJwt = createJwt({
      payload: { ...mockJwtPayload, exp: mockJwtPayload.iat - 100 },
    });

    const { errors } = await verifyToken(expiredJwt, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
      authorizedParties: ['https://accounts.inspired.puma-74.lcl.dev'],
      skipJwksCache: true,
    });

    expect(errors).toBeDefined();
    expect(errors?.[0].message).toContain('signature');
  });

  it('rejects a JWT tagged with the M2M category before key resolution (AISEC-91)', async () => {
    // Non-machine `sub` isolates the category guard from the sub-based machine-JWT check;
    // no jwks server is mocked, proving the guard fires before any network call.
    const token = await createSignedM2MJwt({ ...mockM2MJwtPayload, sub: mockJwtPayload.sub });

    const { data, errors } = await verifyToken(token, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
      skipJwksCache: true,
    });

    expect(data).toBeUndefined();
    expect(errors?.[0].reason).toBe('token-invalid');
    expect(errors?.[0].message).toBe('Invalid session token category.');
  });

  it('rejects an OIDC id_token, which carries no cat header, before key resolution (AISEC-21)', async () => {
    const { azp: _azp, ...payloadWithoutAzp } = mockJwtPayload;
    const token = await createSignedM2MJwt({ ...payloadWithoutAzp, aud: 'client_2VTWUzvGC5UhdJCNx6xG1D98edc' }, null);

    const { data, errors } = await verifyToken(token, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
      skipJwksCache: true,
    });

    expect(data).toBeUndefined();
    expect(errors?.[0].reason).toBe('token-invalid');
    expect(errors?.[0].message).toBe('Invalid session token category.');
  });

  it('still verifies a JWT-template token for direct callers', async () => {
    server.use(http.get('https://api.clerk.test/v1/jwks', () => HttpResponse.json(mockJwks)));
    const { sid: _sid, ...payloadWithoutSid } = mockJwtPayload;
    const token = await createSignedM2MJwt(payloadWithoutSid, JWT_CATEGORY_JWT_TEMPLATE);

    const { data, errors } = await verifyToken(token, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
      skipJwksCache: true,
    });

    expect(errors).toBeUndefined();
    expect(data).toEqual(payloadWithoutSid);
  });

  it.each(['at+jwt', 'application/at+jwt'] as const)(
    'rejects an OAuth JWT access token with typ %s and points to authenticateRequest',
    async typ => {
      const token = await createSignedOAuthJwt(mockOAuthAccessTokenJwtPayload, typ);

      const { data, errors } = await verifyToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
        skipJwksCache: true,
      });

      expect(data).toBeUndefined();
      expect(errors?.[0].reason).toBe('token-invalid');
      expect(errors?.[0].message).toBe(
        "OAuth access tokens cannot be verified with verifyToken(). Use authenticateRequest(request, { acceptsToken: 'oauth_token', audience }) instead.",
      );
      expect(errors?.[0].action).toBeUndefined();
    },
  );

  it('keeps the category error for a non-OAuth token when headerType requests OAuth types', async () => {
    const uncategorizedJwt = await createSignedOAuthJwt(mockOAuthAccessTokenJwtPayload, 'JWT');

    const { data, errors } = await verifyToken(uncategorizedJwt, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
      headerType: ['at+jwt', 'application/at+jwt'],
      skipJwksCache: true,
    });

    expect(data).toBeUndefined();
    expect(errors?.[0].reason).toBe('token-invalid');
    expect(errors?.[0].message).toBe('Invalid session token category.');
  });

  it('still verifies a session JWT when headerType includes JWT alongside OAuth types', async () => {
    server.use(http.get('https://api.clerk.test/v1/jwks', () => HttpResponse.json(mockJwks)));

    const { data, errors } = await verifyToken(mockJwt, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
      headerType: ['JWT', 'at+jwt'],
      skipJwksCache: true,
    });

    expect(errors).toBeUndefined();
    expect(data).toEqual(mockJwtPayload);
  });
});

describe('tokens.verifyMachineAuthToken(token, options)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const now = new Date(2023, 0, 1).getTime();
    vi.setSystemTime(now);
  });

  afterEach(() => {
    vi.useRealTimers();
    server.resetHandlers();
  });

  it('verifies provided API key', async () => {
    const token = 'ak_LCWGdaM8mv8K4PC/57IICZQXAeWfCgF30DZaFXHoGn9=';

    server.use(
      http.post(
        'https://api.clerk.test/api_keys/verify',
        validateHeaders(() => {
          return HttpResponse.json(mockVerificationResults.api_key);
        }),
      ),
    );

    const result = await verifyMachineAuthToken(token, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
    });

    expect(result.tokenType).toBe('api_key');
    expect(result.data).toBeDefined();
    expect(result.errors).toBeUndefined();

    const data = result.data as APIKey;
    expect(data.id).toBe('ak_ey966f1b1xf93586b2debdcadb0b3bd1');
    expect(data.name).toBe('my-api-key');
    expect(data.subject).toBe('user_2vYVtestTESTtestTESTtestTESTtest');
    expect(data.scopes).toEqual(['read:foo', 'write:bar']);
    expect(data.claims).toEqual({ foo: 'bar' });
  });

  it('verifies provided Machine token with instance secret key', async () => {
    const token = 'mt_8XOIucKvqHVr5tYP123456789abcdefghij';

    server.use(
      http.post(
        'https://api.clerk.test/m2m_tokens/verify',
        validateHeaders(() => {
          return HttpResponse.json(mockVerificationResults.m2m_token);
        }),
      ),
    );

    const result = await verifyMachineAuthToken(token, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
    });

    expect(result.tokenType).toBe('m2m_token');
    expect(result.data).toBeDefined();
    expect(result.errors).toBeUndefined();

    const data = result.data as M2MToken;
    expect(data.id).toBe('mt_ey966f1b1xf93586b2debdcadb0b3bd1');
    expect(data.subject).toBe('mch_2vYVtestTESTtestTESTtestTESTtest');
    expect(data.claims).toEqual({ foo: 'bar' });
    expect(data.scopes).toEqual(['mch_1xxxxx', 'mch_2xxxxx']);
  });

  it('verifies provided Machine token with machine secret', async () => {
    const token = 'mt_8XOIucKvqHVr5tYP123456789abcdefghij';

    server.use(
      http.post(
        'https://api.clerk.test/m2m_tokens/verify',
        validateHeaders(({ request }) => {
          expect(request.headers.get('Authorization')).toBe('Bearer ak_xxxxx');
          return HttpResponse.json(mockVerificationResults.m2m_token);
        }),
      ),
    );

    const result = await verifyMachineAuthToken(token, {
      apiUrl: 'https://api.clerk.test',
      // @ts-expect-error: Machine secret key is only visible in createClerkClient()
      machineSecretKey: 'ak_xxxxx',
    });

    expect(result.tokenType).toBe('m2m_token');
    expect(result.data).toBeDefined();
    expect(result.errors).toBeUndefined();

    const data = result.data as M2MToken;
    expect(data.id).toBe('mt_ey966f1b1xf93586b2debdcadb0b3bd1');
    expect(data.subject).toBe('mch_2vYVtestTESTtestTESTtestTESTtest');
    expect(data.claims).toEqual({ foo: 'bar' });
    expect(data.scopes).toEqual(['mch_1xxxxx', 'mch_2xxxxx']);
  });

  it.each([
    { aud: undefined },
    { aud: [] },
    { aud: ['https://my-resource.example.com'] },
    { aud: ['https://my-resource.example.com', 'https://other-resource.example.com'] },
  ])('verifies opaque OAuth token with aud=$aud', async ({ aud }) => {
    const token = 'oat_8XOIucKvqHVr5tYP123456789abcdefghij';

    server.use(
      http.post(
        'https://api.clerk.test/oauth_applications/access_tokens/verify',
        validateHeaders(() => {
          return HttpResponse.json({ ...mockVerificationResults.oauth_token, ...(aud === undefined ? {} : { aud }) });
        }),
      ),
    );

    const result = await verifyMachineAuthToken(token, {
      apiUrl: 'https://api.clerk.test',
      secretKey: 'a-valid-key',
    });

    expect(result.tokenType).toBe('oauth_token');
    expect(result.data).toBeDefined();
    expect(result.errors).toBeUndefined();

    const data = result.data as IdPOAuthAccessToken;
    expect(data.id).toBe('oat_2VTWUzvGC5UhdJCNx6xG1D98edc');
    expect(data.subject).toBe('user_2vYVtestTESTtestTESTtestTESTtest');
    expect(data.scopes).toEqual(['read:foo', 'write:bar']);
    expect(data.aud).toEqual(aud);
  });

  describe.each(['opaque', 'at+jwt', 'application/at+jwt'] as const)('%s OAuth token actor', format => {
    const chainedAct = {
      iss: 'https://clerk.oauth.example.test',
      sub: 'client_exchanging',
      act: { iss: 'https://clerk.oauth.example.test', sub: 'client_subject' },
    };

    beforeEach(() => {
      vi.setSystemTime(new Date(mockOAuthAccessTokenJwtPayload.iat * 1000));
    });

    async function verifyWithAct(act: unknown) {
      let token: string;
      if (format === 'opaque') {
        token = 'oat_8XOIucKvqHVr5tYP123456789abcdefghij';
        server.use(
          http.post('https://api.clerk.test/oauth_applications/access_tokens/verify', () =>
            HttpResponse.json({
              object: 'clerk_idp_oauth_access_token',
              ...mockVerificationResults.oauth_token,
              ...(act === undefined ? {} : { act }),
            }),
          ),
        );
      } else {
        server.use(http.get('https://api.clerk.test/v1/jwks', () => HttpResponse.json(mockJwks)));
        token = await createSignedOAuthJwt({ ...mockOAuthAccessTokenJwtPayload, act }, format);
      }

      const result = await verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.errors).toBeUndefined();
      return (result.data as IdPOAuthAccessToken).act;
    }

    it.each([{ act: undefined }, { act: { sub: 'client_exchanging' } }, { act: chainedAct }])(
      'returns act=$act',
      async ({ act }) => {
        expect(await verifyWithAct(act)).toEqual(act);
      },
    );

    it('keeps only iss, sub, and one nested actor', async () => {
      const act = await verifyWithAct({
        ...chainedAct,
        extra: 'dropped',
        act: { ...chainedAct.act, extra: 'dropped', act: { sub: 'client_deeper' } },
      });

      expect(act).toStrictEqual(chainedAct);
    });

    it.each([{ act: 'client_exchanging' }, { act: { iss: 'https://clerk.oauth.example.test' } }, { act: { sub: 42 } }])(
      'drops malformed act=$act',
      async ({ act }) => {
        expect(await verifyWithAct(act)).toBeUndefined();
      },
    );
  });

  describe.each(['opaque', 'at+jwt', 'application/at+jwt'] as const)('%s OAuth token organization claims', format => {
    beforeEach(() => {
      vi.setSystemTime(new Date(mockOAuthAccessTokenJwtPayload.iat * 1000));
    });

    async function verifyWithOrgClaims(claims: Record<string, unknown>) {
      let token: string;
      if (format === 'opaque') {
        token = 'oat_8XOIucKvqHVr5tYP123456789abcdefghij';
        server.use(
          http.post('https://api.clerk.test/oauth_applications/access_tokens/verify', () =>
            HttpResponse.json({
              object: 'clerk_idp_oauth_access_token',
              ...mockVerificationResults.oauth_token,
              ...claims,
            }),
          ),
        );
      } else {
        server.use(http.get('https://api.clerk.test/v1/jwks', () => HttpResponse.json(mockJwks)));
        token = await createSignedOAuthJwt({ ...mockOAuthAccessTokenJwtPayload, ...claims }, format);
      }

      const result = await verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.errors).toBeUndefined();
      return result.data as IdPOAuthAccessToken;
    }

    it('returns orgId and grantedOrgs, dropping extra keys from each granted org', async () => {
      const token = await verifyWithOrgClaims({
        org_id: 'org_1',
        granted_orgs: [
          { id: 'org_1', name: 'Acme' },
          { id: 'org_2', name: 'Globex', slug: 'x' },
        ],
      });

      expect(token.orgId).toBe('org_1');
      expect(token.grantedOrgs).toStrictEqual([
        { id: 'org_1', name: 'Acme' },
        { id: 'org_2', name: 'Globex' },
      ]);
    });

    it('returns orgId without grantedOrgs when only org_id is present', async () => {
      const token = await verifyWithOrgClaims({ org_id: 'org_1' });

      expect(token.orgId).toBe('org_1');
      expect(token.grantedOrgs).toBeUndefined();
    });

    it('returns neither orgId nor grantedOrgs when both are absent', async () => {
      const token = await verifyWithOrgClaims({});

      expect(token.orgId).toBeUndefined();
      expect(token.grantedOrgs).toBeUndefined();
    });

    it.each([
      { name: 'non-string org_id', claims: { org_id: 123, granted_orgs: 'x' } },
      { name: 'malformed granted org entries', claims: { granted_orgs: [{ id: 1 }, null] } },
      {
        name: 'one malformed entry next to a valid one',
        claims: {
          granted_orgs: [
            { id: 'org_1', name: 'Acme' },
            { id: 7, name: 'Globex' },
          ],
        },
      },
      { name: 'an entry with an empty id', claims: { granted_orgs: [{ id: '', name: 'Acme' }] } },
    ])('drops malformed org claims ($name)', async ({ claims }) => {
      const token = await verifyWithOrgClaims(claims);

      expect(token.orgId).toBeUndefined();
      expect(token.grantedOrgs).toBeUndefined();
    });
  });

  describe.each(['opaque', 'at+jwt', 'application/at+jwt'] as const)('%s OAuth token audience verification', format => {
    const audience = 'https://resource.example.com';
    const otherAudience = 'https://other.example.com';

    beforeEach(() => {
      vi.setSystemTime(new Date(mockOAuthAccessTokenJwtPayload.iat * 1000));
    });

    async function verifyWithAudience(aud: unknown, audience?: string | string[]) {
      let token: string;
      if (format === 'opaque') {
        token = 'oat_8XOIucKvqHVr5tYP123456789abcdefghij';
        server.use(
          http.post('https://api.clerk.test/oauth_applications/access_tokens/verify', () => {
            return HttpResponse.json({ ...mockVerificationResults.oauth_token, aud });
          }),
        );
      } else {
        server.use(http.get('https://api.clerk.test/v1/jwks', () => HttpResponse.json(mockJwks)));
        token = await createSignedOAuthJwt({ ...mockOAuthAccessTokenJwtPayload, aud }, format);
      }

      return verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
        audience,
      });
    }

    it.each([
      { aud: audience, audience },
      { aud: audience, audience: [otherAudience, audience] },
      { aud: [otherAudience, audience], audience },
      { aud: [otherAudience, audience], audience: [audience] },
      { aud: undefined, audience: undefined },
      { aud: undefined, audience: '' },
      { aud: undefined, audience: [] },
      { aud: '', audience: undefined },
      { aud: [], audience: undefined },
      { aud: otherAudience, audience: undefined },
      { aud: otherAudience, audience: '' },
      { aud: otherAudience, audience: [] },
    ])('accepts aud=$aud with audience=$audience', async ({ aud, audience }) => {
      const result = await verifyWithAudience(aud, audience);

      expect(result.tokenType).toBe('oauth_token');
      expect(result.data).toBeDefined();
      expect(result.errors).toBeUndefined();
    });

    it.each([
      { aud: otherAudience, audience },
      { aud: otherAudience, audience: [audience] },
      { aud: [otherAudience], audience },
      { aud: [otherAudience], audience: [audience] },
      { aud: `${audience}/other`, audience },
      { aud: audience.toUpperCase(), audience },
    ])('rejects aud=$aud with audience=$audience', async ({ aud, audience }) => {
      const result = await verifyWithAudience(aud, audience);

      expect(result.tokenType).toBe('oauth_token');
      expect(result.data).toBeUndefined();
      expect(result.errors).toHaveLength(1);
      expect(result.errors![0]).toBeInstanceOf(MachineTokenVerificationError);
      expect(result.errors![0]).toMatchObject({
        code: MachineTokenVerificationErrorCode.TokenVerificationFailed,
        message: expect.stringContaining('OAuth audience mismatch'),
      });
    });

    it.each([undefined, null, '', [], [''], [audience, ''], 42, true, {}, [audience, 42]].map(aud => ({ aud })))(
      'rejects missing, empty, or malformed aud=$aud when audience is configured',
      async ({ aud }) => {
        const result = await verifyWithAudience(aud, audience);

        expect(result.tokenType).toBe('oauth_token');
        expect(result.data).toBeUndefined();
        expect(result.errors).toHaveLength(1);
        expect(result.errors![0]).toBeInstanceOf(MachineTokenVerificationError);
        expect(result.errors![0]).toMatchObject({
          code: MachineTokenVerificationErrorCode.TokenVerificationFailed,
          message: expect.stringContaining('Invalid OAuth audience claim'),
        });
      },
    );

    it('rejects missing aud when audience is an array', async () => {
      const result = await verifyWithAudience(undefined, [audience]);

      expect(result.data).toBeUndefined();
      expect(result.errors?.[0].code).toBe(MachineTokenVerificationErrorCode.TokenVerificationFailed);
    });
  });

  describe('handles API errors for API keys', () => {
    it('handles invalid token', async () => {
      const token = 'ak_invalid_token';

      server.use(
        http.post('https://api.clerk.test/api_keys/verify', () => {
          return HttpResponse.json({}, { status: 404 });
        }),
      );

      const result = await verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.tokenType).toBe('api_key');
      expect(result.data).toBeUndefined();
      expect(result.errors).toBeDefined();
      expect(result.errors?.[0].message).toBe('API key not found');
      expect(result.errors?.[0].code).toBe('token-invalid');
    });

    it('handles unexpected error', async () => {
      const token = 'ak_ey966f1b1xf93586b2debdcadb0b3bd1';

      server.use(
        http.post('https://api.clerk.test/api_keys/verify', () => {
          return HttpResponse.json({}, { status: 500 });
        }),
      );

      const result = await verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.tokenType).toBe('api_key');
      expect(result.data).toBeUndefined();
      expect(result.errors).toBeDefined();
      expect(result.errors?.[0].message).toBe('Unexpected error');
      expect(result.errors?.[0].code).toBe('unexpected-error');
    });
  });

  describe('handles API errors for M2M tokens', () => {
    it('handles invalid token', async () => {
      const token = 'mt_invalid_token';

      server.use(
        http.post('https://api.clerk.test/m2m_tokens/verify', () => {
          return HttpResponse.json({}, { status: 404 });
        }),
      );

      const result = await verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.tokenType).toBe('m2m_token');
      expect(result.data).toBeUndefined();
      expect(result.errors).toBeDefined();
      expect(result.errors?.[0].message).toBe('Machine token not found');
      expect(result.errors?.[0].code).toBe('token-invalid');
    });

    it('handles unexpected error', async () => {
      const token = 'mt_ey966f1b1xf93586b2debdcadb0b3bd1';

      server.use(
        http.post('https://api.clerk.test/m2m_tokens/verify', () => {
          return HttpResponse.json({}, { status: 500 });
        }),
      );

      const result = await verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.tokenType).toBe('m2m_token');
      expect(result.data).toBeUndefined();
      expect(result.errors).toBeDefined();
      expect(result.errors?.[0].message).toBe('Unexpected error');
      expect(result.errors?.[0].code).toBe('unexpected-error');
    });
  });

  describe('handles API errors for OAuth tokens', () => {
    it('handles invalid token', async () => {
      const token = 'oat_invalid_token';

      server.use(
        http.post('https://api.clerk.test/oauth_applications/access_tokens/verify', () => {
          return HttpResponse.json({}, { status: 404 });
        }),
      );

      const result = await verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.tokenType).toBe('oauth_token');
      expect(result.data).toBeUndefined();
      expect(result.errors).toBeDefined();
      expect(result.errors?.[0].message).toBe('OAuth token not found');
      expect(result.errors?.[0].code).toBe('token-invalid');
    });

    it('handles unexpected error', async () => {
      const token = 'oat_8XOIucKvqHVr5tYP123456789abcdefghij';

      server.use(
        http.post('https://api.clerk.test/oauth_applications/access_tokens/verify', () => {
          return HttpResponse.json({}, { status: 500 });
        }),
      );

      const result = await verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.tokenType).toBe('oauth_token');
      expect(result.data).toBeUndefined();
      expect(result.errors).toBeDefined();
      expect(result.errors?.[0].message).toBe('Unexpected error');
      expect(result.errors?.[0].code).toBe('unexpected-error');
    });

    it('preserves API error message and status for non-401/404 responses', async () => {
      const token = 'oat_8XOIucKvqHVr5tYP123456789abcdefghij';

      server.use(
        http.post('https://api.clerk.test/oauth_applications/access_tokens/verify', () => {
          return HttpResponse.json({ errors: [{ message: 'Access denied' }] }, { status: 403 });
        }),
      );

      const result = await verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.tokenType).toBe('oauth_token');
      expect(result.data).toBeUndefined();
      expect(result.errors).toHaveLength(1);
      expect(result.errors?.[0]).toMatchObject({
        code: 'unexpected-error',
        message: 'Access denied',
        status: 403,
      });
    });
  });

  describe('verifyOAuthToken with JWT', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(mockJwtPayload.iat * 1000));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('verifies a valid OAuth JWT', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const result = await verifyMachineAuthToken(mockSignedOAuthAccessTokenJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.tokenType).toBe('oauth_token');
      expect(result.data).toBeDefined();
      expect(result.errors).toBeUndefined();

      const data = result.data as IdPOAuthAccessToken;
      expect(data.id).toBe('oat_2xKa9Bgv7NxMRDFyQw8LpZ3cTmU1vHjE');
      expect(data.clientId).toBe('client_2VTWUzvGC5UhdJCNx6xG1D98edc');
      expect(data.type).toBe('oauth_token');
      expect(data.subject).toBe('user_2vYVtestTESTtestTESTtestTESTtest');
      expect(data.scopes).toEqual(['read:foo', 'write:bar']);
      expect(data.aud).toBeUndefined();
      // Timestamps are exposed in milliseconds, matching M2MToken and the API JSON shape
      expect(data.expiration).toBe(mockOAuthAccessTokenJwtPayload.exp * 1000);
      expect(data.createdAt).toBe(mockOAuthAccessTokenJwtPayload.iat * 1000);
      expect(data.updatedAt).toBe(mockOAuthAccessTokenJwtPayload.iat * 1000);
    });

    it('fails if JWT type is not at+jwt or application/at+jwt', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const oauthJwt = await createSignedOAuthJwt(mockOAuthAccessTokenJwtPayload, 'JWT');

      const result = await verifyMachineAuthToken(oauthJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.errors).toBeDefined();
      expect(result.errors?.[0].message).toContain('Invalid JWT type');
    });

    it('verifies JWT with typ application/at+jwt', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const result = await verifyMachineAuthToken(mockSignedOAuthAccessTokenJwtApplicationTyp, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.tokenType).toBe('oauth_token');
      expect(result.errors).toBeUndefined();
    });

    it('handles invalid JWT format', async () => {
      const invalidJwt = 'invalid.jwt.token';

      const result = await verifyMachineAuthToken(invalidJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.errors).toBeDefined();
    });

    it('rejects JWT with alg: none', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const oauthJwt = createJwt({
        header: { typ: 'at+jwt', alg: 'none', kid: 'ins_2GIoQhbUpy0hX7B2cVkuTMinXoD' },
        payload: mockOAuthAccessTokenJwtPayload,
      });

      const result = await verifyMachineAuthToken(oauthJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.errors).toBeDefined();
      expect(result.errors?.[0].message).toContain('Invalid JWT algorithm');
    });

    it('rejects expired JWT', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const expiredPayload = {
        ...mockOAuthAccessTokenJwtPayload,
        exp: mockOAuthAccessTokenJwtPayload.iat - 100,
      };

      const oauthJwt = await createSignedOAuthJwt(expiredPayload);

      const result = await verifyMachineAuthToken(oauthJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.errors).toBeDefined();
      expect(result.errors?.[0].message).toContain('expired');
    });

    // Regression: `decodedResult.payload.sub.startsWith(...)` previously threw a
    // TypeError for a missing or non-string `sub` before OAuth verification ran, so a
    // crafted at+jwt bearer token surfaced as an unhandled error in request auth.
    it.each([
      ['a missing', undefined],
      ['a null', null],
      ['a numeric', 123],
      ['an object', {}],
    ] as Array<[string, unknown]>)(
      'classifies an at+jwt token with %s sub as OAuth instead of throwing',
      async (_label, sub) => {
        server.use(
          http.get(
            'https://api.clerk.test/v1/jwks',
            validateHeaders(() => {
              return HttpResponse.json(mockJwks);
            }),
          ),
        );

        const payload: Record<string, unknown> = { ...mockOAuthAccessTokenJwtPayload };
        if (sub === undefined) {
          delete payload.sub;
        } else {
          payload.sub = sub;
        }

        const oauthJwt = await createSignedOAuthJwt(payload, 'at+jwt');

        const result = await verifyMachineAuthToken(oauthJwt, {
          apiUrl: 'https://api.clerk.test',
          secretKey: 'a-valid-key',
        });

        // Reaching a typed OAuth result proves the M2M `sub` check no longer throws.
        expect(result.tokenType).toBe('oauth_token');
      },
    );

    it.each([
      { aud: 'https://my-resource.example.com' },
      { aud: ['https://my-resource.example.com', 'https://other-resource.example.com'] },
    ])('verifies OAuth JWT with a matching resource audience aud=$aud', async ({ aud }) => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const audience = 'https://my-resource.example.com';
      const oauthJwt = await createSignedOAuthJwt({
        ...mockOAuthAccessTokenJwtPayload,
        aud,
      });

      const result = await verifyMachineAuthToken(oauthJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
        audience,
      });

      expect(result.tokenType).toBe('oauth_token');
      expect(result.data).toMatchObject({
        aud: [aud].flat(),
        scopes: ['read:foo', 'write:bar'],
      });
      expect(result.errors).toBeUndefined();
    });

    it('rejects OAuth JWT with a mismatched RFC 8707 resource audience', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const oauthJwt = await createSignedOAuthJwt({
        ...mockOAuthAccessTokenJwtPayload,
        aud: 'https://attacker.example.com',
      });

      const result = await verifyMachineAuthToken(oauthJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
        audience: 'https://my-resource.example.com',
      });

      expect(result.tokenType).toBe('oauth_token');
      expect(result.data).toBeUndefined();
      expect(result.errors).toHaveLength(1);
      expect(result.errors![0]).toMatchInlineSnapshot(
        `[MachineTokenVerificationError: OAuth audience mismatch. Verification expected audience ["https://my-resource.example.com"], but incoming token has aud "https://attacker.example.com".]`,
      );
    });
  });

  describe('verifyM2MToken with JWT', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(mockM2MJwtPayload.iat * 1000));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('verifies a valid M2M JWT', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const m2mJwt = await createSignedM2MJwt();

      const result = await verifyMachineAuthToken(m2mJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.tokenType).toBe('m2m_token');
      expect(result.data).toBeDefined();
      expect(result.errors).toBeUndefined();

      const data = result.data as M2MToken;
      expect(data.id).toBe('mt_2xKa9Bgv7NxMRDFyQw8LpZ3cTmU1vHjE');
      expect(data.subject).toBe('mch_2vYVtestTESTtestTESTtestTESTtest');
      expect(data.scopes).toEqual(['mch_1xxxxx', 'mch_2xxxxx']);
    });

    it('continues accepting M2M JWTs without aud when audience is configured', async () => {
      server.use(http.get('https://api.clerk.test/v1/jwks', () => HttpResponse.json(mockJwks)));
      const token = await createSignedM2MJwt({ ...mockM2MJwtPayload, aud: undefined });

      const result = await verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
        audience: 'https://resource.example.com',
      });

      expect(result.tokenType).toBe('m2m_token');
      expect(result.data).toBeDefined();
      expect(result.errors).toBeUndefined();
    });

    it('rejects an M2M JWT whose aud does not include the configured audience', async () => {
      server.use(http.get('https://api.clerk.test/v1/jwks', () => HttpResponse.json(mockJwks)));
      const token = await createSignedM2MJwt();

      const result = await verifyMachineAuthToken(token, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
        audience: 'mch_3xxxxx',
      });

      expect(result.tokenType).toBe('m2m_token');
      expect(result.data).toBeUndefined();
      expect(result.errors?.[0].code).toBe('token-verification-failed');
      expect(result.errors?.[0].message).toContain('Invalid JWT audience claim array (aud)');
    });

    it('ignores a session-token issuer option when verifying an M2M JWT', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const m2mJwt = await createSignedM2MJwt();

      const result = await verifyMachineAuthToken(m2mJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
        issuer: 'https://clerk.inspired.puma-74.lcl.dev',
      });

      expect(result.tokenType).toBe('m2m_token');
      expect(result.errors).toBeUndefined();
      expect(result.data).toBeDefined();
    });

    it('rejects M2M JWT with alg: none', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const m2mJwt = createJwt({
        header: { typ: 'JWT', alg: 'none', kid: 'ins_2GIoQhbUpy0hX7B2cVkuTMinXoD', cat: JWT_CATEGORY_M2M_TOKEN },
        payload: mockM2MJwtPayload,
      });

      const result = await verifyMachineAuthToken(m2mJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.errors).toBeDefined();
      expect(result.errors?.[0].message).toContain('Invalid JWT algorithm');
    });

    it('rejects expired M2M JWT', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const expiredPayload = {
        ...mockM2MJwtPayload,
        exp: mockM2MJwtPayload.iat - 100,
      };

      const m2mJwt = await createSignedM2MJwt(expiredPayload);

      const result = await verifyMachineAuthToken(m2mJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.errors).toBeDefined();
      expect(result.errors?.[0].message).toContain('expired');
    });

    it('verifies a valid M2M JWT with no cat header (rollout window)', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/jwks',
          validateHeaders(() => {
            return HttpResponse.json(mockJwks);
          }),
        ),
      );

      const m2mJwt = await createSignedM2MJwt(mockM2MJwtPayload, null);

      const result = await verifyMachineAuthToken(m2mJwt, {
        apiUrl: 'https://api.clerk.test',
        secretKey: 'a-valid-key',
      });

      expect(result.errors).toBeUndefined();
      expect(result.tokenType).toBe('m2m_token');
    });

    describe.each([
      ['session-token', JWT_CATEGORY_SESSION_TOKEN],
      ['jwt-template', JWT_CATEGORY_JWT_TEMPLATE],
      ['unknown', 'cl_some_future_unknown_cat'],
    ])('rejects M2M JWT masquerading with a non-M2M cat', (label, cat) => {
      it(`rejects cat=${label} without attempting signature verification`, async () => {
        // No JWKS handler registered: if the cat check did not short-circuit,
        // resolveKeyAndVerifyJwt would attempt a JWKS fetch and the failure
        // message would differ from the category error below.
        const m2mJwt = await createSignedM2MJwt(mockM2MJwtPayload, cat);

        const result = await verifyMachineAuthToken(m2mJwt, {
          apiUrl: 'https://api.clerk.test',
          secretKey: 'a-valid-key',
        });

        expect(result.tokenType).toBe('m2m_token');
        expect(result.errors).toBeDefined();
        expect(result.errors?.[0].code).toBe('token-invalid');
      });
    });
  });
});
