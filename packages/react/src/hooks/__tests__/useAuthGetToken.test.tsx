import type { InitialState } from '@clerk/shared/types';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  resetGetTokenHarness,
  SESSION_COOKIE,
  sessionJwt,
  setCookie,
  settlement,
  setup,
  signedInState,
  SUFFIXED_SESSION_COOKIE,
  waitForPendingWork,
} from './getTokenHarness';

afterEach(resetGetTokenHarness);

describe('useAuth().getToken() before Clerk has loaded', () => {
  describe('without experimental.tokenFromSessionCookie', () => {
    it.each([
      ['is not set', undefined],
      ['is false', { tokenFromSessionCookie: false }],
    ])('waits for Clerk to load when the option %s', async (_name, experimental) => {
      setCookie(SUFFIXED_SESSION_COOKIE, sessionJwt());
      setCookie(SESSION_COOKIE, sessionJwt());
      const { result, finishLoading, sessionGetToken, isomorphicClerk } = setup({ experimental });

      const token = result.current.getToken();
      const settled = settlement(token);
      await waitForPendingWork();

      expect(settled).not.toHaveBeenCalled();
      expect(isomorphicClerk.loaded).toBe(false);

      finishLoading();

      await expect(token).resolves.toBe('token-from-clerk-js');
      expect(sessionGetToken).toHaveBeenCalledTimes(1);
    });

    it('does not read cookies or compute the cookie suffix', async () => {
      setCookie(SUFFIXED_SESSION_COOKIE, sessionJwt());
      const digest = vi.spyOn(globalThis.crypto.subtle, 'digest');
      const cookieRead = vi.spyOn(Document.prototype, 'cookie', 'get');
      const { result, finishLoading } = setup();

      const token = result.current.getToken();
      await waitForPendingWork();
      finishLoading();
      await token;

      expect(cookieRead).not.toHaveBeenCalled();
      expect(digest).not.toHaveBeenCalled();
    });
  });

  describe('with experimental.tokenFromSessionCookie', () => {
    const experimental = { tokenFromSessionCookie: true };

    it('resolves with the suffixed session cookie token without waiting for Clerk to load', async () => {
      const cookieToken = sessionJwt();
      setCookie(SUFFIXED_SESSION_COOKIE, cookieToken);
      const { result, sessionGetToken, isomorphicClerk } = setup({ experimental });

      await expect(result.current.getToken()).resolves.toBe(cookieToken);

      expect(isomorphicClerk.loaded).toBe(false);
      expect(sessionGetToken).not.toHaveBeenCalled();
    });

    it('resolves with the unsuffixed session cookie token when there is no suffixed cookie', async () => {
      const cookieToken = sessionJwt();
      setCookie(SESSION_COOKIE, cookieToken);
      const { result } = setup({ experimental });

      await expect(result.current.getToken()).resolves.toBe(cookieToken);
    });

    it('prefers the suffixed cookie over an unsuffixed cookie from another Clerk instance', async () => {
      const cookieToken = sessionJwt();
      setCookie(SESSION_COOKIE, sessionJwt({ sid: 'sess_other_instance' }));
      setCookie(SUFFIXED_SESSION_COOKIE, cookieToken);
      const { result } = setup({ experimental });

      await expect(result.current.getToken()).resolves.toBe(cookieToken);
    });

    it('resolves with the organization token when the page was rendered for that organization', async () => {
      const cookieToken = sessionJwt({ o: { id: 'org_page' } });
      setCookie(SUFFIXED_SESSION_COOKIE, cookieToken);
      const { result } = setup({
        experimental,
        initialState: { ...signedInState, orgId: 'org_page', orgRole: 'org:admin' } as InitialState,
      });

      await expect(result.current.getToken()).resolves.toBe(cookieToken);
    });

    it.each([
      ['belongs to another session', () => sessionJwt({ sid: 'sess_other' })],
      ['is for another organization', () => sessionJwt({ o: { id: 'org_other' } })],
      ['is about to expire', () => sessionJwt({ exp: Date.now() / 1000 + 5 })],
      ['is for a pending session', () => sessionJwt({ sts: 'pending' })],
      ['cannot be decoded', () => 'not-a-jwt'],
    ])('waits for Clerk to load when the cookie token %s', async (_name, cookie) => {
      setCookie(SUFFIXED_SESSION_COOKIE, cookie());
      const { result, finishLoading } = setup({ experimental });

      const token = result.current.getToken();
      const settled = settlement(token);
      await waitForPendingWork();

      expect(settled).not.toHaveBeenCalled();

      finishLoading();

      await expect(token).resolves.toBe('token-from-clerk-js');
    });

    it('waits for Clerk to load when there is no session cookie', async () => {
      const { result, finishLoading } = setup({ experimental });

      const token = result.current.getToken();
      const settled = settlement(token);
      await waitForPendingWork();

      expect(settled).not.toHaveBeenCalled();

      finishLoading({ signedIn: false });

      await expect(token).resolves.toBeNull();
    });

    it('waits for Clerk to load when the page was not rendered with a session', async () => {
      setCookie(SUFFIXED_SESSION_COOKIE, sessionJwt());
      const { result, finishLoading } = setup({ experimental, initialState: {} as InitialState });

      const token = result.current.getToken();
      const settled = settlement(token);
      await waitForPendingWork();

      expect(settled).not.toHaveBeenCalled();

      finishLoading();

      await expect(token).resolves.toBe('token-from-clerk-js');
    });

    it.each([
      ['template', { template: 'supabase' }],
      ['organizationId', { organizationId: 'org_other' }],
      ['skipCache', { skipCache: true }],
    ])('waits for Clerk to load and forwards the options when called with %s', async (_name, options) => {
      setCookie(SUFFIXED_SESSION_COOKIE, sessionJwt());
      const { result, finishLoading, sessionGetToken } = setup({ experimental });

      const token = result.current.getToken(options);
      const settled = settlement(token);
      await waitForPendingWork();

      expect(settled).not.toHaveBeenCalled();

      finishLoading();

      await expect(token).resolves.toBe('token-from-clerk-js');
      expect(sessionGetToken).toHaveBeenCalledWith(options);
    });

    it('resolves with the token from Clerk when Clerk finishes loading before the cookie is read', async () => {
      setCookie(SUFFIXED_SESSION_COOKIE, sessionJwt());
      const { result, finishLoading } = setup({ experimental });

      const token = result.current.getToken();
      finishLoading();

      await expect(token).resolves.toBe('token-from-clerk-js');
    });

    it('resolves with null when Clerk loads signed out before the cookie is read', async () => {
      setCookie(SUFFIXED_SESSION_COOKIE, sessionJwt());
      const { result, finishLoading } = setup({ experimental });

      const token = result.current.getToken();
      finishLoading({ signedIn: false });

      await expect(token).resolves.toBeNull();
    });

    it('resolves with the token from Clerk once Clerk has loaded, without reading the cookie', async () => {
      const digest = vi.spyOn(globalThis.crypto.subtle, 'digest');
      setCookie(SUFFIXED_SESSION_COOKIE, sessionJwt());
      const { result, finishLoading, sessionGetToken, isomorphicClerk } = setup({ experimental });
      finishLoading();
      await vi.waitFor(() => expect(isomorphicClerk.loaded).toBe(true));

      await expect(result.current.getToken()).resolves.toBe('token-from-clerk-js');
      expect(sessionGetToken).toHaveBeenCalledTimes(1);
      expect(digest).not.toHaveBeenCalled();
    });

    it('computes the cookie suffix once for concurrent calls from several components', async () => {
      const digest = vi.spyOn(globalThis.crypto.subtle, 'digest');
      const cookieToken = sessionJwt();
      setCookie(SUFFIXED_SESSION_COOKIE, cookieToken);
      const { result, renderUseAuth } = setup({ experimental });
      const other = renderUseAuth();

      const tokens = await Promise.all([
        result.current.getToken(),
        result.current.getToken(),
        other.result.current.getToken(),
        other.result.current.getToken(),
      ]);

      expect(tokens).toEqual([cookieToken, cookieToken, cookieToken, cookieToken]);
      expect(digest).toHaveBeenCalledTimes(1);
    });

    it('reads the cookie on every call', async () => {
      const first = sessionJwt({ sub: 'user_1', iat: 1 });
      const second = sessionJwt({ sub: 'user_1', iat: 2 });
      const { result } = setup({ experimental });

      setCookie(SUFFIXED_SESSION_COOKIE, first);
      await expect(result.current.getToken()).resolves.toBe(first);

      setCookie(SUFFIXED_SESSION_COOKIE, second);
      await expect(result.current.getToken()).resolves.toBe(second);
    });

    it('falls back to the unsuffixed cookie when the cookie suffix cannot be computed', async () => {
      vi.spyOn(globalThis.crypto.subtle, 'digest').mockRejectedValue(new Error('insecure context'));
      const cookieToken = sessionJwt();
      setCookie(SESSION_COOKIE, cookieToken);
      const { result } = setup({ experimental });

      await expect(result.current.getToken()).resolves.toBe(cookieToken);
    });

    it('keeps the same getToken function across renders', () => {
      const { result, rerender } = setup({ experimental });
      const { getToken } = result.current;

      rerender();

      expect(result.current.getToken).toBe(getToken);
    });

    it('throws in a non-browser environment', async () => {
      setCookie(SUFFIXED_SESSION_COOKIE, sessionJwt());
      const { result } = setup({ experimental });
      const originalWindow = global.window;
      global.window = undefined as any;

      try {
        await expect(result.current.getToken()).rejects.toThrow(
          'useAuth().getToken() can only be used in browser environments',
        );
      } finally {
        global.window = originalWindow;
      }
    });
  });
});
