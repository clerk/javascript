import { createApp, eventHandler, toWebHandler } from 'h3';
import { expect, test, vi } from 'vitest';

import { clerkMiddleware } from '../clerkMiddleware';

vi.stubGlobal('PACKAGE_NAME', '@clerk/nuxt');
vi.stubGlobal('PACKAGE_VERSION', '0.0.0-test');

vi.mock('#imports', async () => {
  const h3 = await import('h3');
  return {
    ...h3,
    useRuntimeConfig: () => ({
      public: { clerk: { publishableKey: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k' } },
      clerk: { secretKey: 'sk_test_env', apiUrl: 'https://api.env.test', apiVersion: 'v1' },
    }),
  };
});

test('sends the middleware secretKey, apiUrl and apiVersion when resolving a handshake nonce', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ directives: [] }));
  const app = createApp();
  app.use(
    clerkMiddleware({ secretKey: 'sk_test_middleware', apiUrl: 'https://api.middleware.test', apiVersion: 'v2' }),
  );
  app.use(eventHandler(() => 'ok'));

  await toWebHandler(app)(new Request('http://localhost/?__clerk_handshake_nonce=test_nonce'));

  const requests = fetchSpy.mock.calls.map(([input, init]) => new Request(input, init));
  expect(requests).toHaveLength(1);
  expect(requests[0].url).toBe('https://api.middleware.test/v2/clients/handshake_payload?nonce=test_nonce');
  expect(requests[0].headers.get('authorization')).toBe('Bearer sk_test_middleware');
});
