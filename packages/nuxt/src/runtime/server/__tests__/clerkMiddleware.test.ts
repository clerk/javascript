import { createClerkClient } from '@clerk/backend';
import { normalizePath } from '@clerk/shared/pathMatcher';
import { createApp, createError, eventHandler, getRequestURL, setResponseHeader, toWebHandler } from 'h3';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { useRuntimeConfig } from '#imports';

import { clerkMiddleware } from '../clerkMiddleware';
import automaticMiddleware from '../middleware';

vi.stubGlobal('PACKAGE_NAME', '@clerk/nuxt');
vi.stubGlobal('PACKAGE_VERSION', '0.0.0-test');

const SESSION_AUTH_RESPONSE = {
  userId: 'user_2jZSstSbxtTndD9P7q4kDl0VVZa',
  sessionId: 'sess_2jZSstSbxtTndD9P7q4kDl0VVZa',
  tokenType: 'session_token',
  isAuthenticated: true,
  sessionStatus: 'active',
  sessionClaims: {},
  actor: null,
  factorVerificationAge: null,
  orgId: null,
  orgRole: null,
  orgSlug: null,
  orgPermissions: null,
};

const MACHINE_AUTH_RESPONSE = {
  id: 'ak_123456789',
  subject: 'user_2jZSstSbxtTndD9P7q4kDl0VVZa',
  scopes: ['read:users', 'write:users'],
  tokenType: 'api_key',
  isAuthenticated: true,
  name: 'Test API Key',
  claims: { custom: 'claim' },
  userId: 'user_2jZSstSbxtTndD9P7q4kDl0VVZa',
  orgId: null,
};

const MOCK_OPTIONS = {
  secretKey: 'sk_test_xxxxxxxxxxxxxxxxxx',
  publishableKey: 'pk_test_xxxxxxxxxxxxx',
  signInUrl: '/foo',
  signUpUrl: '/bar',
};

vi.mock('#imports', async () => {
  const h3 = await import('h3');
  return {
    useRuntimeConfig: vi.fn(() => ({
      public: { clerk: { publishableKey: 'pk_test_Y2xlcmsuY2xlcmsuY29tJA' } },
      clerk: { secretKey: 'sk_test_runtime' },
    })),
    createError,
    eventHandler,
    appendResponseHeader: h3.appendResponseHeader,
    getRequestHeaders: h3.getRequestHeaders,
    getRequestProtocol: h3.getRequestProtocol,
    getRequestURL: h3.getRequestURL,
  };
});

const authenticateRequestMock = vi.fn().mockResolvedValue({
  toAuth: () => SESSION_AUTH_RESPONSE,
  headers: new Headers(),
});

const getPoppyJson = vi.fn();

vi.mock('@clerk/backend', () => {
  return {
    createClerkClient: vi.fn(() => ({
      artifacts: { getPoppyJson },
      authenticateRequest: authenticateRequestMock,
      telemetry: { record: vi.fn() },
    })),
  };
});

