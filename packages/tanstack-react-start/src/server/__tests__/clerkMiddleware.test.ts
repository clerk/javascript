import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';

import { clerkMiddleware } from '../clerkMiddleware';

const poppyPath = '/.well-known/poppy.json';
const resourcePath = '/.well-known/oauth-protected-resource';
const keys = {
  publishableKey: 'pk_test_Zm9vLWJhci0xMi5jbGVyay5hY2NvdW50cy5kZXYk',
  secretKey: 'sk_test_example',
};
const apis = [{ type: 'mcp', url: 'https://example.com/mcp', description: 'Search' }] as const;
const metadata = {
  organization: { domain: 'example.com' },
  auth: { issuer: 'https://issuer.example.com', scopes: { profile: {} } },
};

describe('clerkMiddleware Poppy discovery', () => {
  const next = vi.fn();

  beforeEach(() => {
    next.mockResolvedValue({ response: new Response() });
    vi.stubEnv('CLERK_API_URL', '');
    vi.stubEnv('CLERK_API_VERSION', 'v1');
    vi.stubEnv('CLERK_TELEMETRY_DISABLED', 'true');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json({ object: 'artifact', data: metadata }))),
    );
  });

  afterEach(() => {
    next.mockReset();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each([
    [poppyPath, metadata],
    [resourcePath, { resource: 'https://example.com' }],
  ] as const)('serves %s before the route handler', async (pathname, expected) => {
    const { server } = clerkMiddleware({ ...keys, poppy: true }).options;
    const request = new Request('https://app.example.com' + pathname);
    const response = await server?.({ request, pathname, context: undefined, next, handlerType: 'router' });

    assert(response instanceof Response);
    expect(await response.json()).toMatchObject(expected);
    expect(next).not.toHaveBeenCalled();
  });

  it('uses the keys and API list selected for each host', async () => {
    const { server } = clerkMiddleware(({ url }) => {
      if (url.hostname === 'example.com') {
        return Promise.resolve({ ...keys, poppy: { apis } });
      }
      return Promise.resolve({
        publishableKey: 'pk_test_Zm9vLWJhci0xMi5jbGVyay5hY2NvdW50c3N0YWdlLmRldiQ=',
        secretKey: 'sk_test_staging',
        poppy: { apis: [{ ...apis[0], url: 'https://staging.example.com/mcp' }] },
      });
    }).options;

    for (const [host, apiUrl, secretKey] of [
      ['example.com', 'https://api.clerk.com', keys.secretKey],
      ['staging.example.com', 'https://api.clerkstage.dev', 'sk_test_staging'],
    ]) {
      const request = new Request('https://' + host + poppyPath);
      const response = await server?.({
        request,
        pathname: poppyPath,
        context: undefined,
        next,
        handlerType: 'router',
      });

      assert(response instanceof Response);
      expect(await response.json()).toEqual({ ...metadata, apis: [{ ...apis[0], url: 'https://' + host + '/mcp' }] });
      const [url, init] = vi.mocked(fetch).mock.lastCall!;
      expect(url).toBe(apiUrl + '/v1/artifacts/well-known-poppy');
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer ' + secretKey);
    }
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(next).not.toHaveBeenCalled();
  });

  it.each([
    [poppyPath, false],
    [resourcePath, undefined],
    ['/dashboard', { apis }],
  ] as const)('preserves authentication and SSR state on %s', async (pathname, poppy) => {
    const { server } = clerkMiddleware(() => ({ ...keys, poppy })).options;
    const request = new Request('https://example.com' + pathname);
    await server?.({ request, pathname, context: undefined, next, handlerType: 'router' });

    expect(fetch).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
    const { context } = next.mock.calls[0]![0];
    expect(context.auth().userId).toBeNull();
    expect(context.clerkInitialState.__internal_clerk_state.__publishableKey).toBe(keys.publishableKey);
    expect(JSON.stringify(context.clerkInitialState)).not.toContain(apis[0].url);
  });
});

describe('clerkMiddleware handshake', () => {
  beforeEach(() => {
    vi.stubEnv('CLERK_SECRET_KEY', '');
    vi.stubEnv('CLERK_API_URL', '');
    vi.stubEnv('CLERK_TELEMETRY_DISABLED', 'true');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json({ directives: ['__session=; Path=/'] }))),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('fetches the handshake payload with the secretKey passed as an option', async () => {
    const { server } = clerkMiddleware(() => ({
      publishableKey: 'pk_live_' + btoa('clerk.example.com$'),
      secretKey: 'sk_live_option',
    })).options;
    const request = new Request('https://app.example.com/', {
      headers: { cookie: '__clerk_handshake_nonce=nonce; __client_uat=1' },
    });
    const next = vi.fn().mockResolvedValue({ response: new Response() });

    const result = await server?.({ request, pathname: '/', context: undefined, next, handlerType: 'router' });

    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = vi.mocked(fetch).mock.lastCall!;
    expect(new URL(url as string).pathname).toBe('/v1/clients/handshake_payload');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer sk_live_option');
    assert(result && 'response' in result);
    expect(result.response.headers.getSetCookie()).toEqual(['__session=; Path=/']);
  });
});
