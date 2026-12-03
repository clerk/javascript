import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TokenVerificationError, TokenVerificationErrorAction, TokenVerificationErrorReason } from '../../errors';
import {
  mockJwks,
  mockJwtPayload,
  mockPEMJwk,
  mockPEMJwtKey,
  mockPEMKey,
  mockRsaJwk,
  mockRsaJwkKid,
} from '../../fixtures';
import { server, validateHeaders } from '../../mock-server';
import { loadClerkJwkFromPem, loadClerkJWKFromRemote } from '../keys';

const MOCK_KID = 'test-kid';

describe('tokens.loadClerkJWKFromLocal(localKey)', () => {
  it('throws an error if no key has been provided', () => {
    expect(() => loadClerkJwkFromPem({ kid: MOCK_KID })).toThrow(
      new TokenVerificationError({
        action: TokenVerificationErrorAction.SetClerkJWTKey,
        message: 'Missing local JWK.',
        reason: TokenVerificationErrorReason.LocalJWKMissing,
      }),
    );
  });

  it('loads the local key', () => {
    const jwk = loadClerkJwkFromPem({ kid: MOCK_KID, pem: mockPEMKey });
    expect(jwk).toMatchObject(mockPEMJwk);
  });

  it('loads the local key in PEM format', () => {
    const jwk = loadClerkJwkFromPem({ kid: MOCK_KID, pem: mockPEMJwtKey });
    expect(jwk).toMatchObject(mockPEMJwk);
  });

  it('derives a separate JWK per kid', () => {
    const jwk1 = loadClerkJwkFromPem({ kid: 'ins_1', pem: mockPEMKey }) as JsonWebKey & { kid: string };
    expect(jwk1.kid).toBe('local-ins_1');
    expect(jwk1.n).toBe(mockPEMJwk.n);

    const jwk2 = loadClerkJwkFromPem({ kid: 'ins_2', pem: mockPEMJwtKey }) as JsonWebKey & { kid: string };
    expect(jwk2.kid).toBe('local-ins_2');
    expect(jwk2.n).toBe(mockPEMJwk.n);
  });

  // Regression test for SDK-148. A cache keyed on `kid` alone (an untrusted token-header
  // value) served the first caller's key to every later caller presenting the same kid,
  // regardless of the pem they supplied.
  it('always derives the JWK from the provided pem, even for a previously seen kid', () => {
    const otherModulus = 'x'.repeat(342);
    const otherPem = `MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA${otherModulus}IDAQAB`;

    const jwkA = loadClerkJwkFromPem({ kid: 'ins_same_kid', pem: mockPEMKey }) as JsonWebKey & { kid: string };
    expect(jwkA.n).toBe(mockPEMJwk.n);

    const jwkB = loadClerkJwkFromPem({ kid: 'ins_same_kid', pem: otherPem }) as JsonWebKey & { kid: string };
    expect(jwkB.n).toBe(otherModulus);
  });

  it('uses "local-" prefix to distinguish the JWK from remote keys', () => {
    const localJwk = loadClerkJwkFromPem({ kid: 'test-kid', pem: mockPEMKey }) as JsonWebKey & { kid: string };
    expect(localJwk.kid).toBe('local-test-kid');
  });

  it('derives separate JWKs for different kids even with same PEM', () => {
    const jwkA = loadClerkJwkFromPem({ kid: 'ins_key_a', pem: mockPEMKey }) as JsonWebKey & { kid: string };
    const jwkB = loadClerkJwkFromPem({ kid: 'ins_key_b', pem: mockPEMKey }) as JsonWebKey & { kid: string };

    expect(jwkA.n).toBe(jwkB.n);
    expect(jwkA.kid).toBe('local-ins_key_a');
    expect(jwkB.kid).toBe('local-ins_key_b');
  });
});

