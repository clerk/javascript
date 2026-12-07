import { signedOutAuthObject } from '@clerk/backend/internal';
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
const { authenticateRequest } = vi.hoisted(() => ({ authenticateRequest: vi.fn() }));

vi.mock('../clerk-client', () => ({
  clerkClient: () => ({ authenticateRequest }),
}));
vi.mock('#async-local-storage', async () => {
  const { AsyncLocalStorage } = await import('node:async_hooks');
  return { authAsyncStorage: new AsyncLocalStorage() };
});
vi.mock('../../utils/feature-flags', () => ({ canUseKeyless: false }));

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
  routeCache: ReturnType<typeof createRouteCache> | undefined = createRouteCache(),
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

      const { res } = await requestCachedRoute(undefined, undefined);

      expect(await res.json()).toEqual({ userId: 'user_1' });
    });
  });
});
