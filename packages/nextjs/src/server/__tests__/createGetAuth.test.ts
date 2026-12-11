import { AuthStatus, constants } from '@clerk/backend/internal';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

import { HmacSHA1 } from '../../vendor/crypto-es';
import { createAsyncGetAuth, createSyncGetAuth, getAuth } from '../createGetAuth';

const mockSecretKey = 'sk_test_mock';

// { alg: 'HS256' }.{ sub: 'user-id' }.sig
const mockToken = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLWlkIn0.0u5CllULtDVD9DUUmUMdJLbBCSNcnv4j3hCaPz4dNr8';
// { alg: 'HS256' }.{ sub: 'user-id-2' }.sig
const mockToken2 = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLWlkLTIifQ.K-mhz0Ber1Hfh2xCwmvsLwhZO_IKLtKt78KTHsecEas';

const mockTokenSignature = HmacSHA1(mockToken, 'sk_test_mock').toString();

describe('createGetAuth(opts)', () => {
  it('returns a getAuth function', () => {
    expect(createSyncGetAuth({ debugLoggerName: 'test', noAuthStatusMessage: 'test' })).toBeInstanceOf(Function);
  });

  it('does not invoke lazy noAuthStatusMessage when middleware headers are present', async () => {
    const buildMessage = vi.fn(() => 'missing middleware');
    const asyncGetAuth = createAsyncGetAuth({
      debugLoggerName: 'test',
      noAuthStatusMessage: buildMessage,
    });
    const req = new NextRequest('https://www.clerk.com', {
      headers: new Headers({
        [constants.Headers.AuthStatus]: AuthStatus.SignedIn,
        [constants.Headers.AuthToken]: mockToken,
        [constants.Headers.AuthSignature]: mockTokenSignature,
      }),
    });

    const auth = await asyncGetAuth(req, { secretKey: mockSecretKey });

    expect(auth).toMatchObject({ tokenType: 'session_token', userId: 'user-id' });
    expect(buildMessage).not.toHaveBeenCalled();
  });

  it('invokes lazy noAuthStatusMessage when middleware headers are absent', async () => {
    const buildMessage = vi.fn(() => Promise.resolve('missing middleware'));
    const asyncGetAuth = createAsyncGetAuth({
      debugLoggerName: 'test',
      noAuthStatusMessage: buildMessage,
    });
    const req = new NextRequest('https://www.clerk.com');

    await expect(asyncGetAuth(req)).rejects.toThrow('missing middleware');
    expect(buildMessage).toHaveBeenCalledOnce();
  });
});

describe('getAuth(req)', () => {
  it('parses and returns the token claims when signed in', () => {
    const req = new NextRequest('https://www.clerk.com', {
      headers: new Headers({
        [constants.Headers.AuthStatus]: AuthStatus.SignedIn,
        [constants.Headers.AuthToken]: mockToken,
        [constants.Headers.AuthSignature]: mockTokenSignature,
        [constants.Headers.AuthMessage]: 'message',
        [constants.Headers.AuthReason]: 'reason',
      }),
    });

    expect(getAuth(req, { secretKey: mockSecretKey }).userId).toEqual('user-id');
  });

  it('parses and returns the token claims when signed out', () => {
    const req = new NextRequest('https://www.clerk.com', {
      headers: new Headers({
        [constants.Headers.AuthStatus]: AuthStatus.SignedOut,
        [constants.Headers.AuthMessage]: 'message',
        [constants.Headers.AuthReason]: 'reason',
      }),
    });

    expect(getAuth(req).userId).toEqual(null);
  });

  it('prioritizes the token found in the auth header if a cookie token also exists', () => {
    const req = new NextRequest('https://www.clerk.com', {
      headers: new Headers({
        [constants.Headers.AuthStatus]: AuthStatus.SignedIn,
        [constants.Headers.AuthToken]: mockToken,
        [constants.Headers.AuthSignature]: mockTokenSignature,
        [constants.Headers.AuthMessage]: 'message',
        [constants.Headers.AuthReason]: 'reason',
        Cookie: `__session=${mockToken2};`,
      }),
    });

    expect(getAuth(req, { secretKey: mockSecretKey }).userId).toEqual('user-id');
  });

  it('throws if auth status is not found', () => {
    const req = new NextRequest('https://www.clerk.com', {
      headers: new Headers({
        [constants.Headers.AuthToken]: mockToken,
      }),
    });

    expect(() => getAuth(req)).toThrowError();
  });

  it('throws if signature does not match token', () => {
    const req = new NextRequest('https://www.clerk.com', {
      headers: new Headers({
        [constants.Headers.AuthStatus]: AuthStatus.SignedIn,
        [constants.Headers.AuthToken]: mockToken2,
        [constants.Headers.AuthSignature]: mockTokenSignature,
        [constants.Headers.AuthMessage]: 'message',
        [constants.Headers.AuthReason]: 'reason',
      }),
    });

    expect(() => getAuth(req, { secretKey: mockSecretKey })).toThrowError();
  });

  const toBase64Url = (str: string) => btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  const mockOAuthJwt = [
    JSON.stringify({ alg: 'RS256', typ: 'at+jwt' }),
    JSON.stringify({ sub: 'user_123' }),
    'signature',
  ]
    .map(toBase64Url)
    .join('.');

  it.each([
    ['a JWT-format OAuth token', mockOAuthJwt],
    ['an API key', 'ak_123'],
  ])('returns signed-out when the middleware verified %s', (_, token) => {
    const req = new NextRequest('https://www.clerk.com', {
      headers: new Headers({
        [constants.Headers.AuthStatus]: AuthStatus.SignedIn,
        [constants.Headers.AuthToken]: token,
        [constants.Headers.AuthSignature]: HmacSHA1(token, mockSecretKey).toString(),
      }),
    });

    const auth = getAuth(req, { secretKey: mockSecretKey });

    expect(auth.tokenType).toBe('session_token');
    expect(auth.userId).toBeNull();
    expect(auth.isAuthenticated).toBe(false);
  });
});
