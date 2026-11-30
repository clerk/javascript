import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  resetGetTokenHarness,
  sessionJwt,
  setCookie,
  settlement,
  setup,
  SUFFIXED_SESSION_COOKIE,
  waitForPendingWork,
} from './getTokenHarness';

const sessionCookieTokenImports = vi.hoisted(() => ({ count: 0 }));

vi.mock('../sessionCookieToken', () => {
  sessionCookieTokenImports.count++;
  throw new Error('Failed to fetch dynamically imported module');
});

afterEach(resetGetTokenHarness);

describe('useAuth().getToken() when the session cookie token code cannot be loaded', () => {
  it('does not load it when experimental.tokenFromSessionCookie is off', async () => {
    setCookie(SUFFIXED_SESSION_COOKIE, sessionJwt());
    const { result, finishLoading } = setup();

    const token = result.current.getToken();
    finishLoading();

    await expect(token).resolves.toBe('token-from-clerk-js');
    expect(sessionCookieTokenImports.count).toBe(0);
  });

  it('waits for Clerk to load, attempting the load once for concurrent calls', async () => {
    setCookie(SUFFIXED_SESSION_COOKIE, sessionJwt());
    const { result, finishLoading, renderUseAuth } = setup({ experimental: { tokenFromSessionCookie: true } });
    const other = renderUseAuth();

    const tokens = Promise.all([result.current.getToken(), result.current.getToken(), other.result.current.getToken()]);
    const settled = settlement(tokens.then(() => null));
    await waitForPendingWork();

    expect(settled).not.toHaveBeenCalled();

    finishLoading();

    await expect(tokens).resolves.toEqual(['token-from-clerk-js', 'token-from-clerk-js', 'token-from-clerk-js']);
    expect(sessionCookieTokenImports.count).toBe(1);
  });
});
