import { createClerkClient } from '@clerk/backend';
import { signedOutAuthObject } from '@clerk/backend/internal';
import type { APIContext } from 'astro';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const signedOutState = {
  status: 'signed-out',
  isAuthenticated: false,
  headers: new Headers(),
  publishableKey: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k',
  toAuth: () => signedOutAuthObject({}),
};
const signedInState = {
  ...signedOutState,
  status: 'signed-in',
  isAuthenticated: true,
  toAuth: () => ({ tokenType: 'session_token', userId: 'user_1', sessionId: 'sess_1', sessionStatus: 'active' }),
};
const handshakeState = {
  ...signedOutState,
  status: 'handshake',
  headers: new Headers({ location: 'https://clerk.example.com/v1/client/handshake' }),
};
const { authenticateRequest, getPoppyJson, resolveKeysWithKeylessFallback } = vi.hoisted(() => ({
  authenticateRequest: vi.fn(),
  getPoppyJson: vi.fn(),
  resolveKeysWithKeylessFallback: vi.fn().mockResolvedValue({}),
}));

vi.mock('@clerk/backend', () => ({
  createClerkClient: vi.fn(() => ({ authenticateRequest, artifacts: { getPoppyJson } })),
}));
vi.mock('#async-local-storage', async () => {
  const { AsyncLocalStorage } = await import('node:async_hooks');
  return { authAsyncStorage: new AsyncLocalStorage() };
});
vi.mock('../../utils/feature-flags', () => ({ canUseKeyless: true }));
vi.mock('../keyless/utils', () => ({ resolveKeysWithKeylessFallback }));

import { clerkMiddleware } from '../clerk-middleware';

const env = {
  PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k',
  CLERK_SECRET_KEY: 'sk_test_xxx',
};

async function render(chunks: string[]) {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      chunks.forEach(chunk => controller.enqueue(encoder.encode(chunk)));
      controller.close();
    },
  });
  const url = new URL('http://localhost/');
  const context: any = {
    request: new Request(url, { headers: { accept: 'text/html' } }),
    url,
    locals: { runtime: { env } },
    cookies: { get: () => undefined },
    redirect: () => new Response(null, { status: 307 }),
  };
  const next = () => Promise.resolve(new Response(body, { headers: { 'content-type': 'text/html' } }));
  const res: Response = await (clerkMiddleware() as any)(context, next);
  const html = await res.text();
  return { html, doc: new DOMParser().parseFromString(html, 'text/html') };
}

const payload = 'x</head><img src=x onerror=alert(document.domain)>';
const escapeAttribute = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

const head = `<!DOCTYPE html><html><head><meta name="description" content="${escapeAttribute(payload)}"><title>t</title>`;
const decode = (content: string | null | undefined) => JSON.parse(Buffer.from(content ?? '', 'base64url').toString());

beforeEach(() => {
  vi.clearAllMocks();
  authenticateRequest.mockResolvedValue(signedOutState);
});

function createRouteCache(enabled = true) {
  const routeCache = {
    enabled,
    cacheable: enabled,
    set(options: false | { maxAge: number }) {
      routeCache.cacheable = options !== false;
    },
  };
  return routeCache;
}

async function requestCachedRoute(
  handler?: (auth: () => { redirectToSignIn: () => Response }) => Response,
  routeCache: ReturnType<typeof createRouteCache> | null = createRouteCache(),
) {
  const url = new URL('http://localhost/cached');
  const context: any = {
    request: new Request(url),
    url,
    locals: { runtime: { env } },
    redirect: () => new Response(null, { status: 307 }),
    ...(routeCache && { cache: routeCache }),
  };
  const next = () => {
    routeCache?.set({ maxAge: 300 });
    return Promise.resolve(Response.json({ userId: context.locals.auth().userId }));
  };
  const res: Response = await (clerkMiddleware(handler as any) as any)(context, next);
  return { res, routeCache };
}

