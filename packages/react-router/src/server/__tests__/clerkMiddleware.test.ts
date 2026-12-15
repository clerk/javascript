import type { ClerkClient } from '@clerk/backend';
import { AuthStatus, TokenType } from '@clerk/backend/internal';
import type { LoaderFunctionArgs } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { clerkClient } from '../clerkClient';
import { authFnContext, clerkMiddleware, requestStateContext } from '../clerkMiddleware';
import { loadOptions } from '../loadOptions';
import type { ClerkMiddlewareOptions } from '../types';

vi.mock('../clerkClient');
vi.mock('../loadOptions');

const mockClerkClient = vi.mocked(clerkClient);
const mockLoadOptions = vi.mocked(loadOptions);

describe('clerkMiddleware', () => {
  const mockNext = vi.fn();
  const mockContext = {
    get: vi.fn(),
    set: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CLERK_SECRET_KEY = 'sk_test_...';

    mockLoadOptions.mockReturnValue({
      audience: '',
      authorizedParties: [],
      signInUrl: '',
      signUpUrl: '',
      secretKey: 'sk_test_...',
      publishableKey: 'pk_test_...',
    } as unknown as ReturnType<typeof loadOptions>);

    mockClerkClient.mockReturnValue({
      authenticateRequest: vi.fn(),
    } as unknown as ClerkClient);
  });

  it('should authenticate request and set context', async () => {
    const mockRequestState = {
      status: AuthStatus.SignedIn,
      headers: new Headers(),
      toAuth: vi.fn().mockReturnValue({ userId: 'user_xxx', tokenType: TokenType.SessionToken }),
    };

    const mockAuthenticateRequest = vi.fn().mockResolvedValue(mockRequestState);
    mockClerkClient.mockReturnValue({
      authenticateRequest: mockAuthenticateRequest,
    } as unknown as ClerkClient);

    const middleware = clerkMiddleware();
    const args = {
      request: new Request('http://clerk.com'),
      context: mockContext,
    } as LoaderFunctionArgs;

    const mockResponse = new Response('OK');
    mockNext.mockResolvedValue(mockResponse);

    const result = await middleware(args, mockNext);

    expect(mockAuthenticateRequest).toHaveBeenCalledWith(expect.any(Object), {
      apiUrl: undefined,
      secretKey: 'sk_test_...',
      jwtKey: undefined,
      proxyUrl: undefined,
      isSatellite: undefined,
      domain: undefined,
      publishableKey: 'pk_test_...',
      machineSecretKey: undefined,
      audience: '',
      authorizedParties: [],
      signInUrl: '',
      signUpUrl: '',
      acceptsToken: 'any',
    });

    expect(mockContext.set).toHaveBeenCalledWith(authFnContext, expect.any(Function));
    expect(mockContext.set).toHaveBeenCalledWith(
      requestStateContext,
      expect.objectContaining({ requestState: mockRequestState }),
    );

    expect(mockNext).toHaveBeenCalled();

    expect(result).toBe(mockResponse);
  });

  it('should pass options to loadOptions', async () => {
    const mockRequestState = {
      status: AuthStatus.SignedIn,
      headers: new Headers(),
      toAuth: vi.fn().mockReturnValue({ userId: 'user_xxx', tokenType: TokenType.SessionToken }),
    };

    const mockAuthenticateRequest = vi.fn().mockResolvedValue(mockRequestState);
    mockClerkClient.mockReturnValue({
      authenticateRequest: mockAuthenticateRequest,
    } as unknown as ClerkClient);

    const options: ClerkMiddlewareOptions = {
      audience: 'test-audience',
      authorizedParties: ['https://example.com'],
      signInUrl: '/sign-in',
      signUpUrl: '/sign-up',
    };

    const middleware = clerkMiddleware(options);
    const args = {
      request: new Request('http://clerk.com'),
      context: mockContext,
    } as LoaderFunctionArgs;

    const mockResponse = new Response('OK');
    mockNext.mockResolvedValue(mockResponse);

    await middleware(args, mockNext);

    expect(mockLoadOptions).toHaveBeenCalledWith(args, options);
  });

  it('should set redirect URL options from loadOptions in additionalStateContext', async () => {
    mockLoadOptions.mockReturnValue({
      audience: '',
      authorizedParties: [],
      signInUrl: '',
      signUpUrl: '',
      secretKey: 'sk_test_...',
      publishableKey: 'pk_test_...',
      signInForceRedirectUrl: '/dashboard',
      signUpForceRedirectUrl: '/welcome',
      signInFallbackRedirectUrl: '/home',
      signUpFallbackRedirectUrl: '/home',
    } as unknown as ReturnType<typeof loadOptions>);

    const mockRequestState = {
      status: AuthStatus.SignedIn,
      headers: new Headers(),
      toAuth: vi.fn().mockReturnValue({ userId: 'user_xxx', tokenType: TokenType.SessionToken }),
    };

    mockClerkClient.mockReturnValue({
      authenticateRequest: vi.fn().mockResolvedValue(mockRequestState),
    } as unknown as ClerkClient);

    const middleware = clerkMiddleware();
    const args = {
      request: new Request('http://clerk.com'),
      context: mockContext,
    } as LoaderFunctionArgs;

    mockNext.mockResolvedValue(new Response('OK'));

    await middleware(args, mockNext);

    expect(mockContext.set).toHaveBeenCalledWith(
      requestStateContext,
      expect.objectContaining({
        requestState: mockRequestState,
        additionalState: expect.objectContaining({
          signInForceRedirectUrl: '/dashboard',
          signUpForceRedirectUrl: '/welcome',
          signInFallbackRedirectUrl: '/home',
          signUpFallbackRedirectUrl: '/home',
        }),
      }),
    );
  });

  it('should append request state headers to response', async () => {
    const mockRequestState = {
      status: AuthStatus.SignedIn,
      headers: new Headers({
        'x-clerk-auth-status': 'signed-in',
        'x-clerk-auth-reason': 'auth-reason',
        'x-clerk-auth-message': 'auth-message',
      }),
      toAuth: vi.fn().mockReturnValue({ userId: 'user_xxx', tokenType: TokenType.SessionToken }),
    };

    const mockAuthenticateRequest = vi.fn().mockResolvedValue(mockRequestState);
    mockClerkClient.mockReturnValue({
      authenticateRequest: mockAuthenticateRequest,
    } as unknown as ClerkClient);

    const middleware = clerkMiddleware();
    const args = {
      request: new Request('http://clerk.com'),
      context: mockContext,
    } as LoaderFunctionArgs;

    const mockResponse = new Response('OK');
    mockNext.mockResolvedValue(mockResponse);

    const result = (await middleware(args, mockNext)) as Response;

    expect(result.headers.get('x-clerk-auth-status')).toBe('signed-in');
    expect(result.headers.get('x-clerk-auth-reason')).toBe('auth-reason');
    expect(result.headers.get('x-clerk-auth-message')).toBe('auth-message');
  });

  describe('response handling', () => {
    const run = async (
      response: Response,
      requestState: { isAuthenticated: boolean; headers?: Headers },
    ): Promise<Response> => {
      mockClerkClient.mockReturnValue({
        authenticateRequest: vi.fn().mockResolvedValue({
          status: requestState.isAuthenticated ? AuthStatus.SignedIn : AuthStatus.SignedOut,
          isAuthenticated: requestState.isAuthenticated,
          headers: requestState.headers ?? new Headers(),
          toAuth: vi.fn().mockReturnValue({ userId: requestState.isAuthenticated ? 'user_xxx' : null }),
        }),
      } as unknown as ClerkClient);
      mockNext.mockResolvedValue(response);

      const args = { request: new Request('http://clerk.com'), context: mockContext } as LoaderFunctionArgs;
      return (await clerkMiddleware()(args, mockNext)) as Response;
    };

    const signedOutHeaders = () => new Headers({ 'x-clerk-auth-status': 'signed-out' });

    it('should not throw when a loader returns Response.redirect()', async () => {
      const result = await run(Response.redirect('http://clerk.com/target', 302), {
        isAuthenticated: false,
        headers: signedOutHeaders(),
      });

      expect(result.status).toBe(302);
      expect(result.headers.get('location')).toBe('http://clerk.com/target');
      expect(result.headers.get('x-clerk-auth-status')).toBe('signed-out');
    });

    it('should keep the status and body of a fetched response with immutable headers', async () => {
      const fetched = await fetch('data:application/json,{"upstream":true}');

      const result = await run(fetched, { isAuthenticated: false, headers: signedOutHeaders() });

      expect(result.status).toBe(200);
      expect(result.headers.get('content-type')).toBe('application/json');
      expect(result.headers.get('x-clerk-auth-status')).toBe('signed-out');
      expect(await result.text()).toBe('{"upstream":true}');
    });

    it.each([
      ['public, max-age=60, s-maxage=300', 'private, max-age=60'],
      ['max-age=3600', 'private, max-age=3600'],
      ['s-maxage=300, stale-while-revalidate=60', 'private, stale-while-revalidate=60'],
      ['PUBLIC, S-MaxAge=300', 'private'],
      ['public, no-store', 'no-store'],
      ['private, max-age=60', 'private, max-age=60'],
      ['private="set-cookie", public, max-age=60', 'private, private="set-cookie", max-age=60'],
      ['no-cache="a, b", public', 'private, no-cache="a, b"'],
    ])('should rewrite "Cache-Control: %s" to "%s" for an authenticated request', async (input, expected) => {
      const result = await run(new Response('OK', { headers: { 'Cache-Control': input } }), { isAuthenticated: true });

      expect(result.headers.get('cache-control')).toBe(expected);
    });

    it('should mark an authenticated response as private when it has no Cache-Control header', async () => {
      const result = await run(new Response('OK'), { isAuthenticated: true });

      expect(result.headers.get('cache-control')).toBe('private');
    });

    it('should remove CDN cache headers from an authenticated response', async () => {
      const result = await run(
        new Response('OK', {
          headers: {
            'CDN-Cache-Control': 'max-age=300',
            'Vercel-CDN-Cache-Control': 'max-age=300',
            'Cloudflare-CDN-Cache-Control': 'max-age=300',
            'Netlify-CDN-Cache-Control': 'public, s-maxage=300',
            'Oxygen-Cache-Control': 'public, max-age=300',
            'Acme-Cache-Control': 'public, max-age=300',
            'Surrogate-Control': 'max-age=300',
            'Edge-Control': 'cache-maxage=600',
            'X-Accel-Expires': '600',
            'X-Other': 'kept',
          },
        }),
        { isAuthenticated: true },
      );

      expect(Array.from(result.headers.keys()).sort()).toEqual(['cache-control', 'content-type', 'x-other']);
    });

    it('should leave cache headers alone for a signed-out request', async () => {
      const result = await run(
        new Response('OK', {
          headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300', 'CDN-Cache-Control': 'max-age=300' },
        }),
        { isAuthenticated: false, headers: signedOutHeaders() },
      );

      expect(result.headers.get('cache-control')).toBe('public, max-age=60, s-maxage=300');
      expect(result.headers.get('cdn-cache-control')).toBe('max-age=300');
    });

    it('should mark a response as private when Clerk sets a cookie on it', async () => {
      const result = await run(new Response('OK', { headers: { 'Cache-Control': 'public, s-maxage=300' } }), {
        isAuthenticated: false,
        headers: new Headers({ 'set-cookie': '__session=; Path=/; Max-Age=0' }),
      });

      expect(result.headers.get('cache-control')).toBe('private');
      expect(result.headers.get('set-cookie')).toBe('__session=; Path=/; Max-Age=0');
    });

    it('should make an immutable authenticated response private', async () => {
      const fetched = await fetch('data:application/json,{"upstream":true}');

      const result = await run(fetched, { isAuthenticated: true });

      expect(result.headers.get('cache-control')).toBe('private');
      expect(await result.text()).toBe('{"upstream":true}');
    });
  });
});