describe('clerkMiddleware(params)', () => {
  test('returns 400 when the handler encounters malformed percent-encoding while matching paths', async () => {
    const app = createApp();
    const handler = toWebHandler(app);
    app.use(
      clerkMiddleware(event => {
        if (normalizePath(getRequestURL(event).pathname).startsWith('/api/admin')) {
          throw createError({ statusCode: 401, statusMessage: 'Unauthorized' });
        }
      }),
    );
    app.use(
      '/',
      eventHandler(() => ({ status: 'ok' })),
    );
    const response = await handler(new Request(new URL('/api/%zz/users', 'http://localhost')));
    expect(response.status).toBe(400);
  });

  test.each([undefined, true])('returns 400 for an invalid host with poppy set to %s', async poppy => {
    const app = createApp();
    const handler = toWebHandler(app);
    app.use(clerkMiddleware({ poppy }));
    app.use(
      '/',
      eventHandler(() => ({ status: 'ok' })),
    );
    const response = await handler(new Request('http://localhost//%5coast.me'));
    expect(response.status).toBe(400);
  });

  test('renders route as normally when used without params', async () => {
    const app = createApp();
    const handler = toWebHandler(app);
    app.use(clerkMiddleware());
    app.use(
      '/',
      eventHandler(event => event.context.auth()),
    );
    const response = await handler(new Request(new URL('/', 'http://localhost')));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(SESSION_AUTH_RESPONSE);
  });

  test('renders route as normally when used with options param', async () => {
    const app = createApp();
    const handler = toWebHandler(app);
    app.use(clerkMiddleware(MOCK_OPTIONS));
    app.use(
      '/',
      eventHandler(event => event.context.auth()),
    );
    const response = await handler(new Request(new URL('/', 'http://localhost')));

    expect(response.status).toBe(200);
    expect(authenticateRequestMock).toHaveBeenCalledWith(expect.any(Request), expect.objectContaining(MOCK_OPTIONS));
    expect(await response.json()).toEqual(SESSION_AUTH_RESPONSE);
  });

  test('preserves multiple Set-Cookie headers returned by authenticateRequest', async () => {
    const authHeaders = new Headers();
    const cookies = [
      '__clerk_handshake=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax',
      '__session=refreshed; Path=/; HttpOnly; SameSite=Lax',
    ];
    cookies.forEach(cookie => authHeaders.append('set-cookie', cookie));
    authHeaders.set('x-clerk-auth-status', 'signed-in');
    authenticateRequestMock.mockResolvedValueOnce({
      toAuth: () => SESSION_AUTH_RESPONSE,
      headers: authHeaders,
    });

    const app = createApp();
    const handler = toWebHandler(app);
    app.use(clerkMiddleware());
    app.use(
      '/',
      eventHandler(event => event.context.auth()),
    );

    const response = await handler(new Request(new URL('/', 'http://localhost')));

    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toEqual(cookies);
    expect(response.headers.get('x-clerk-auth-status')).toBe('signed-in');
  });

  test('executes handler and renders route when used with a custom handler', async () => {
    const app = createApp();
    const handler = toWebHandler(app);
    app.use(
      clerkMiddleware(event => {
        setResponseHeader(event, 'a-custom-header', '1');
      }),
    );
    app.use(
      '/',
      eventHandler(event => event.context.auth()),
    );
    const response = await handler(new Request(new URL('/', 'http://localhost')));

    expect(response.status).toBe(200);
    expect(response.headers.get('a-custom-header')).toBe('1');
    expect(await response.json()).toEqual(SESSION_AUTH_RESPONSE);
  });

  test('executes handler and renders route when used with a custom handler and options', async () => {
    const app = createApp();
    const handler = toWebHandler(app);
    app.use(
      clerkMiddleware(event => {
        setResponseHeader(event, 'a-custom-header', '1');
      }, MOCK_OPTIONS),
    );
    app.use(
      '/',
      eventHandler(event => event.context.auth()),
    );
    const response = await handler(new Request(new URL('/', 'http://localhost')));

    expect(response.status).toBe(200);
    expect(response.headers.get('a-custom-header')).toBe('1');
    expect(authenticateRequestMock).toHaveBeenCalledWith(expect.any(Request), expect.objectContaining(MOCK_OPTIONS));
    expect(await response.json()).toEqual(SESSION_AUTH_RESPONSE);
  });

  describe('Poppy discovery', () => {
    const artifact = {
      organization: { domain: 'example.com', name: 'Example' },
      auth: { issuer: 'https://clerk.example.com', scopes: { openid: {}, profile: {} } },
    };
    const apis = [{ type: 'mcp', url: 'https://mcp.example.com/mcp', description: 'Look up orders.' }];

    beforeEach(() => {
      vi.clearAllMocks();
      getPoppyJson.mockResolvedValue(artifact);
    });

    test.each([
      { poppy: true, expected: artifact },
      { poppy: { apis }, expected: { ...artifact, apis } },
    ])('serves discovery from the module configuration $poppy', async ({ poppy, expected }) => {
      const app = createApp();
      app.use(automaticMiddleware);
      await vi.mocked(useRuntimeConfig).withImplementation(
        () => ({
          public: { clerk: { publishableKey: 'pk_test_Y2xlcmsuY2xlcmsuY29tJA' } },
          clerk: { secretKey: 'sk_test_runtime', poppy },
        }),
        async () => {
          const response = await toWebHandler(app)(new Request('https://localhost/.well-known/poppy.json'));
          expect(response.status).toBe(200);
          expect(await response.json()).toEqual(expected);
          expect(getPoppyJson).toHaveBeenCalledOnce();
          expect(authenticateRequestMock).not.toHaveBeenCalled();
        },
      );
    });

    test('lets manual middleware disable discovery configured in the module', async () => {
      const app = createApp();
      const handler = vi.fn();
      app.use(clerkMiddleware(handler, { poppy: false }));
      app.use(eventHandler(() => ({ status: 'ok' })));
      vi.mocked(useRuntimeConfig).mockReturnValueOnce({
        public: { clerk: { publishableKey: 'pk_test_Y2xlcmsuY2xlcmsuY29tJA' } },
        clerk: { secretKey: 'sk_test_runtime', poppy: true },
      });

      const response = await toWebHandler(app)(new Request('https://localhost/.well-known/poppy.json'));

      expect(await response.json()).toEqual({ status: 'ok' });
      expect(getPoppyJson).not.toHaveBeenCalled();
      expect(handler).toHaveBeenCalledOnce();
    });

    test('serves the configured APIs with the middleware keys and runtime API settings', async () => {
      vi.mocked(useRuntimeConfig).mockReturnValueOnce({
        public: { clerk: { publishableKey: 'pk_test_runtime' } },
        clerk: { secretKey: 'sk_test_runtime', apiUrl: 'https://api.example.com', apiVersion: 'v2' },
      });
      const app = createApp();
      app.use(clerkMiddleware({ ...MOCK_OPTIONS, poppy: { apis } }));

      const response = await toWebHandler(app)(new Request('https://localhost/.well-known/poppy.json?query=1'));

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual({ ...artifact, apis });
      expect(createClerkClient).toHaveBeenCalledWith(
        expect.objectContaining({
          secretKey: MOCK_OPTIONS.secretKey,
          publishableKey: MOCK_OPTIONS.publishableKey,
          apiUrl: 'https://api.example.com',
          apiVersion: 'v2',
        }),
      );
      expect(getPoppyJson).toHaveBeenCalledOnce();
      expect(authenticateRequestMock).not.toHaveBeenCalled();
    });

    test('serves protected resource metadata before authentication and the custom handler', async () => {
      const app = createApp();
      const handler = vi.fn();
      const publishableKey = 'pk_test_c2FmZS1lZ3JldC00Ni5jbGVyay5hY2NvdW50c3N0YWdlLmRldiQ';
      app.use(clerkMiddleware(handler, { poppy: true, publishableKey }));

      const response = await toWebHandler(app)(new Request('https://localhost/.well-known/oauth-protected-resource'));

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual({
        resource: 'https://example.com',
        resource_name: 'Example',
        authorization_servers: ['https://clerk.example.com'],
        scopes_supported: ['openid', 'profile'],
        bearer_methods_supported: ['header'],
      });
      expect(createClerkClient).toHaveBeenCalledWith(
        expect.objectContaining({ secretKey: 'sk_test_runtime', apiUrl: 'https://api.clerkstage.dev' }),
      );
      expect(getPoppyJson).toHaveBeenCalledOnce();
      expect(authenticateRequestMock).not.toHaveBeenCalled();
      expect(handler).not.toHaveBeenCalled();
    });

    test.each(['HEAD', 'POST'])('rejects %s without fetching metadata', async method => {
      const app = createApp();
      app.use(clerkMiddleware({ poppy: true }));

      const response = await toWebHandler(app)(new Request('https://localhost/.well-known/poppy.json', { method }));

      expect(response.status).toBe(405);
      expect(response.headers.get('allow')).toBe('GET');
      expect(getPoppyJson).not.toHaveBeenCalled();
      expect(authenticateRequestMock).not.toHaveBeenCalled();
    });

    test.each([
      { path: '/.well-known/poppy.json', poppy: false },
      { path: '/.well-known/oauth-protected-resource', poppy: undefined },
      { path: '/account', poppy: { apis } },
      { path: '//account/.well-known/poppy.json', poppy: true },
      { path: '//account/.well-known/oauth-protected-resource', poppy: true },
    ])('preserves auth, SSR state and the handler on $path', async ({ path, poppy }) => {
      const app = createApp();
      const handler = vi.fn();
      app.use(clerkMiddleware(handler, { poppy }));
      app.use(eventHandler(event => ({ auth: event.context.auth(), state: event.context.__clerk_initial_state })));

      const response = await toWebHandler(app)(new Request('https://localhost' + path));

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toEqual({
        auth: SESSION_AUTH_RESPONSE,
        state: expect.objectContaining({ userId: SESSION_AUTH_RESPONSE.userId }),
      });
      expect(JSON.stringify(body)).not.toContain(apis[0].url);
      expect(getPoppyJson).not.toHaveBeenCalled();
      expect(handler).toHaveBeenCalledOnce();
    });
  });

  describe('machine authentication', () => {
    test('returns machine auth object when acceptsToken is machine token type', async () => {
      authenticateRequestMock.mockResolvedValueOnce({
        toAuth: () => MACHINE_AUTH_RESPONSE,
        headers: new Headers(),
      });

      const app = createApp();
      const handler = toWebHandler(app);
      app.use(clerkMiddleware());
      app.use(
        '/',
        eventHandler(event => event.context.auth({ acceptsToken: 'api_key' })),
      );
      const response = await handler(new Request(new URL('/', 'http://localhost')));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(MACHINE_AUTH_RESPONSE);
    });

    test('returns machine auth object when acceptsToken array includes machine token type', async () => {
      authenticateRequestMock.mockResolvedValueOnce({
        toAuth: () => MACHINE_AUTH_RESPONSE,
        headers: new Headers(),
      });

      const app = createApp();
      const handler = toWebHandler(app);
      app.use(clerkMiddleware());
      app.use(
        '/',
        eventHandler(event => event.context.auth({ acceptsToken: ['session_token', 'api_key'] })),
      );
      const response = await handler(new Request(new URL('/', 'http://localhost')));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(MACHINE_AUTH_RESPONSE);
    });

    test('returns any auth object when acceptsToken is any', async () => {
      authenticateRequestMock.mockResolvedValueOnce({
        toAuth: () => MACHINE_AUTH_RESPONSE,
        headers: new Headers(),
      });

      const app = createApp();
      const handler = toWebHandler(app);
      app.use(clerkMiddleware());
      app.use(
        '/',
        eventHandler(event => event.context.auth({ acceptsToken: 'any' })),
      );
      const response = await handler(new Request(new URL('/', 'http://localhost')));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(MACHINE_AUTH_RESPONSE);
    });

    test('returns unauthenticated machine object when token type does not match acceptsToken', async () => {
      authenticateRequestMock.mockResolvedValueOnce({
        toAuth: () => MACHINE_AUTH_RESPONSE,
        headers: new Headers(),
      });

      const app = createApp();
      const handler = toWebHandler(app);
      app.use(clerkMiddleware());
      app.use(
        '/',
        eventHandler(event => event.context.auth({ acceptsToken: 'm2m_token' })),
      );
      const response = await handler(new Request(new URL('/', 'http://localhost')));

      expect(response.status).toBe(200);
      const result = await response.json();
      expect(result.tokenType).toBe('m2m_token');
      expect(result.isAuthenticated).toBe(false);
      expect(result.id).toBe(null);
    });

    test('returns invalid token object when token type is not in acceptsToken array', async () => {
      authenticateRequestMock.mockResolvedValueOnce({
        toAuth: () => MACHINE_AUTH_RESPONSE,
        headers: new Headers(),
      });

      const app = createApp();
      const handler = toWebHandler(app);
      app.use(clerkMiddleware());
      app.use(
        '/',
        eventHandler(event => event.context.auth({ acceptsToken: ['session_token', 'm2m_token'] })),
      );
      const response = await handler(new Request(new URL('/', 'http://localhost')));

      expect(response.status).toBe(200);
      const result = await response.json();
      expect(result.tokenType).toBe(null);
      expect(result.isAuthenticated).toBe(false);
    });
  });
});