describe('clerkMiddleware', () => {
  it('injects the Clerk tags into the head without breaking out of attributes that contain </head>', async () => {
    const { doc } = await render([`${head}</head><body>`, '</body></html>']);

    expect(doc.querySelector('img[onerror]')).toBeNull();
    expect(decode(doc.head.querySelector('meta[name="clerk-astro-data"]')?.getAttribute('content'))).toMatchObject({
      userId: null,
    });
    expect(decode(doc.head.querySelector('meta[name="clerk-astro-safe-vars"]')?.getAttribute('content'))).toMatchObject(
      {
        publishableKey: env.PUBLIC_CLERK_PUBLISHABLE_KEY,
      },
    );
    expect(doc.head.querySelector('link[rel="preload"][as="script"]')).not.toBeNull();
  });

  it('inserts tags with no quotes or end tags, so they cannot close the context they land in', async () => {
    const { html } = await render([`${head}</head><body></body></html>`]);
    const inserted = html.slice(head.length, html.indexOf('</head>', head.length));

    expect(inserted).toContain('clerk-astro-data');
    expect(inserted).not.toMatch(/["'`]|<\//);
  });

  describe('Poppy discovery', () => {
    const metadata = {
      organization: { domain: 'app.example.com' },
      auth: { issuer: 'https://issuer.example.com', scopes: { profile: {} } },
    };
    const apis = [{ type: 'mcp', url: 'https://mcp.example.com/mcp', description: 'Look up orders.' }];

    function createContext(path = '/.well-known/poppy.json', method = 'GET') {
      const url = new URL(path, 'http://localhost');
      const cache = createRouteCache();
      const context = {
        request: new Request(url, { method }),
        url,
        locals: { runtime: { env } },
        cache,
      } as unknown as APIContext;
      const next = vi.fn(() => Promise.resolve(new Response('app')));
      return { context, cache, next };
    }

    beforeEach(() => {
      getPoppyJson.mockResolvedValue(metadata);
    });

    it('serves configured APIs with the middleware keys before authentication or app handlers', async () => {
      const { context, cache, next } = createContext();
      const handler = vi.fn();
      const keys = { secretKey: 'sk_test_override', publishableKey: 'pk_test_override' };
      const onRequest = clerkMiddleware(handler, { ...keys, poppy: { apis } });

      const response = await onRequest(context, next);

      expect(await response?.json()).toEqual({ ...metadata, apis });
      expect(response?.headers.get('Cache-Control')).toBe('no-store');
      expect(createClerkClient).toHaveBeenCalledWith(expect.objectContaining(keys));
      expect(getPoppyJson).toHaveBeenCalledTimes(1);
      expect(authenticateRequest).not.toHaveBeenCalled();
      expect(handler).not.toHaveBeenCalled();
      expect(next).not.toHaveBeenCalled();
      expect(context.locals).toEqual({ runtime: { env } });
      expect(cache.cacheable).toBe(false);
    });

    it('serves protected resource metadata with the runtime keys', async () => {
      const { context, cache, next } = createContext('/.well-known/oauth-protected-resource');
      const response = await clerkMiddleware({ poppy: true })(context, next);

      expect(await response?.json()).toMatchObject({ resource: 'https://app.example.com' });
      expect(createClerkClient).toHaveBeenCalledWith(
        expect.objectContaining({
          secretKey: env.CLERK_SECRET_KEY,
          publishableKey: env.PUBLIC_CLERK_PUBLISHABLE_KEY,
        }),
      );
      expect(cache.cacheable).toBe(false);
    });

    it('uses the keys resolved by keyless mode', async () => {
      const { context, next } = createContext();
      const keys = { secretKey: 'sk_test_keyless', publishableKey: 'pk_test_keyless' };
      resolveKeysWithKeylessFallback.mockResolvedValueOnce(keys);

      const response = await clerkMiddleware({ poppy: true })(context, next);

      expect(await response?.json()).toEqual(metadata);
      expect(createClerkClient).toHaveBeenCalledWith(expect.objectContaining(keys));
    });

    it('rejects unsupported methods without fetching metadata or caching the response', async () => {
      const { context, cache, next } = createContext('/.well-known/poppy.json', 'POST');
      const response = await clerkMiddleware({ poppy: true })(context, next);

      expect(response?.status).toBe(405);
      expect(response?.headers.get('Allow')).toBe('GET');
      expect(getPoppyJson).not.toHaveBeenCalled();
      expect(cache.cacheable).toBe(false);
    });

    it('skips discovery during prerendering', async () => {
      const { context, next } = createContext();
      const response = await clerkMiddleware({ poppy: true })({ ...context, isPrerendered: true }, next);

      expect(await response?.text()).toBe('app');
      expect(getPoppyJson).not.toHaveBeenCalled();
      expect(authenticateRequest).not.toHaveBeenCalled();
    });

    it.each([false, undefined])('leaves discovery routes to the app with poppy set to %s', async poppy => {
      const { context, next } = createContext();
      const response = await clerkMiddleware({ poppy })(context, next);

      expect(await response?.text()).toBe('app');
      expect(getPoppyJson).not.toHaveBeenCalled();
    });

    it('authenticates ordinary requests and runs the custom handler', async () => {
      authenticateRequest.mockResolvedValue(signedInState);
      const { context, next } = createContext('/profile');
      const onRequest = clerkMiddleware(auth => Response.json({ userId: auth().userId }), { poppy: { apis } });

      const response = await onRequest(context, next);

      expect(await response?.json()).toEqual({ userId: 'user_1' });
      expect(authenticateRequest.mock.calls[0]?.[1]).not.toHaveProperty('poppy');
      expect(getPoppyJson).not.toHaveBeenCalled();
    });
  });

  describe('Astro route caching', () => {
    it('leaves a signed-out response cacheable', async () => {
      const { res, routeCache } = await requestCachedRoute();

      expect(await res.json()).toEqual({ userId: null });
      expect(routeCache?.cacheable).toBe(true);
    });

    it('keeps a response rendered for an authenticated request out of the cache, even when the route opts in', async () => {
      authenticateRequest.mockResolvedValue(signedInState);

      const { res, routeCache } = await requestCachedRoute();

      expect(await res.json()).toEqual({ userId: 'user_1' });
      expect(routeCache?.cacheable).toBe(false);
    });

    it('keeps a redirect to sign-in out of the cache', async () => {
      const { res, routeCache } = await requestCachedRoute(auth => auth().redirectToSignIn());

      expect(res.status).toBe(307);
      expect(routeCache?.cacheable).toBe(false);
    });

    it('keeps a handshake redirect out of the cache', async () => {
      authenticateRequest.mockResolvedValue(handshakeState);

      const { res, routeCache } = await requestCachedRoute();

      expect(res.status).toBe(307);
      expect(routeCache?.cacheable).toBe(false);
    });

    it('does not touch the cache when no cache provider is active', async () => {
      authenticateRequest.mockResolvedValue(signedInState);
      const routeCache = createRouteCache(false);
      const set = vi.spyOn(routeCache, 'set');

      await requestCachedRoute(undefined, routeCache);

      expect(set).not.toHaveBeenCalledWith(false);
    });

    it('serves authenticated requests on Astro versions without a route cache', async () => {
      authenticateRequest.mockResolvedValue(signedInState);

      const { res } = await requestCachedRoute(undefined, null);

      expect(await res.json()).toEqual({ userId: 'user_1' });
    });
  });
});