describe('tokens.loadClerkJWKFromRemote(options)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(mockJwtPayload.iat * 1000).getTime());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads JWKS from Backend API when secretKey is provided', async () => {
    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(() => {
          return HttpResponse.json(mockJwks);
        }),
      ),
    );
    const jwk = await loadClerkJWKFromRemote({
      secretKey: 'sk_test_deadbeef',
      kid: mockRsaJwkKid,
      skipJwksCache: true,
    });

    expect(jwk).toMatchObject(mockRsaJwk);
  });

  it('loads JWKS from Backend API using the provided apiUrl', async () => {
    server.use(
      http.get(
        'https://api.clerk.test/v1/jwks',
        validateHeaders(() => {
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    const jwk = await loadClerkJWKFromRemote({
      secretKey: 'sk_test_deadbeef',
      apiUrl: 'https://api.clerk.test',
      kid: mockRsaJwkKid,
      skipJwksCache: true,
    });

    expect(jwk).toMatchObject(mockRsaJwk);
  });

  it('caches JWK by kid', async () => {
    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(() => {
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    let jwk = await loadClerkJWKFromRemote({
      secretKey: 'deadbeef',
      kid: mockRsaJwkKid,
      skipJwksCache: true,
    });
    expect(jwk).toMatchObject(mockRsaJwk);
    jwk = await loadClerkJWKFromRemote({
      secretKey: 'deadbeef',
      kid: mockRsaJwkKid,
    });
    expect(jwk).toMatchObject(mockRsaJwk);
  });

  it('tracks the JWKS keys by kid as signing keys are added and removed', async () => {
    const secondRsaJwk = { ...mockRsaJwk, kid: 'ins_second_kid' };
    let jwks = { keys: [mockRsaJwk, secondRsaJwk] };
    let jwksRequests = 0;
    server.use(
      http.get('https://api.clerk.com/v1/jwks', () => {
        jwksRequests++;
        return HttpResponse.json(jwks);
      }),
    );
    const load = (kid: string) => loadClerkJWKFromRemote({ secretKey: 'sk_test_rotation', kid });

    await expect(load(mockRsaJwkKid)).resolves.toMatchObject(mockRsaJwk);
    await expect(load(secondRsaJwk.kid)).resolves.toMatchObject(secondRsaJwk);
    expect(jwksRequests).toBe(1);

    const addedJwk = { ...mockRsaJwk, kid: 'ins_added_kid' };
    jwks = { keys: [secondRsaJwk, addedJwk] };

    await expect(load(addedJwk.kid)).resolves.toMatchObject(addedJwk);
    expect(jwksRequests).toBe(2);

    await expect(load(mockRsaJwkKid)).rejects.toMatchObject({ reason: TokenVerificationErrorReason.JWKKidMismatch });
  });

  it('shares one JWKS fetch between concurrent requests for an unknown kid', async () => {
    let jwksRequests = 0;
    server.use(
      http.get('https://api.clerk.com/v1/jwks', () => {
        jwksRequests++;
        return HttpResponse.json({ keys: [mockRsaJwk] });
      }),
    );
    const load = () => loadClerkJWKFromRemote({ secretKey: 'sk_test_concurrent', kid: mockRsaJwkKid });

    await expect(Promise.all([load(), load(), load()])).resolves.toHaveLength(3);
    expect(jwksRequests).toBe(1);
  });

  it('fetches JWKS again on the next request after a failed fetch', async () => {
    let jwksAvailable = false;
    server.use(
      http.get('https://api.clerk.com/v1/jwks', () =>
        jwksAvailable ? HttpResponse.json({ keys: [mockRsaJwk] }) : HttpResponse.json({}, { status: 503 }),
      ),
    );
    const load = () => loadClerkJWKFromRemote({ secretKey: 'sk_test_failed_refetch', kid: mockRsaJwkKid });

    await expect(async () => {
      const promise = load();
      void vi.advanceTimersByTimeAsync(10000);
      await promise;
    }).rejects.toThrow();

    jwksAvailable = true;
    await expect(load()).resolves.toMatchObject(mockRsaJwk);
  });

  it('retries five times with exponential back-off policy to fetch JWKS before it fails', async () => {
    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(() => {
          return HttpResponse.json({}, { status: 503 });
        }),
      ),
    );

    await expect(async () => {
      const promise = loadClerkJWKFromRemote({
        secretKey: 'deadbeef',
        kid: 'ins_whatever',
        skipJwksCache: true,
      });
      void vi.advanceTimersByTimeAsync(10000);
      await promise;
    }).rejects.toThrowError('Error loading Clerk JWKS from https://api.clerk.com/v1/jwks with code=503');
  });

  it('throws an error when JWKS can not be fetched from Backend or Frontend API', async () => {
    await expect(() =>
      loadClerkJWKFromRemote({
        kid: 'ins_whatever',
        skipJwksCache: true,
      }),
    ).rejects.toThrowError('Failed to load JWKS from Clerk Backend or Frontend API.');
  });

  it('throws an error when no JWK matches the provided kid', async () => {
    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(() => {
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    const kid = 'ins_whatever';

    await expect(() =>
      loadClerkJWKFromRemote({
        secretKey: 'deadbeef',
        kid,
      }),
    ).rejects.toThrowError(
      "Unable to find a signing key in JWKS that matches the kid='ins_whatever' of the provided session token. Please make sure that the __session cookie or the HTTP authorization header contain a Clerk-generated session JWT.",
    );
  });

  // The cached kids are instance ids; enumerating them discloses which co-tenants
  // are warm in a shared process.
  it('does not enumerate cached kids in the error message', async () => {
    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(() => {
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    const error = await loadClerkJWKFromRemote({ secretKey: 'deadbeef', kid: 'ins_whatever' }).catch(e => e);

    expect(error).toBeInstanceOf(TokenVerificationError);
    expect(error.message).not.toContain(mockRsaJwkKid);
  });

  // Regression test for SDK-148. The cache was keyed on `kid` alone. Since a Clerk `kid`
  // is the instance id and the lookup short-circuits before `secretKey` is consulted, a
  // key fetched for one instance was served to another instance's verifier, and
  // `verifyJwt` never asserts `iss`.
  it('does not serve a cached key to a different secretKey', async () => {
    const instanceAKid = 'ins_tenant_a';
    let secretKeysUsed: string[] = [];

    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(({ request }) => {
          secretKeysUsed.push((request.headers.get('Authorization') ?? '').replace('Bearer ', ''));
          // Each instance's JWKS contains only its own signing key.
          return HttpResponse.json({ keys: [{ ...mockRsaJwk, kid: instanceAKid }] });
        }),
      ),
    );

    // Instance A warms the cache with its own key.
    const jwk = await loadClerkJWKFromRemote({ secretKey: 'sk_test_a', kid: instanceAKid });
    expect(jwk).toMatchObject({ kid: instanceAKid });
    expect(secretKeysUsed).toEqual(['sk_test_a']);

    // Instance B asking for instance A's kid must miss the cache and fetch under its
    // own secretKey.
    secretKeysUsed = [];
    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(({ request }) => {
          secretKeysUsed.push((request.headers.get('Authorization') ?? '').replace('Bearer ', ''));
          return HttpResponse.json({ keys: [{ ...mockRsaJwk, kid: 'ins_tenant_b' }] });
        }),
      ),
    );

    await expect(() => loadClerkJWKFromRemote({ secretKey: 'sk_test_b', kid: instanceAKid })).rejects.toThrowError(
      TokenVerificationError,
    );
    expect(secretKeysUsed).toEqual(['sk_test_b']);
  });

  it('keeps a separate cache TTL per instance', async () => {
    let fetchCount = 0;
    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(() => {
          fetchCount++;
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    await loadClerkJWKFromRemote({ secretKey: 'sk_ttl_a', kid: mockRsaJwkKid });
    expect(fetchCount).toBe(1);

    // A second instance must not ride on the first instance's fresh TTL.
    await loadClerkJWKFromRemote({ secretKey: 'sk_ttl_b', kid: mockRsaJwkKid });
    expect(fetchCount).toBe(2);

    // Each instance now serves from its own cache.
    await loadClerkJWKFromRemote({ secretKey: 'sk_ttl_a', kid: mockRsaJwkKid });
    await loadClerkJWKFromRemote({ secretKey: 'sk_ttl_b', kid: mockRsaJwkKid });
    expect(fetchCount).toBe(2);
  });

  it('keeps a separate cache per apiUrl', async () => {
    const fetches = { com: 0, test: 0 };
    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(() => {
          fetches.com++;
          return HttpResponse.json(mockJwks);
        }),
      ),
      http.get(
        'https://api.clerk.test/v1/jwks',
        validateHeaders(() => {
          fetches.test++;
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    await loadClerkJWKFromRemote({ secretKey: 'sk_api_url', kid: mockRsaJwkKid });
    expect(fetches).toEqual({ com: 1, test: 0 });

    // The same kid under another apiUrl must not be served from the first scope's cache.
    await loadClerkJWKFromRemote({ secretKey: 'sk_api_url', apiUrl: 'https://api.clerk.test', kid: mockRsaJwkKid });
    expect(fetches).toEqual({ com: 1, test: 1 });

    await loadClerkJWKFromRemote({ secretKey: 'sk_api_url', kid: mockRsaJwkKid });
    await loadClerkJWKFromRemote({ secretKey: 'sk_api_url', apiUrl: 'https://api.clerk.test', kid: mockRsaJwkKid });
    expect(fetches).toEqual({ com: 1, test: 1 });
  });

  it('keeps a separate cache per apiVersion', async () => {
    const fetches = { v1: 0, v2: 0 };
    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(() => {
          fetches.v1++;
          return HttpResponse.json(mockJwks);
        }),
      ),
      http.get(
        'https://api.clerk.com/v2/jwks',
        validateHeaders(() => {
          fetches.v2++;
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    await loadClerkJWKFromRemote({ secretKey: 'sk_api_version', kid: mockRsaJwkKid });
    expect(fetches).toEqual({ v1: 1, v2: 0 });

    // The same kid under another apiVersion must not be served from the first scope's cache.
    await loadClerkJWKFromRemote({ secretKey: 'sk_api_version', apiVersion: 'v2', kid: mockRsaJwkKid });
    expect(fetches).toEqual({ v1: 1, v2: 1 });

    await loadClerkJWKFromRemote({ secretKey: 'sk_api_version', kid: mockRsaJwkKid });
    await loadClerkJWKFromRemote({ secretKey: 'sk_api_version', apiVersion: 'v2', kid: mockRsaJwkKid });
    expect(fetches).toEqual({ v1: 1, v2: 1 });
  });

  it('cache TTLs do not conflict', async () => {
    server.use(
      http.get(
        'https://api.clerk.com/v1/jwks',
        validateHeaders(() => {
          return HttpResponse.json(mockJwks);
        }),
      ),
    );

    let jwk = await loadClerkJWKFromRemote({
      secretKey: 'deadbeef',
      kid: mockRsaJwkKid,
      skipJwksCache: true,
    });
    expect(jwk).toMatchObject(mockRsaJwk);

    vi.advanceTimersByTime(60 * 60 * 1000 - 5);

    jwk = await loadClerkJWKFromRemote({
      secretKey: 'deadbeef',
      kid: mockRsaJwkKid,
    });
    expect(jwk).toMatchObject(mockRsaJwk);

    vi.runAllTicks();

    jwk = await loadClerkJWKFromRemote({
      secretKey: 'deadbeef',
      kid: mockRsaJwkKid,
    });
    expect(jwk).toMatchObject(mockRsaJwk);
  });
});
