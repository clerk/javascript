import { expect, it, vi } from 'vitest';

vi.mock('#async-local-storage', async () => {
  const { AsyncLocalStorage } = await import('node:async_hooks');
  return { authAsyncStorage: new AsyncLocalStorage() };
});
vi.mock('../../utils/feature-flags', () => ({ canUseKeyless: false }));

import { clerkMiddleware } from '../clerk-middleware';

it('sends the middleware secretKey when resolving a handshake nonce', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ directives: [] }));
  const url = new URL('http://localhost/?__clerk_handshake_nonce=test_nonce');
  const context: any = {
    request: new Request(url),
    url,
    locals: {
      runtime: {
        env: {
          PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k',
          CLERK_SECRET_KEY: 'sk_test_env',
        },
      },
    },
  };

  await (clerkMiddleware({ secretKey: 'sk_test_middleware' }) as any)(context, () =>
    Promise.resolve(new Response('ok')),
  );

  const requests = fetchSpy.mock.calls.map(([input, init]) => new Request(input, init));
  expect(requests.map(({ url, headers }) => [url, headers.get('authorization')])).toEqual([
    ['https://api.clerk.com/v1/clients/handshake_payload?nonce=test_nonce', 'Bearer sk_test_middleware'],
  ]);
});
