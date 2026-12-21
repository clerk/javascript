import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createCookieHeader, createJwt, mockJwtPayload, pkLive, pkTest } from '../../fixtures';
import { runtime } from '../../runtime';
import { getCookieSuffix } from '../../util/shared';
import { createAuthenticateContext } from '../authenticateContext';
import { createClerkRequest } from '../clerkRequest';

describe('AuthenticateContext', () => {
  const nowTimestampInSec = mockJwtPayload.iat;

  const suffixedSession = createJwt({ header: {} });
  const session = createJwt();
  const sessionWithInvalidIssuer = createJwt({ payload: { iss: 'http:whatever' } });
  const newSession = createJwt({ payload: { iat: nowTimestampInSec + 60 } });
  const clientUat = '1717490192';
  const suffixedClientUat = '1717490193';

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(nowTimestampInSec * 1000);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('suffixedCookies', () => {
    describe('use un-suffixed cookies', () => {
      it('request with un-suffixed cookies', async () => {
        const headers = new Headers({
          cookie: createCookieHeader({
            __client_uat: clientUat,
            __session: session,
          }),
        });
        const clerkRequest = createClerkRequest(new Request('http://example.com', { headers }));
        const context = await createAuthenticateContext(clerkRequest, {
          publishableKey: pkLive,
        });

        expect(context.usesSuffixedCookies()).toBe(false);
        expect(context.sessionTokenInCookie).toBe(session);
        expect(context.clientUat.toString()).toBe(clientUat);
      });

      it('request with suffixed and valid newer un-suffixed cookies - case of ClerkJS downgrade', async () => {
        const headers = new Headers({
          cookie: createCookieHeader({
            __client_uat: clientUat,
            __client_uat_MqCvchyS: suffixedClientUat,
            __session: newSession,
            __session_MqCvchyS: suffixedSession,
            __clerk_db_jwt: '__clerk_db_jwt',
            __clerk_db_jwt_MqCvchyS: '__clerk_db_jwt-suffixed',
          }),
        });
        const clerkRequest = createClerkRequest(new Request('http://example.com', { headers }));
        const context = await createAuthenticateContext(clerkRequest, {
          publishableKey: pkLive,
        });

        expect(context.usesSuffixedCookies()).toBe(false);
        expect(context.sessionTokenInCookie).toBe(newSession);
        expect(context.clientUat.toString()).toBe(clientUat);
        expect(context.devBrowserToken).toBe('__clerk_db_jwt');
      });

      it('request with suffixed client_uat as signed-out and un-suffixed client_uat as signed-in - case of ClerkJS downgrade', async () => {
        const headers = new Headers({
          cookie: createCookieHeader({
            __client_uat: clientUat,
            __client_uat_vWCgMp3A: '0',
            __session: session,
            __clerk_db_jwt: '__clerk_db_jwt',
          }),
        });
        const clerkRequest = createClerkRequest(new Request('http://example.com', { headers }));
        const context = await createAuthenticateContext(clerkRequest, {
          publishableKey: pkTest,
        });

        expect(context.usesSuffixedCookies()).toBe(false);
        expect(context.sessionTokenInCookie).toBe(session);
        expect(context.clientUat.toString()).toBe(clientUat);
      });

      it('prod: request with suffixed session and signed-out suffixed client_uat', async () => {
        const headers = new Headers({
          cookie: createCookieHeader({
            __client_uat: '0',
            __client_uat_MqCvchyS: '0',
            __session: session,
            __session_MqCvchyS: suffixedSession,
          }),
        });
        const clerkRequest = createClerkRequest(new Request('http://example.com', { headers }));
        const context = await createAuthenticateContext(clerkRequest, {
          publishableKey: pkLive,
        });

        expect(context.usesSuffixedCookies()).toBe(true);
        expect(context.sessionTokenInCookie).toBe(suffixedSession);
        expect(context.clientUat.toString()).toBe('0');
      });
    });

    describe('use suffixed cookies', () => {
      it('prod: request with valid suffixed and un-suffixed cookies', async () => {
        const headers = new Headers({
          cookie: createCookieHeader({
            __client_uat: clientUat,
            __client_uat_MqCvchyS: suffixedClientUat,
            __session: session,
            __session_MqCvchyS: suffixedSession,
          }),
        });
        const clerkRequest = createClerkRequest(new Request('http://example.com', { headers }));
        const context = await createAuthenticateContext(clerkRequest, {
          publishableKey: pkLive,
        });
        expect(context.usesSuffixedCookies()).toBe(true);
        expect(context.sessionTokenInCookie).toBe(suffixedSession);
        expect(context.clientUat.toString()).toBe(suffixedClientUat);
      });

      it('prod: request with invalid issuer un-suffixed and valid suffixed cookies - case of multiple apps on same eTLD+1 domain', async () => {
        const headers = new Headers({
          cookie: createCookieHeader({
            __client_uat: clientUat,
            __client_uat_MqCvchyS: suffixedClientUat,
            __session: sessionWithInvalidIssuer,
            __session_MqCvchyS: suffixedSession,
          }),
        });
        const clerkRequest = createClerkRequest(new Request('http://example.com', { headers }));
        const context = await createAuthenticateContext(clerkRequest, {
          publishableKey: pkLive,
        });
        expect(context.usesSuffixedCookies()).toBe(true);
        expect(context.sessionTokenInCookie).toBe(suffixedSession);
        expect(context.clientUat.toString()).toBe(suffixedClientUat);
      });

      it('dev: request with invalid issuer un-suffixed and valid multiple suffixed cookies - case of multiple apps on localhost', async () => {
        const blahSession = createJwt({ payload: { iss: 'http://blah' } });
        const fooSession = createJwt({ payload: { iss: 'http://foo' } });
        const headers = new Headers({
          cookie: createCookieHeader({
            __client_uat: '0',
            __client_uat_vWCgMp3A: '0',
            __client_uat_8HKF1r6W: '1717490193',
            __client_uat_Rmi8c5i8: '1717490194',
            __session: session,
            __session_vWCgMp3A: suffixedSession,
            __session_8HKF1r6W: blahSession,
            __session_Rmi8c5i8: fooSession,
            __clerk_db_jwt: '__clerk_db_jwt',
            __clerk_db_jwt_vWCgMp3A: '__clerk_db_jwt-suffixed',
            __clerk_db_jwt_8HKF1r6W: '__clerk_db_jwt-suffixed-blah',
            __clerk_db_jwt_Rmi8c5i8: '__clerk_db_jwt-suffixed-foo',
          }),
        });
        const clerkRequest = createClerkRequest(new Request('http://example.com', { headers }));
        const context = await createAuthenticateContext(clerkRequest, {
          publishableKey: pkTest,
        });

        expect(context.usesSuffixedCookies()).toBe(true);
        expect(context.sessionTokenInCookie).toBe(suffixedSession);
        expect(context.clientUat.toString()).toBe('0');
        expect(context.devBrowserToken).toBe('__clerk_db_jwt-suffixed');
      });

      it('dev: request with suffixed session and signed-out suffixed client_uat', async () => {
        const headers = new Headers({
          cookie: createCookieHeader({
            __client_uat: '0',
            __client_uat_vWCgMp3A: '0',
            __session: session,
            __session_vWCgMp3A: suffixedSession,
            __clerk_db_jwt: '__clerk_db_jwt',
            __clerk_db_jwt_vWCgMp3A: '__clerk_db_jwt-suffixed',
          }),
        });
        const clerkRequest = createClerkRequest(new Request('http://example.com', { headers }));
        const context = await createAuthenticateContext(clerkRequest, {
          publishableKey: pkTest,
        });

        expect(context.usesSuffixedCookies()).toBe(true);
        expect(context.sessionTokenInCookie).toBe(suffixedSession);
        expect(context.clientUat.toString()).toBe('0');
        expect(context.devBrowserToken).toBe('__clerk_db_jwt-suffixed');
      });

      it('prod: request without suffixed session and signed-out suffixed client_uat', async () => {
        const headers = new Headers({
          cookie: createCookieHeader({
            __client_uat: '0',
            __client_uat_MqCvchyS: '0',
            __session: session,
          }),
        });
        const clerkRequest = createClerkRequest(new Request('http://example.com', { headers }));
        const context = await createAuthenticateContext(clerkRequest, {
          publishableKey: pkLive,
        });

        expect(context.usesSuffixedCookies()).toBe(true);
        expect(context.sessionTokenInCookie).toBeUndefined();
        expect(context.clientUat.toString()).toBe('0');
      });
    });

    describe('malformed un-suffixed session token', () => {
      it('falls back to suffixed cookies when the token has a non-string issuer', async () => {
        const headers = new Headers({
          cookie: createCookieHeader({
            __session: createJwt({ payload: { iss: 123 as unknown as string } }),
            __client_uat_MqCvchyS: suffixedClientUat,
            __session_MqCvchyS: suffixedSession,
          }),
        });
        const clerkRequest = createClerkRequest(new Request('http://example.com', { headers }));

        const context = await createAuthenticateContext(clerkRequest, { publishableKey: pkLive });

        expect(context.usesSuffixedCookies()).toBe(true);
        expect(context.sessionTokenInCookie).toBe(suffixedSession);
      });
    });

    describe('frontendApiProxy issuer', () => {
      const proxyUrl = 'https://example.com/__clerk';

      const createProxyContext = async (iss: string, options: { proxyUrl?: string } = { proxyUrl }) => {
        const proxySession = createJwt({ payload: { iss } });
        const headers = new Headers({
          cookie: createCookieHeader({
            __client_uat: clientUat,
            __client_uat_MqCvchyS: suffixedClientUat,
            __session: proxySession,
          }),
        });
        const clerkRequest = createClerkRequest(new Request('https://example.com/api/projects', { headers }));
        const context = await createAuthenticateContext(clerkRequest, {
          publishableKey: pkLive,
          ...options,
        });
        return { context, proxySession };
      };

      it('uses un-suffixed cookies when the session issuer is the configured proxy URL', async () => {
        const { context, proxySession } = await createProxyContext(proxyUrl);

        expect(context.usesSuffixedCookies()).toBe(false);
        expect(context.sessionTokenInCookie).toBe(proxySession);
        expect(context.clientUat.toString()).toBe(clientUat);
      });

      it('uses un-suffixed cookies when a relative proxyUrl resolves to the session issuer', async () => {
        const { context, proxySession } = await createProxyContext(proxyUrl, { proxyUrl: '/__clerk' });

        expect(context.usesSuffixedCookies()).toBe(false);
        expect(context.sessionTokenInCookie).toBe(proxySession);
        expect(context.clientUat.toString()).toBe(clientUat);
      });

      it('still accepts the publishable-key Frontend API issuer when a proxy is configured', async () => {
        const { context, proxySession } = await createProxyContext('https://clerk.inspired.puma-74.lcl.dev');

        expect(context.usesSuffixedCookies()).toBe(false);
        expect(context.sessionTokenInCookie).toBe(proxySession);
      });

      it.each([
        'https://other.example.com/__clerk',
        'https://sub.example.com/__clerk',
        'https://example.com.evil.com/__clerk',
        'https://example.com/__clerk2',
        'https://example.com/__clerk/extra',
      ])('falls back to suffixed cookies for lookalike issuer %s', async iss => {
        const { context } = await createProxyContext(iss);

        expect(context.usesSuffixedCookies()).toBe(true);
        expect(context.sessionTokenInCookie).toBeUndefined();
        expect(context.clientUat.toString()).toBe(suffixedClientUat);
      });

      it('does not accept the proxy issuer when no proxy is configured', async () => {
        const { context } = await createProxyContext(proxyUrl, {});

        expect(context.usesSuffixedCookies()).toBe(true);
        expect(context.sessionTokenInCookie).toBeUndefined();
        expect(context.clientUat.toString()).toBe(suffixedClientUat);
      });
    });
  });

  describe('relative proxyUrl resolution', () => {
    it('resolves relative proxyUrl against forwarded origin', async () => {
      const headers = new Headers({
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'myapp.example.com',
      });
      const clerkRequest = createClerkRequest(new Request('http://localhost:3000/path', { headers }));
      const context = await createAuthenticateContext(clerkRequest, {
        publishableKey: pkLive,
        proxyUrl: '/__clerk',
      });

      // initPublishableKeyValues resolves it for parsePublishableKey (strips protocol)
      expect(context.frontendApi).toBe('https://myapp.example.com/__clerk');
      // post-Object.assign resolves this.proxyUrl
      expect(context.proxyUrl).toBe('https://myapp.example.com/__clerk');
    });

    it('does not modify absolute proxyUrl', async () => {
      const headers = new Headers({
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'myapp.example.com',
      });
      const clerkRequest = createClerkRequest(new Request('http://localhost:3000/path', { headers }));
      const context = await createAuthenticateContext(clerkRequest, {
        publishableKey: pkLive,
        proxyUrl: 'https://custom.proxy.com/__clerk',
      });

      expect(context.frontendApi).toBe('https://custom.proxy.com/__clerk');
      expect(context.proxyUrl).toBe('https://custom.proxy.com/__clerk');
    });

    it('resolves relative proxyUrl without forwarded headers using request origin', async () => {
      const clerkRequest = createClerkRequest(new Request('http://localhost:3000/path'));
      const context = await createAuthenticateContext(clerkRequest, {
        publishableKey: pkLive,
        proxyUrl: '/__clerk',
      });

      expect(context.proxyUrl).toBe('http://localhost:3000/__clerk');
    });
  });

  describe('auto-proxy for eligible hosts', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      process.env = {
        ...originalEnv,
        VERCEL_TARGET_ENV: 'production',
        VERCEL_PROJECT_PRODUCTION_URL: 'myapp-abc123.vercel.app',
      };
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it('auto-derives proxyUrl when Vercel env vars indicate production vercel.app', async () => {
      const clerkRequest = createClerkRequest(new Request('https://myapp-abc123.vercel.app/dashboard'));
      const context = await createAuthenticateContext(clerkRequest, {
        publishableKey: pkLive,
      });

      expect(context.proxyUrl).toBe('https://myapp-abc123.vercel.app/__clerk');
    });

    it('does NOT auto-derive proxyUrl for development keys', async () => {
      const clerkRequest = createClerkRequest(new Request('https://myapp-abc123.vercel.app/dashboard'));
      const context = await createAuthenticateContext(clerkRequest, {
        publishableKey: pkTest,
      });

      expect(context.proxyUrl).toBeUndefined();
    });

    it('does NOT auto-derive proxyUrl when Vercel env vars are absent', async () => {
      delete process.env.VERCEL_TARGET_ENV;
      delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
      const clerkRequest = createClerkRequest(new Request('https://myapp-abc123.vercel.app/dashboard'));
      const context = await createAuthenticateContext(clerkRequest, {
        publishableKey: pkLive,
      });

      expect(context.proxyUrl).toBeUndefined();
    });

    it('does NOT auto-derive proxyUrl when auto-proxy is disabled', async () => {
      process.env.CLERK_DISABLE_AUTO_PROXY = 'true';
      const clerkRequest = createClerkRequest(new Request('https://myapp-abc123.vercel.app/dashboard'));
      const context = await createAuthenticateContext(clerkRequest, {
        publishableKey: pkLive,
      });

      expect(context.proxyUrl).toBeUndefined();
    });

    it('explicit proxyUrl takes precedence over auto-detection', async () => {
      const clerkRequest = createClerkRequest(new Request('https://myapp-abc123.vercel.app/dashboard'));
      const context = await createAuthenticateContext(clerkRequest, {
        publishableKey: pkLive,
        proxyUrl: 'https://custom-proxy.example.com/__clerk',
      });

      expect(context.proxyUrl).toBe('https://custom-proxy.example.com/__clerk');
    });

    it('explicit domain skips auto-detection', async () => {
      const clerkRequest = createClerkRequest(new Request('https://myapp-abc123.vercel.app/dashboard'));
      const context = await createAuthenticateContext(clerkRequest, {
        publishableKey: pkLive,
        domain: 'clerk.myapp.com',
      });

      expect(context.proxyUrl).toBeUndefined();
    });
  });

  // Added these tests to verify that the generated sha-1 is the same as the one used in cookie assignment
  // Tests copied from packages/shared/src/__tests__/keys.test.ts
  describe('getCookieSuffix(publishableKey, subtle)', () => {
    it('given `pk_live_Y2xlcmsuY2xlcmsuZGV2JA` pk, returns `1Z8AzTQD` cookie suffix', async () => {
      expect(await getCookieSuffix('pk_live_Y2xlcmsuY2xlcmsuZGV2JA', runtime.crypto.subtle)).toBe('1Z8AzTQD');
    });

    it('given `pk_test_Y2xlcmsuY2xlcmsuZGV2JA` pk, returns `QvfNY2dr` cookie suffix', async () => {
      expect(await getCookieSuffix('pk_test_Y2xlcmsuY2xlcmsuZGV2JA', runtime.crypto.subtle)).toBe('QvfNY2dr');
    });

    it('omits special characters from the cookie suffix', async () => {
      const pk = 'pk_test_ZW5vdWdoLWFscGFjYS04Mi5jbGVyay5hY2NvdW50cy5sY2xjbGVyay5jb20k';
      expect(await getCookieSuffix(pk, runtime.crypto.subtle)).toBe('jtYvyt_H');
      const pk2 = 'pk_test_eHh4eHh4LXhhYWFhYS1hYS5jbGVyay5hY2NvdW50cy5sY2xjbGVyay5jb20k';
      expect(await getCookieSuffix(pk2, runtime.crypto.subtle)).toBe('tZJdb-5s');
    });
  });
});
