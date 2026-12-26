import { TokenType } from '@clerk/backend/internal';
import { data, type LoaderFunctionArgs } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { invalidRootLoaderCallbackReturn } from '../../utils/errors';
import { authFnContext, requestStateContext } from '../clerkMiddleware';
import { rootAuthLoader } from '../rootAuthLoader';

describe('rootAuthLoader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CLERK_SECRET_KEY = 'sk_test_...';
  });

  describe('with middleware context', () => {
    const mockRequestState = {
      toAuth: vi.fn().mockImplementation(() => ({
        userId: 'user_xxx',
        tokenType: TokenType.SessionToken,
      })),
      headers: new Headers(),
      status: 'signed-in',
    };

    const mockContext = {
      get: vi.fn().mockImplementation(contextKey => {
        if (contextKey === requestStateContext) {
          return {
            requestState: mockRequestState,
            additionalState: {},
          };
        }
        if (contextKey === authFnContext) {
          return vi.fn().mockImplementation((options?: any) => ({
            userId: 'user_xxx',
            tokenType: TokenType.SessionToken,
            ...options,
          }));
        }
        return null;
      }),
      set: vi.fn(),
    };

    const args = {
      context: mockContext,
      request: new Request('http://clerk.com'),
    } as LoaderFunctionArgs;

    it('explains invalid JSON responses from the callback', async () => {
      await expect(rootAuthLoader(args, () => new Response('not JSON'))).rejects.toThrow(
        invalidRootLoaderCallbackReturn,
      );
    });

    it('passes redirects through without reading the body', async () => {
      const redirect = Response.redirect('https://example.com/');
      expect(await rootAuthLoader(args, () => redirect)).toBe(redirect);
    });

    it('should ignore a non-function second argument from older call sites', async () => {
      const result = await rootAuthLoader(args, { secretKey: 'sk_test_ignored' } as any);

      expect(result).toHaveProperty('clerkState');
    });

    it('should handle no callback', async () => {
      const result = await rootAuthLoader(args);

      expect(result).toHaveProperty('clerkState');
    });

    it('should handle callback returning a Response', async () => {
      const mockResponse = new Response(JSON.stringify({ message: 'Hello' }), {
        headers: { 'Content-Type': 'application/json' },
      });

      const response = await rootAuthLoader(args, () => mockResponse);

      expect(response).toBeInstanceOf(Response);
      const json = await response.json();
      expect(json).toHaveProperty('message', 'Hello');
      expect(json).toHaveProperty('clerkState');

      // Headers will be set by middleware
      expect(response.headers.get('x-clerk-auth-reason')).toBeNull();
      expect(response.headers.get('x-clerk-auth-status')).toBeNull();
      expect(response.headers.get('x-clerk-auth-message')).toBeNull();
    });

    it('should keep rich values and the response init when the callback returns data()', async () => {
      const createdAt = new Date('2020-01-02T03:04:05.000Z');
      const deferred = Promise.resolve('later');

      const result = (await rootAuthLoader(args, () =>
        data({ message: 'Hello from data()', createdAt, deferred }, { status: 201, headers: { 'x-custom': 'yes' } }),
      )) as any;

      expect(result.data.message).toBe('Hello from data()');
      expect(result.data.createdAt).toBe(createdAt);
      expect(result.data.deferred).toBe(deferred);
      expect(result.data).toHaveProperty('clerkState');
      expect(result.init).toEqual({ status: 201, headers: { 'x-custom': 'yes' } });
    });

    it('should return only the clerk state when data() wraps a non-object value', async () => {
      const result = (await rootAuthLoader(args, () => data('not an object'))) as any;

      expect(Object.keys(result.data)).toEqual(['clerkState']);
    });

    it('should handle callback returning plain object', async () => {
      const nonCriticalData = new Promise(res => setTimeout(() => res('non-critical'), 5000));
      const plainObject = { message: 'Hello from plain object', nonCriticalData };

      const result = await rootAuthLoader(args, () => plainObject);

      expect(result).toHaveProperty('message', 'Hello from plain object');
      expect(result).toHaveProperty('nonCriticalData', nonCriticalData);
      expect(result).toHaveProperty('clerkState');
    });

    it('should handle callback returning null', async () => {
      const result = await rootAuthLoader(args, () => null);

      expect(result).toHaveProperty('clerkState');
    });

    it('should forward redirect URL options from additionalState into clerkState', async () => {
      const mockContext2 = {
        get: vi.fn().mockImplementation(contextKey => {
          if (contextKey === requestStateContext) {
            return {
              requestState: mockRequestState,
              additionalState: {
                signInForceRedirectUrl: '/dashboard',
                signUpForceRedirectUrl: '/welcome',
                signInFallbackRedirectUrl: '/home',
                signUpFallbackRedirectUrl: '/home',
              },
            };
          }
          if (contextKey === authFnContext) {
            return vi.fn().mockReturnValue({ userId: 'user_xxx', tokenType: TokenType.SessionToken });
          }
          return null;
        }),
        set: vi.fn(),
      };

      const result = (await rootAuthLoader({
        context: mockContext2,
        request: new Request('http://clerk.com'),
      } as LoaderFunctionArgs)) as any;

      const internalState = result.clerkState.__internal_clerk_state;
      expect(internalState.__signInForceRedirectUrl).toBe('/dashboard');
      expect(internalState.__signUpForceRedirectUrl).toBe('/welcome');
      expect(internalState.__signInFallbackRedirectUrl).toBe('/home');
      expect(internalState.__signUpFallbackRedirectUrl).toBe('/home');
    });
  });
});
