import { signedOutAuthObject } from '@clerk/backend/internal';
import { expect, it, vi } from 'vitest';

const { authenticateRequest } = vi.hoisted(() => ({ authenticateRequest: vi.fn() }));

vi.mock('../clerk-client', () => ({
  createClerkClientWithOptions: () => ({ authenticateRequest }),
}));
vi.mock('#async-local-storage', async () => {
  const { AsyncLocalStorage } = await import('node:async_hooks');
  return { authAsyncStorage: new AsyncLocalStorage() };
});
vi.mock('../../utils/feature-flags', () => ({ canUseKeyless: false }));

import { clerkMiddleware } from '../clerk-middleware';

it('verifies session tokens with CLERK_JWT_KEY when it is set', async () => {
  authenticateRequest.mockResolvedValue({
    status: 'signed-out',
    headers: new Headers(),
    publishableKey: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k',
    toAuth: () => signedOutAuthObject({}),
  });
  const url = new URL('http://localhost/');
  const context: any = {
    request: new Request(url),
    url,
    locals: {
      runtime: {
        env: {
          PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k',
          CLERK_SECRET_KEY: 'sk_test_xxx',
          CLERK_JWT_KEY: 'jwt-key-from-env',
        },
      },
    },
  };

  await (clerkMiddleware() as any)(context, () => Promise.resolve(new Response('ok')));

  expect(authenticateRequest).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.objectContaining({ jwtKey: 'jwt-key-from-env' }),
  );
});
