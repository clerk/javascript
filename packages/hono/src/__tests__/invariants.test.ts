import { Hono } from 'hono';
import type { Context } from 'hono';
import { setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { clerkMiddleware, getAuth } from '../index';
import { verifyWebhook } from '../webhooks';

const { authenticateRequestMock, frontendApiProxyMock } = vi.hoisted(() => ({
  authenticateRequestMock: vi.fn(),
  frontendApiProxyMock: vi.fn(async () => new Response('proxied')),
}));

vi.mock('@clerk/backend/proxy', async () => {
  const actual = await vi.importActual<typeof import('@clerk/backend/proxy')>('@clerk/backend/proxy');
  return { ...actual, clerkFrontendApiProxy: frontendApiProxyMock };
});

vi.mock(import('@clerk/backend'), async importOriginal => {
  const original = await importOriginal();
  return {
    ...original,
    createClerkClient(options: Parameters<typeof original.createClerkClient>[0]) {
      const client = original.createClerkClient(options);
      vi.spyOn(client, 'authenticateRequest').mockImplementation(authenticateRequestMock);
      return client;
    },
  };
});

type HeaderInit = Record<string, string | string[]>;

const tokenTypes = ['session_token', 'api_key', 'm2m_token', 'oauth_token'] as const;

const toHeaders = (init: HeaderInit) => {
  const headers = new Headers();
  for (const [key, value] of Object.entries(init)) {
    for (const item of [value].flat()) {
      headers.append(key, item);
    }
  }
  return headers;
};

const requestState = ({
  status = 'signed-in',
  headers = {},
  tokenType = 'session_token',
}: { status?: string; headers?: HeaderInit; tokenType?: string } = {}) => ({
  status,
  headers: toHeaders(headers),
  toAuth: () => ({ tokenType, isAuthenticated: true, userId: 'user_123' }),
});

const subsets = <T>(items: readonly T[]): T[][] =>
  items.reduce<T[][]>((acc, item) => acc.concat(acc.map(subset => [...subset, item])), [[]]);

const product = <T>(alphabet: readonly T[], maxLength: number): T[][] => {
  const result: T[][] = [[]];
  let frontier: T[][] = [[]];
  for (let length = 1; length <= maxLength; length++) {
    frontier = frontier.flatMap(prefix => alphabet.map(item => [...prefix, item]));
    result.push(...frontier);
  }
  return result;
};

beforeEach(() => {
  vi.stubEnv('CLERK_SECRET_KEY', 'sk_test_secret');
  vi.stubEnv('CLERK_PUBLISHABLE_KEY', 'pk_test_publishable');
  authenticateRequestMock.mockReset();
  authenticateRequestMock.mockImplementation(async () => requestState());
  frontendApiProxyMock.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Frontend API proxy partitions requests', () => {
  const segments = ['__clerk', 'clerk', '__clerkx', 'v1', '.', '..', '%2F', ''];
  const paths = product(segments, 3).map(parts => `/${parts.join('/')}`);
  const proxyPaths = ['/__clerk', '/clerk', '/__clerk/v1', '/clerk/'];

  test.each(proxyPaths)(
    'every request under %s is forwarded, and every other request is authenticated, never both',
    async proxyPath => {
      const app = new Hono();
      app.use('*', clerkMiddleware({ frontendApiProxy: { enabled: true, path: proxyPath } }));
      app.all('*', c => c.text('handler'));
      const configured = proxyPath.replace(/\/+$/, '');

      for (const path of paths) {
        frontendApiProxyMock.mockClear();
        authenticateRequestMock.mockClear();
        const url = new URL(`http://localhost${path}`);
        const response = await app.request(url.toString());
        const underProxyPath = url.pathname === configured || url.pathname.startsWith(`${configured}/`);

        expect({ path, forwarded: frontendApiProxyMock.mock.calls.length }).toEqual({
          path,
          forwarded: underProxyPath ? 1 : 0,
        });
        expect({ path, authenticated: authenticateRequestMock.mock.calls.length }).toEqual({
          path,
          authenticated: underProxyPath ? 0 : 1,
        });
        expect({ path, body: await response.text() }).toEqual({ path, body: underProxyPath ? 'proxied' : 'handler' });
      }
    },
  );

  test('a disabled proxy forwards nothing and derives no proxyUrl', async () => {
    for (const enabled of [false, () => false]) {
      const app = new Hono();
      app.use('*', clerkMiddleware({ frontendApiProxy: { enabled } }));
      app.all('*', c => c.text('handler'));

      for (const path of paths) {
        authenticateRequestMock.mockClear();
        await app.request(new URL(`http://localhost${path}`).toString());
        expect(frontendApiProxyMock).not.toHaveBeenCalled();
        expect(authenticateRequestMock.mock.calls[0][1].proxyUrl).toBeUndefined();
      }
    }
  });

  test.fails('a proxy path without a leading slash forwards requests under it', async () => {
    const app = new Hono();
    app.use('*', clerkMiddleware({ frontendApiProxy: { enabled: true, path: 'clerk' } }));
    app.all('*', c => c.text('handler'));

    const response = await app.request('http://localhost/clerk/v1/client');

    expect(await response.text()).toBe('proxied');
  });
});

describe('every auth outcome ends in exactly one response', () => {
  const outcomes = ['signed-in', 'signed-out', 'handshake'].flatMap(status =>
    [false, true].map(hasLocation => ({ status, hasLocation })),
  );

  test.each(outcomes)('status $status with location $hasLocation', async ({ status, hasLocation }) => {
    authenticateRequestMock.mockResolvedValueOnce(
      requestState({ status, headers: hasLocation ? { location: 'https://clerk.example.com/handshake' } : {} }),
    );
    const handler = vi.fn((c: Context) => c.text('handler'));
    const app = new Hono();
    app.use('*', clerkMiddleware());
    app.get('/', handler);

    const response = await app.request('http://localhost/');

    if (hasLocation) {
      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toBe('https://clerk.example.com/handshake');
      expect(handler).not.toHaveBeenCalled();
    } else if (status === 'handshake') {
      expect(response.status).toBe(500);
      expect(handler).not.toHaveBeenCalled();
    } else {
      expect(response.status).toBe(200);
      expect(handler).toHaveBeenCalledTimes(1);
    }
  });
});

describe('response headers', () => {
  const clerkHeaders = {
    'set-cookie': ['__session=refreshed; Path=/', '__client_uat=1; Path=/'],
    'x-clerk-auth-status': 'signed-in',
  };

  const handlers: Record<string, (c: Context) => Response | Promise<Response>> = {
    'c.json() with setCookie()': c => {
      setCookie(c, 'app', '1');
      c.header('x-app', '1');
      return c.json({ ok: true });
    },
    'a new Response': () =>
      new Response('ok', {
        headers: [
          ['set-cookie', 'app=1'],
          ['x-app', '1'],
        ],
      }),
    'a thrown Error': () => {
      throw new Error('boom');
    },
    'a thrown HTTPException': () => {
      throw new HTTPException(401, { message: 'no' });
    },
  };

  test.each(Object.keys(handlers))(
    'every header from Clerk reaches the response when the handler returns %s',
    async kind => {
      authenticateRequestMock.mockResolvedValueOnce(requestState({ headers: clerkHeaders }));
      const app = new Hono();
      app.use('*', clerkMiddleware());
      app.get('/', handlers[kind]);

      const response = await app.request('http://localhost/');

      expect(response.headers.getSetCookie()).toEqual(expect.arrayContaining(clerkHeaders['set-cookie']));
      expect(response.headers.get('x-clerk-auth-status')).toBe('signed-in');
    },
  );

  test('every header from Clerk reaches a not-found response', async () => {
    authenticateRequestMock.mockResolvedValueOnce(requestState({ headers: clerkHeaders }));
    const app = new Hono();
    app.use('*', clerkMiddleware());

    const response = await app.request('http://localhost/missing');

    expect(response.status).toBe(404);
    expect(response.headers.getSetCookie()).toEqual(clerkHeaders['set-cookie']);
  });

  test('a cookie set with setCookie() survives Clerk setting cookies', async () => {
    authenticateRequestMock.mockResolvedValueOnce(requestState({ headers: clerkHeaders }));
    const app = new Hono();
    app.use('*', clerkMiddleware());
    app.get('/', handlers['c.json() with setCookie()']);

    const response = await app.request('http://localhost/');

    expect(response.headers.getSetCookie()).toContain('app=1; Path=/');
  });

  test.fails('a cookie on a Response the handler returns survives Clerk setting cookies', async () => {
    authenticateRequestMock.mockResolvedValueOnce(requestState({ headers: clerkHeaders }));
    const app = new Hono();
    app.use('*', clerkMiddleware());
    app.get('/', handlers['a new Response']);

    const response = await app.request('http://localhost/');

    expect(response.headers.getSetCookie()).toContain('app=1');
  });
});

describe('clerkMiddleware() authenticates a request once', () => {
  test.fails('applying it at two levels authenticates once and sends each header once', async () => {
    authenticateRequestMock.mockImplementation(async () =>
      requestState({ headers: { 'set-cookie': '__session=refreshed; Path=/' } }),
    );
    const api = new Hono();
    api.use('*', clerkMiddleware());
    api.get('/me', c => c.json({ userId: getAuth(c).userId }));
    const app = new Hono();
    app.use('*', clerkMiddleware());
    app.route('/api', api);

    const response = await app.request('http://localhost/api/me');

    expect(authenticateRequestMock).toHaveBeenCalledTimes(1);
    expect(response.headers.getSetCookie()).toEqual(['__session=refreshed; Path=/']);
  });
});

describe('getAuth() only returns an authenticated object for an accepted token type', () => {
  const acceptsTokenValues = [
    undefined,
    'any' as const,
    ...tokenTypes,
    ...subsets(tokenTypes).filter(subset => subset.length > 0),
  ];

  test.each(tokenTypes)('request token %s', async tokenType => {
    for (const acceptsToken of acceptsTokenValues) {
      authenticateRequestMock.mockResolvedValueOnce(requestState({ tokenType }));
      const app = new Hono();
      app.use('*', clerkMiddleware());
      app.get('/', c => {
        const auth = getAuth(c, acceptsToken === undefined ? undefined : ({ acceptsToken } as never));
        return c.json({ tokenType: auth.tokenType, isAuthenticated: auth.isAuthenticated });
      });

      const auth = await (await app.request('http://localhost/')).json();
      const accepted =
        acceptsToken === 'any' ||
        (acceptsToken === undefined ? tokenType === 'session_token' : [acceptsToken].flat().includes(tokenType));

      expect({ tokenType, acceptsToken, isAuthenticated: auth.isAuthenticated }).toEqual({
        tokenType,
        acceptsToken,
        isAuthenticated: accepted,
      });
    }
  });
});

describe('missing keys', () => {
  const keyStates = [
    { secretKey: '', publishableKey: 'pk_test_publishable' },
    { secretKey: 'sk_test_secret', publishableKey: '' },
    { secretKey: '', publishableKey: '' },
  ];

  test.each(keyStates)(
    'secretKey "$secretKey" and publishableKey "$publishableKey" stop every request before proxying or authenticating',
    async keys => {
      vi.stubEnv('CLERK_SECRET_KEY', keys.secretKey);
      vi.stubEnv('CLERK_PUBLISHABLE_KEY', keys.publishableKey);
      const handler = vi.fn((c: Context) => c.text('handler'));
      const app = new Hono();
      app.use('*', clerkMiddleware({ frontendApiProxy: { enabled: true } }));
      app.all('*', handler);

      for (const path of ['/', '/__clerk/v1/client']) {
        const response = await app.request(`http://localhost${path}`);
        expect(response.status).toBe(500);
      }
      expect(frontendApiProxyMock).not.toHaveBeenCalled();
      expect(authenticateRequestMock).not.toHaveBeenCalled();
      expect(handler).not.toHaveBeenCalled();
    },
  );
});

describe('c.get() outside clerkMiddleware()', () => {
  test('getAuth() throws an error that names clerkMiddleware()', async () => {
    const app = new Hono();
    app.get('/', c => {
      try {
        return c.json(getAuth(c));
      } catch (err) {
        return c.text((err as Error).message, 500);
      }
    });

    const response = await app.request('http://localhost/');

    expect(await response.text()).toContain('clerkMiddleware()');
  });

  test.fails("c.get('clerk') is a ClerkClient, as its type says", async () => {
    const app = new Hono();
    app.get('/', c => c.json({ type: typeof c.get('clerk') }));

    const response = await app.request('http://localhost/');

    expect(await response.json()).toEqual({ type: 'object' });
  });
});

describe('verifyWebhook()', () => {
  const signingSecret = `whsec_${btoa('clerk-hono-invariant-test-secret')}`;

  const sign = async (body: Uint8Array, { id = 'msg_1', timestamp = Math.floor(Date.now() / 1000) } = {}) => {
    const keyBytes = Uint8Array.from(atob(signingSecret.replace('whsec_', '')), ch => ch.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const prefix = new TextEncoder().encode(`${id}.${timestamp}.`);
    const message = new Uint8Array(prefix.length + body.length);
    message.set(prefix);
    message.set(body, prefix.length);
    const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, message));
    return {
      'svix-id': id,
      'svix-timestamp': String(timestamp),
      'svix-signature': `v1,${btoa(String.fromCharCode(...digest))}`,
    };
  };

  const createApp = () => {
    const app = new Hono();
    app.post('/webhooks', async c => {
      try {
        await verifyWebhook(c, { signingSecret });
        return c.json({ verified: true, body: await c.req.text() });
      } catch {
        return c.json({ verified: false });
      }
    });
    return app;
  };

  const payloads = [
    '{}',
    '{"type":"user.created","data":{"id":"user_1"}}',
    '{"data":{"first_name":"Zoë","emoji":"🔐","cjk":"認証"}}',
    `{"data":{"bio":"${'x'.repeat(10_000)}"}}`,
    '{"a":"line\\nbreak\\ttab"}',
    ' {"leading":"space"} ',
  ];

  test.each(payloads.map(p => [p.slice(0, 40), p]))(
    'accepts a correctly signed payload and leaves the body readable: %s',
    async (_label, payload) => {
      const body = new TextEncoder().encode(payload);
      const response = await createApp().request('http://localhost/webhooks', {
        method: 'POST',
        body,
        headers: await sign(body),
      });

      expect(await response.json()).toEqual({ verified: true, body: payload });
    },
  );

  test('rejects every single-byte change to a signed payload', async () => {
    const payload = new TextEncoder().encode('{"type":"user.created","data":{"id":"user_1"}}');
    const headers = await sign(payload);
    const app = createApp();

    for (let index = 0; index < payload.length; index++) {
      const tampered = payload.slice();
      tampered[index] = tampered[index] === 0x41 ? 0x42 : 0x41;
      const response = await app.request('http://localhost/webhooks', { method: 'POST', body: tampered, headers });
      expect({ index, ...(await response.json()) }).toEqual({ index, verified: false });
    }
  });

  test.fails('accepts a correctly signed payload that starts with a UTF-8 byte order mark', async () => {
    const body = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('{}')]);
    const response = await createApp().request('http://localhost/webhooks', {
      method: 'POST',
      body,
      headers: await sign(body),
    });

    expect((await response.json()).verified).toBe(true);
  });
});
