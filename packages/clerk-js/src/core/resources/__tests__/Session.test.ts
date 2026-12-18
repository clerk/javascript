import { ClerkAPIResponseError, ClerkOfflineError } from '@clerk/shared/error';
import type { InstanceType, OrganizationJSON, SessionJSON } from '@clerk/shared/types';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { clerkMock, createUser, mockFetch, mockJwt, mockNetworkFailedFetch } from '@/test/core-fixtures';
import {
  restoreDocument,
  setDocument,
  setDocumentHasFocus,
  setDocumentHasFocusValue,
  setDocumentVisibilityState,
} from '@/test/document-helpers';
import { TokenId } from '@/utils/tokenId';

import { eventBus, events } from '../../events';
import { createFapiClient } from '../../fapiClient';
import { SessionTokenCache } from '../../tokenCache';
import { BaseResource, Client, Organization, Session } from '../internal';

const baseFapiClientOptions = {
  frontendApi: 'clerk.example.com',
  getSessionId() {
    return 'sess_1qq9oy5GiNHxdR2XWU6gG6mIcBX';
  },
  instanceType: 'development' as InstanceType,
};

describe('Session', () => {
  beforeEach(() => {
    // Mock Date.now() to make the test tokens appear valid
    // mockJwt has iat: 1666648250, exp: 1666648310
    // Set current time to iat so token appears freshly issued (60 seconds before exp)
    vi.useFakeTimers();
    vi.setSystemTime(new Date(1666648250 * 1000));
  });

  afterEach(() => {
    SessionTokenCache.clear();
    restoreDocument();
    vi.useRealTimers();
  });

  describe('getToken()', () => {
    let dispatchSpy;
    let cacheSetSpy;

    beforeEach(() => {
      dispatchSpy = vi.spyOn(eventBus, 'emit');
      cacheSetSpy = vi.spyOn(SessionTokenCache, 'set');
      BaseResource.clerk = clerkMock();
    });

    afterEach(() => {
      dispatchSpy?.mockRestore();
      cacheSetSpy?.mockRestore();
      BaseResource.clerk = null as any;
    });

    describe('focus-biased proactive refresh', () => {
      const createSession = (lastActiveToken?: SessionJSON['last_active_token']) =>
        new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          last_active_token: lastActiveToken,
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

      it('registers proactive refresh after a focused network mint', async () => {
        setDocumentHasFocus(true);

        const session = createSession();
        await session.getToken();

        const tokenId = TokenId.build('session_1', undefined, null);
        expect(cacheSetSpy).toHaveBeenLastCalledWith({
          onRefresh: expect.any(Function),
          tokenId,
          tokenResolver: expect.any(Promise),
        });
      });

      it('does not register proactive refresh after an unfocused network mint', async () => {
        setDocumentHasFocus(false);

        const session = createSession();
        await session.getToken();

        const tokenId = TokenId.build('session_1', undefined, null);
        expect(cacheSetSpy).toHaveBeenLastCalledWith({ tokenId, tokenResolver: expect.any(Promise) });
      });

      it('does not register proactive refresh for an unfocused hydrated token', async () => {
        setDocumentHasFocus(false);

        createSession({ object: 'token', jwt: mockJwt });
        await Promise.resolve();

        const tokenId = TokenId.build('session_1', undefined, null);
        expect(cacheSetSpy).toHaveBeenLastCalledWith({ tokenId, tokenResolver: expect.any(Promise) });
      });

      it('registers proactive refresh when document.hasFocus is not callable', async () => {
        setDocumentHasFocusValue(undefined);

        const session = createSession();
        await session.getToken();

        const tokenId = TokenId.build('session_1', undefined, null);
        expect(cacheSetSpy).toHaveBeenLastCalledWith({
          onRefresh: expect.any(Function),
          tokenId,
          tokenResolver: expect.any(Promise),
        });
      });

      it('registers proactive refresh when document.hasFocus throws', async () => {
        setDocumentHasFocusValue(() => {
          throw new Error('broken document');
        });

        const session = createSession();
        await session.getToken();

        const tokenId = TokenId.build('session_1', undefined, null);
        expect(cacheSetSpy).toHaveBeenLastCalledWith({
          onRefresh: expect.any(Function),
          tokenId,
          tokenResolver: expect.any(Promise),
        });
      });

      it('registers proactive refresh when document is missing', async () => {
        setDocument(undefined);

        const session = createSession();
        await session.getToken();

        const tokenId = TokenId.build('session_1', undefined, null);
        expect(cacheSetSpy).toHaveBeenLastCalledWith({
          onRefresh: expect.any(Function),
          tokenId,
          tokenResolver: expect.any(Promise),
        });
      });
    });

    it('dispatches token:update event on getToken without active organization', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      await session.getToken();

      expect(dispatchSpy).toHaveBeenCalledTimes(2);
      expect(dispatchSpy.mock.calls[0]).toEqual([
        'token:update',
        {
          token: expect.objectContaining({
            jwt: expect.objectContaining({
              claims: expect.objectContaining({
                sid: expect.any(String),
                sub: expect.any(String),
              }),
            }),
          }),
        },
      ]);
    });

    it('hydrates token cache from lastActiveToken', async () => {
      BaseResource.clerk = clerkMock({
        organization: new Organization({ id: 'activeOrganization' } as OrganizationJSON),
      });

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: 'activeOrganization',
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      const token = await session.getToken();

      await session.getToken({ organizationId: 'activeOrganization' });

      expect(BaseResource.clerk.getFapiClient().request).not.toHaveBeenCalled();

      expect(token).toEqual(mockJwt);
      expect(dispatchSpy).toHaveBeenCalledTimes(2);
    });

    it('returns same token without API call when Session is reconstructed', async () => {
      BaseResource.clerk = clerkMock({
        organization: new Organization({ id: 'activeOrganization' } as OrganizationJSON),
      });

      SessionTokenCache.clear();

      const session1 = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: 'activeOrganization',
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      const session2 = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: 'activeOrganization',
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      const token1 = await session1.getToken();
      const token2 = await session2.getToken();

      expect(token1).toBe(token2);
      expect(token1).toEqual(mockJwt);
      expect(BaseResource.clerk.getFapiClient().request).not.toHaveBeenCalled();
    });

    it('returns lastActiveToken without API call (degraded mode recovery)', async () => {
      BaseResource.clerk = clerkMock();

      SessionTokenCache.clear();

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      const token = await session.getToken();

      expect(token).toEqual(mockJwt);
      expect(BaseResource.clerk.getFapiClient().request).not.toHaveBeenCalled();
    });

    it('dispatches token:update event on getToken with active organization', async () => {
      BaseResource.clerk = clerkMock({
        organization: new Organization({ id: 'activeOrganization' } as OrganizationJSON),
      });

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: 'activeOrganization',
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      await session.getToken();

      expect(dispatchSpy).toHaveBeenCalledTimes(2);
      expect(dispatchSpy.mock.calls[0]).toEqual([
        'token:update',
        {
          token: expect.objectContaining({
            jwt: expect.objectContaining({
              claims: expect.objectContaining({
                sid: expect.any(String),
                sub: expect.any(String),
              }),
            }),
          }),
        },
      ]);
      expect(dispatchSpy.mock.calls[1]).toEqual(['session:tokenResolved', null]);
    });

    it('does not dispatch token:update if template is provided', async () => {
      BaseResource.clerk = clerkMock({
        organization: new Organization({ id: 'activeOrganization' } as OrganizationJSON),
      });

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: 'activeOrganization',
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      await session.getToken({ template: 'foobar' });

      expect(dispatchSpy).toHaveBeenCalledTimes(0);
    });

    it('dispatches token:update when provided organization ID matches current active organization', async () => {
      BaseResource.clerk = clerkMock({
        organization: new Organization({ id: 'activeOrganization' } as OrganizationJSON),
      });

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: 'activeOrganization',
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      await session.getToken({ organizationId: 'activeOrganization' });

      expect(dispatchSpy).toHaveBeenCalledTimes(2);
    });

    it('does not dispatch token:update when provided organization ID does not match current active organization', async () => {
      BaseResource.clerk = clerkMock();

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: 'activeOrganization',
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      await session.getToken({ organizationId: 'anotherOrganization' });

      expect(dispatchSpy).toHaveBeenCalledTimes(0);
    });

    describe('with offline browser and network failure', () => {
      beforeEach(() => {
        Object.defineProperty(window.navigator, 'onLine', {
          writable: true,
          value: false,
        });
      });

      afterEach(() => {
        Object.defineProperty(window.navigator, 'onLine', {
          writable: true,
          value: true,
        });
      });

      it('throws ClerkOfflineError after retries when offline', async () => {
        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: 'activeOrganization',
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        mockNetworkFailedFetch();
        BaseResource.clerk = { getFapiClient: () => createFapiClient(baseFapiClientOptions) } as any;

        const errorPromise = session.getToken({ skipCache: true }).catch(e => e);

        await vi.advanceTimersByTimeAsync(60_000);

        const error = await errorPromise;
        expect(ClerkOfflineError.is(error)).toBe(true);
      });

      it('still attempts the network request on each retry when offline', async () => {
        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: 'activeOrganization',
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        mockNetworkFailedFetch();
        BaseResource.clerk = { getFapiClient: () => createFapiClient(baseFapiClientOptions) } as any;

        const getTokenSpy = vi.spyOn(session as any, '_getToken');

        const errorPromise = session.getToken({ skipCache: true }).catch(e => e);

        await vi.advanceTimersByTimeAsync(60_000);

        await errorPromise;

        expect(getTokenSpy).toHaveBeenCalledTimes(4);
        expect(global.fetch).toHaveBeenCalledTimes(4);
      });

      it('returns the token when navigator.onLine is false but the network works', async () => {
        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        mockFetch(true, 200, { object: 'token', jwt: mockJwt });
        BaseResource.clerk = { getFapiClient: () => createFapiClient(baseFapiClientOptions) } as any;

        expect(await session.getToken({ skipCache: true })).toEqual(mockJwt);
      });

      it('throws the API error instead of ClerkOfflineError when FAPI responds', async () => {
        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        mockFetch(false, 503, { errors: [{ code: 'service_unavailable', message: 'Service unavailable' }] });
        BaseResource.clerk = { getFapiClient: () => createFapiClient(baseFapiClientOptions) } as any;

        const errorPromise = session.getToken({ skipCache: true }).catch(e => e);
        await vi.advanceTimersByTimeAsync(60_000);

        const error = await errorPromise;
        expect(ClerkOfflineError.is(error)).toBe(false);
        expect(error).toBeInstanceOf(ClerkAPIResponseError);
      });

      it('throws the API error instead of ClerkOfflineError when FAPI responds with a non-JSON body', async () => {
        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        // @ts-ignore
        global.fetch = vi.fn(() =>
          Promise.resolve({
            status: 502,
            statusText: 'Bad Gateway',
            ok: false,
            json: () => Promise.reject(new SyntaxError('Unexpected token < in JSON')),
          }),
        );
        BaseResource.clerk = { getFapiClient: () => createFapiClient(baseFapiClientOptions) } as any;

        const errorPromise = session.getToken({ skipCache: true }).catch(e => e);
        await vi.advanceTimersByTimeAsync(60_000);

        const error = await errorPromise;
        expect(ClerkOfflineError.is(error)).toBe(false);
        expect(error).toBeInstanceOf(ClerkAPIResponseError);
        expect(error.status).toBe(502);
      });

      it('does not emit token:update with an empty token when offline', async () => {
        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        mockNetworkFailedFetch();
        BaseResource.clerk = { getFapiClient: () => createFapiClient(baseFapiClientOptions) } as any;

        const errorPromise = session.getToken({ skipCache: true }).catch(e => e);
        await vi.advanceTimersByTimeAsync(60_000);
        await errorPromise;

        const emptyTokenUpdates = dispatchSpy.mock.calls.filter(
          (call: unknown[]) =>
            call[0] === 'token:update' && !(call[1] as { token: { getRawString(): string } })?.token?.getRawString(),
        );
        expect(emptyTokenUpdates).toHaveLength(0);
      });

      it('throws error instead of returning null when browser recovers mid-request', async () => {
        // Simulate the race condition:
        // 1. _baseFetch catches a network error while offline → returns null
        // 2. Browser comes back online before _getToken checks isValidBrowserOnline()
        // 3. _getToken sees result=null but browser is online → skips the throw → returns null
        // The caller gets null which looks like "signed out" even though user is authenticated.
        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        // Browser was offline (set by parent describe's beforeEach) but has now recovered.
        Object.defineProperty(window.navigator, 'onLine', { writable: true, value: true });

        // Mock _fetch to return null, simulating what _baseFetch does when the offline
        // branch fires. The browser was offline when the catch
        // ran, but has since recovered by the time _getToken checks.
        const fetchSpy = vi.spyOn(BaseResource, '_fetch' as any).mockResolvedValue(null);

        try {
          const promise = session.getToken();
          // Suppress unhandled rejection from intermediate retry promises during timer advancement.
          // The assertion below still checks the original rejected promise.
          promise.catch(() => {});
          // Advance timers to allow all retries to complete
          await vi.advanceTimersByTimeAsync(200_000);
          // Should throw — not silently return null
          await expect(promise).rejects.toThrow();
        } finally {
          fetchSpy.mockRestore();
        }
      });
    });

    it('does not emit token:update with an empty token even when online', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      BaseResource.clerk = { getFapiClient: () => createFapiClient(baseFapiClientOptions) } as any;

      const fetchSpy = vi.spyOn(BaseResource, '_fetch' as any).mockResolvedValue(null);

      try {
        const promise = session.getToken();
        promise.catch(() => {});
        await vi.advanceTimersByTimeAsync(200_000);
        await expect(promise).rejects.toThrow();

        const emptyTokenUpdates = dispatchSpy.mock.calls.filter(
          (call: unknown[]) =>
            call[0] === 'token:update' && !(call[1] as { token: { getRawString(): string } })?.token?.getRawString(),
        );
        expect(emptyTokenUpdates).toHaveLength(0);
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it(`uses the current session's lastActiveOrganizationId by default, not clerk.organization.id`, async () => {
      BaseResource.clerk = clerkMock({
        organization: new Organization({ id: 'oldActiveOrganization' } as OrganizationJSON),
      });

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: 'newActiveOrganization',
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      await session.getToken();

      expect((BaseResource.fapiClient.request as Mock<any>).mock.calls[0][0]).toMatchObject({
        body: { organizationId: 'newActiveOrganization' },
      });
    });

    it('deduplicates concurrent getToken calls to prevent multiple API requests', async () => {
      BaseResource.clerk = clerkMock();

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;
      requestSpy.mockClear();

      const [token1, token2, token3] = await Promise.all([session.getToken(), session.getToken(), session.getToken()]);

      expect(requestSpy).toHaveBeenCalledTimes(1);
      expect(token1).toEqual(mockJwt);
      expect(token2).toEqual(mockJwt);
      expect(token3).toEqual(mockJwt);
    });

    it('keeps waiting on a slow token request in a browser', async () => {
      BaseResource.clerk = clerkMock();

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;
      requestSpy.mockClear();
      const respond = requestSpy.getMockImplementation()!;
      requestSpy.mockImplementationOnce(
        (...args: unknown[]) => new Promise(resolve => setTimeout(() => resolve(respond(...args)), 15_000)),
      );

      let token: string | null | undefined;
      void session.getToken().then(t => (token = t));
      await vi.advanceTimersByTimeAsync(15_000);

      expect(token).toEqual(mockJwt);
      expect(requestSpy).toHaveBeenCalledTimes(1);
    });

    describe('without a document, as in React Native', () => {
      beforeEach(() => {
        setDocument(undefined);
      });

      it('aborts a stalled token request and mints the token on retry', async () => {
        BaseResource.clerk = clerkMock();

        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;
        requestSpy.mockClear();
        requestSpy.mockImplementationOnce(() => new Promise(() => {}));

        let token: string | null | undefined;
        void session.getToken().then(t => (token = t));
        await vi.advanceTimersByTimeAsync(15_000);

        expect(token).toEqual(mockJwt);
        expect(requestSpy).toHaveBeenCalledTimes(2);
        expect(requestSpy.mock.calls[0][0].signal.aborted).toBe(true);
      });

      it('reports token requests that keep stalling as a network error', async () => {
        BaseResource.clerk = clerkMock();

        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;
        requestSpy.mockImplementation(() => new Promise(() => {}));

        let error: unknown;
        void session.getToken().catch(e => (error = e));
        await vi.advanceTimersByTimeAsync(300_000);

        expect(error).toMatchObject({ code: 'network_error' });
      });
    });

    it('deduplicates concurrent getToken calls with same template', async () => {
      BaseResource.clerk = clerkMock();

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;
      requestSpy.mockClear();

      const [token1, token2] = await Promise.all([
        session.getToken({ template: 'custom-template' }),
        session.getToken({ template: 'custom-template' }),
      ]);

      expect(requestSpy).toHaveBeenCalledTimes(1);
      expect(token1).toEqual(mockJwt);
      expect(token2).toEqual(mockJwt);
    });

    it('does not deduplicate getToken calls with different templates', async () => {
      BaseResource.clerk = clerkMock();

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;
      requestSpy.mockClear();

      await Promise.all([session.getToken({ template: 'template1' }), session.getToken({ template: 'template2' })]);

      expect(requestSpy).toHaveBeenCalledTimes(2);
    });

    it('does not deduplicate getToken calls with different organization IDs', async () => {
      BaseResource.clerk = clerkMock();

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;
      requestSpy.mockClear();

      await Promise.all([session.getToken({ organizationId: 'org_1' }), session.getToken({ organizationId: 'org_2' })]);

      expect(requestSpy).toHaveBeenCalledTimes(2);
    });

    describe('timer-based proactive refresh', () => {
      beforeEach(() => {
        setDocumentHasFocus(true);
      });

      it('triggers background refresh via timer before leeway period', async () => {
        BaseResource.clerk = clerkMock();
        const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;

        // Create session with last_active_token to trigger cache hydration and timer scheduling
        new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          last_active_token: { object: 'token', jwt: mockJwt },
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        await Promise.resolve();
        requestSpy.mockClear();

        // Timer fires at 60s - 15s (leeway) - 2s (lead time) = 43s
        // Advance to just before timer fires
        vi.advanceTimersByTime(42 * 1000);
        expect(requestSpy).not.toHaveBeenCalled();

        // Set up the mock for the refresh
        requestSpy.mockResolvedValueOnce({ payload: { object: 'token', jwt: mockJwt }, status: 200 });

        // Advance past timer fire time
        await vi.advanceTimersByTimeAsync(2 * 1000);

        // Background refresh should have been triggered by the timer
        expect(requestSpy).toHaveBeenCalledTimes(1);
      });

      it('continues returning cached token while timer-triggered refresh is pending', async () => {
        BaseResource.clerk = clerkMock();
        const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;

        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          last_active_token: { object: 'token', jwt: mockJwt },
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        await Promise.resolve();
        requestSpy.mockClear();

        // Hold the network request pending
        let resolveNetworkRequest!: (value: any) => void;
        requestSpy.mockReturnValueOnce(
          new Promise(resolve => {
            resolveNetworkRequest = resolve;
          }),
        );

        // Advance to trigger the timer (43s)
        await vi.advanceTimersByTimeAsync(44 * 1000);

        // Concurrent calls should all return cached token
        const [token1, token2, token3] = await Promise.all([
          session.getToken(),
          session.getToken(),
          session.getToken(),
        ]);

        expect(token1).toEqual(mockJwt);
        expect(token2).toEqual(mockJwt);
        expect(token3).toEqual(mockJwt);

        // Cleanup: resolve the pending request
        resolveNetworkRequest({ payload: { object: 'token', jwt: mockJwt }, status: 200 });
        await vi.advanceTimersByTimeAsync(0);
      });

      it('continues returning tokens after timer-triggered refresh failure', async () => {
        BaseResource.clerk = clerkMock();
        const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;

        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          last_active_token: { object: 'token', jwt: mockJwt },
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        await Promise.resolve();
        requestSpy.mockClear();

        // Timer-triggered refresh fails
        requestSpy.mockRejectedValueOnce(new Error('Network error'));

        // Advance to trigger timer (43s) and wait for it to complete
        await vi.advanceTimersByTimeAsync(44 * 1000);

        // getToken should still return the cached token
        const token = await session.getToken();
        expect(token).toEqual(mockJwt);
      });

      it('uses refreshed token after timer-triggered refresh succeeds', async () => {
        BaseResource.clerk = clerkMock();
        const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;

        const newMockJwt =
          'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjE2NjY2NDg0MDAsImlhdCI6MTY2NjY0ODM0MCwiaXNzIjoiaHR0cHM6Ly9jbGVyay5leGFtcGxlLmNvbSIsImp0aSI6Im5ld3Rva2VuIiwibmJmIjoxNjY2NjQ4MzQwLCJzaWQiOiJzZXNzXzFxcTlveTVHaU5IeGRSMlhXVTZnRzZtSWNCWCIsInN1YiI6InVzZXJfMXFxOW95NUdpTkh4ZFIyWFdVNmdHNm1JY0JYIn0.mock';

        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          last_active_token: { object: 'token', jwt: mockJwt },
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        await Promise.resolve();
        requestSpy.mockClear();

        // Timer-triggered refresh returns new token
        requestSpy.mockResolvedValueOnce({ payload: { object: 'token', jwt: newMockJwt }, status: 200 });

        // Advance to trigger timer and wait for refresh to complete
        await vi.advanceTimersByTimeAsync(44 * 1000);

        // Subsequent call returns refreshed token (no new API call needed)
        requestSpy.mockClear();
        const freshToken = await session.getToken();
        expect(freshToken).toEqual(newMockJwt);
        expect(requestSpy).not.toHaveBeenCalled();
        expect(cacheSetSpy).toHaveBeenLastCalledWith({
          onRefresh: expect.any(Function),
          tokenId: TokenId.build('session_1', undefined, null),
          tokenResolver: expect.any(Promise),
        });
      });

      it('does not emit token:update with an empty token when background refresh fires while offline', async () => {
        BaseResource.clerk = clerkMock();
        const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;

        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          last_active_token: { object: 'token', jwt: mockJwt },
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        await Promise.resolve();
        requestSpy.mockClear();
        dispatchSpy.mockClear();

        // Go offline before the refresh timer fires
        Object.defineProperty(window.navigator, 'onLine', { writable: true, value: false });
        mockNetworkFailedFetch();
        BaseResource.clerk = { getFapiClient: () => createFapiClient(baseFapiClientOptions) } as any;

        // Advance to trigger the refresh timer (~43s) and let the refresh complete
        await vi.advanceTimersByTimeAsync(44 * 1000);

        const emptyTokenUpdates = dispatchSpy.mock.calls.filter(
          (call: unknown[]) =>
            call[0] === 'token:update' && !(call[1] as { token: { getRawString(): string } })?.token?.getRawString(),
        );
        expect(emptyTokenUpdates).toHaveLength(0);

        // Come back online and restore mock
        Object.defineProperty(window.navigator, 'onLine', { writable: true, value: true });
        BaseResource.clerk = clerkMock();

        const token = await session.getToken();
        expect(token).toEqual(mockJwt);
      });

      it('skips background refresh when token is expired on headless runtime', async () => {
        BaseResource.clerk = clerkMock({
          // Simulate Expo/React Native headless runtime
          __internal_getOption: vi.fn().mockImplementation((key: string) => {
            if (key === 'experimental') {
              return { runtimeEnvironment: 'headless' };
            }
            return undefined;
          }),
        });
        const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;

        const _session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          last_active_token: { object: 'token', jwt: mockJwt },
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        // Let the initial cache populate from lastActiveToken
        await Promise.resolve();
        requestSpy.mockClear();

        // Simulate iOS background throttling: jump the system clock well past
        // token expiration WITHOUT firing timers. This is what happens when iOS
        // starves the JS thread — the scheduled timer doesn't fire on time.
        // mockJwt has iat=1666648250, exp=1666648310 (60s token)
        vi.setSystemTime(new Date(1666648400 * 1000)); // 150s after iat, 90s past exp

        // Now fire the pending refresh timer. It was scheduled for ~43s but
        // fires late (simulating iOS throttling). Date.now() is past exp,
        // so the early return should prevent the API call.
        await vi.advanceTimersByTimeAsync(44 * 1000);

        // No API call should have been made — the early return bailed out
        expect(requestSpy).not.toHaveBeenCalled();
      });

      it('does not make API call when token has plenty of time remaining', async () => {
        BaseResource.clerk = clerkMock();
        const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;

        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          last_active_token: { object: 'token', jwt: mockJwt },
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        await Promise.resolve();

        // With 40s remaining and default 15s threshold, token is fresh
        vi.advanceTimersByTime(20 * 1000); // 40s remaining

        requestSpy.mockClear();
        const token = await session.getToken();

        expect(token).toEqual(mockJwt);
        expect(requestSpy).not.toHaveBeenCalled();
      });

      it('cancels default and template proactive refresh timers when client.fromJSON removes a session while keeping remaining sessions active', async () => {
        Client.clearInstance();
        try {
          const client = Client.getOrCreateInstance();
          BaseResource.clerk = clerkMock({ client: client as any });
          const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;

          const makeSessionJSON = (id: string, status: SessionJSON['status'] = 'active'): SessionJSON =>
            ({
              status,
              id,
              object: 'session',
              user: createUser({ id: `user_${id}` }),
              last_active_organization_id: null,
              last_active_token: { object: 'token', jwt: mockJwt },
              actor: null,
              created_at: Date.now(),
              updated_at: Date.now(),
            }) as SessionJSON;

          client.fromJSON({
            object: 'client',
            id: 'client_1',
            sessions: [makeSessionJSON('sess_1'), makeSessionJSON('sess_10')],
            sign_in: null,
            sign_up: null,
            last_active_session_id: 'sess_1',
            created_at: Date.now(),
            updated_at: Date.now(),
          } as any);

          await Promise.resolve();
          await Promise.resolve();

          requestSpy.mockResolvedValueOnce({ payload: { object: 'token', jwt: mockJwt }, status: 200 });
          await client.sessions[0].getToken({ template: 't3-relay' });
          await Promise.resolve();
          await Promise.resolve();

          requestSpy.mockClear();

          client.fromJSON({
            object: 'client',
            id: 'client_1',
            sessions: [makeSessionJSON('sess_10')],
            sign_in: null,
            sign_up: null,
            last_active_session_id: 'sess_10',
            created_at: Date.now(),
            updated_at: Date.now(),
          } as any);

          await expect(client.sessions[0].getToken()).resolves.toBe(mockJwt);
          expect(requestSpy).not.toHaveBeenCalled();

          requestSpy.mockResolvedValue({ payload: { object: 'token', jwt: mockJwt }, status: 200 });
          await vi.advanceTimersByTimeAsync(45 * 1000);

          const requestedPaths = requestSpy.mock.calls.map((call: any[]) => call[0]?.path);
          expect(requestedPaths).not.toContain('/client/sessions/sess_1/tokens');
          expect(requestedPaths).not.toContain('/client/sessions/sess_1/tokens/t3-relay');
          expect(requestedPaths).toContain('/client/sessions/sess_10/tokens');
        } finally {
          Client.clearInstance();
        }
      });

      it('cancels proactive refresh timers when client.fromJSON marks a session as removed', async () => {
        Client.clearInstance();
        try {
          const client = Client.getOrCreateInstance();
          BaseResource.clerk = clerkMock({ client: client as any });
          const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;

          const makeSessionJSON = (status: SessionJSON['status']): SessionJSON =>
            ({
              status,
              id: 'sess_1',
              object: 'session',
              user: createUser({}),
              last_active_organization_id: null,
              last_active_token: { object: 'token', jwt: mockJwt },
              actor: null,
              created_at: Date.now(),
              updated_at: Date.now(),
            }) as SessionJSON;

          client.fromJSON({
            object: 'client',
            id: 'client_1',
            sessions: [makeSessionJSON('active')],
            sign_in: null,
            sign_up: null,
            last_active_session_id: 'sess_1',
            created_at: Date.now(),
            updated_at: Date.now(),
          } as any);

          await Promise.resolve();
          await Promise.resolve();
          requestSpy.mockClear();

          client.fromJSON({
            object: 'client',
            id: 'client_1',
            sessions: [makeSessionJSON('removed')],
            sign_in: null,
            sign_up: null,
            last_active_session_id: null,
            created_at: Date.now(),
            updated_at: Date.now(),
          } as any);

          await vi.advanceTimersByTimeAsync(45 * 1000);
          expect(requestSpy).not.toHaveBeenCalled();
        } finally {
          Client.clearInstance();
        }
      });

      it('does not repopulate cache or schedule another refresh when an in-flight background refresh resolves after session removal', async () => {
        Client.clearInstance();
        try {
          const client = Client.getOrCreateInstance();
          BaseResource.clerk = clerkMock({ client: client as any });
          const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;

          const refreshedJwt =
            'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjE2NjY2NDg0MDAsImlhdCI6MTY2NjY0ODM0MCwiaXNzIjoiaHR0cHM6Ly9jbGVyay5leGFtcGxlLmNvbSIsImp0aSI6Im5ld3Rva2VuIiwibmJmIjoxNjY2NjQ4MzQwLCJzaWQiOiJzZXNzXzEiLCJzdWIiOiJ1c2VyXzEifQ.mock';

          client.fromJSON({
            object: 'client',
            id: 'client_1',
            sessions: [
              {
                status: 'active',
                id: 'sess_1',
                object: 'session',
                user: createUser({}),
                last_active_organization_id: null,
                last_active_token: { object: 'token', jwt: mockJwt },
                actor: null,
                created_at: Date.now(),
                updated_at: Date.now(),
              } as SessionJSON,
            ],
            sign_in: null,
            sign_up: null,
            last_active_session_id: 'sess_1',
            created_at: Date.now(),
            updated_at: Date.now(),
          } as any);

          await Promise.resolve();
          await Promise.resolve();
          requestSpy.mockClear();
          dispatchSpy.mockClear();

          let resolveRefresh!: (value: any) => void;
          requestSpy.mockReturnValueOnce(
            new Promise(resolve => {
              resolveRefresh = resolve;
            }),
          );

          await vi.advanceTimersByTimeAsync(44 * 1000);
          expect(requestSpy).toHaveBeenCalledTimes(1);

          client.fromJSON({
            object: 'client',
            id: 'client_1',
            sessions: [],
            sign_in: null,
            sign_up: null,
            last_active_session_id: null,
            created_at: Date.now(),
            updated_at: Date.now(),
          } as any);

          dispatchSpy.mockClear();
          resolveRefresh({ payload: { object: 'token', jwt: refreshedJwt }, status: 200 });
          await Promise.resolve();
          await Promise.resolve();

          expect(dispatchSpy).not.toHaveBeenCalled();

          requestSpy.mockClear();
          await vi.advanceTimersByTimeAsync(45 * 1000);
          expect(requestSpy).not.toHaveBeenCalled();
        } finally {
          Client.clearInstance();
        }
      });

      it('does not emit token:update or schedule refresh when an in-flight getToken fetch resolves after session removal', async () => {
        Client.clearInstance();
        try {
          const client = Client.getOrCreateInstance();
          BaseResource.clerk = clerkMock({ client: client as any });
          const requestSpy = BaseResource.clerk.getFapiClient().request as Mock<any>;

          client.fromJSON({
            object: 'client',
            id: 'client_1',
            sessions: [
              {
                status: 'active',
                id: 'sess_1',
                object: 'session',
                user: createUser({}),
                last_active_organization_id: null,
                last_active_token: null,
                actor: null,
                created_at: Date.now(),
                updated_at: Date.now(),
              } as SessionJSON,
            ],
            sign_in: null,
            sign_up: null,
            last_active_session_id: 'sess_1',
            created_at: Date.now(),
            updated_at: Date.now(),
          } as any);

          const session = client.sessions[0];
          requestSpy.mockClear();
          dispatchSpy.mockClear();

          let resolveFetch!: (value: any) => void;
          requestSpy.mockReturnValueOnce(
            new Promise(resolve => {
              resolveFetch = resolve;
            }),
          );

          const tokenPromise = session.getToken();

          client.fromJSON({
            object: 'client',
            id: 'client_1',
            sessions: [],
            sign_in: null,
            sign_up: null,
            last_active_session_id: null,
            created_at: Date.now(),
            updated_at: Date.now(),
          } as any);

          dispatchSpy.mockClear();
          resolveFetch({ payload: { object: 'token', jwt: mockJwt }, status: 200 });
          await tokenPromise;
          await Promise.resolve();

          expect(dispatchSpy).not.toHaveBeenCalled();

          requestSpy.mockClear();
          await vi.advanceTimersByTimeAsync(45 * 1000);
          expect(requestSpy).not.toHaveBeenCalled();
        } finally {
          Client.clearInstance();
        }
      });
    });
  });

  describe('verifyWithPasskey()', () => {
    const mockPublicKeyCredential = {
      id: 'credential_123',
      rawId: new ArrayBuffer(32),
      response: {
        authenticatorData: new ArrayBuffer(37),
        clientDataJSON: new ArrayBuffer(121),
        signature: new ArrayBuffer(64),
        userHandle: null,
      },
      type: 'public-key',
    };

    const sessionJSON = {
      status: 'active',
      id: 'session_1',
      object: 'session',
      user: createUser({}),
      last_active_organization_id: null,
      actor: null,
      created_at: new Date().getTime(),
      updated_at: new Date().getTime(),
    } as SessionJSON;

    let originalFetch: typeof BaseResource._fetch;

    beforeEach(() => {
      originalFetch = BaseResource._fetch;
      BaseResource.clerk = clerkMock({
        __internal_isWebAuthnSupported: vi.fn().mockReturnValue(true),
        __internal_getPublicCredentials: vi.fn().mockResolvedValue({
          publicKeyCredential: mockPublicKeyCredential,
          error: null,
        }),
      } as any);
    });

    afterEach(() => {
      BaseResource._fetch = originalFetch;
      BaseResource.clerk = null as any;
    });

    it('runs the first-factor verification flow by default', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({
          response: {
            id: 'sv_123',
            first_factor_verification: { nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }) },
          },
        })
        .mockResolvedValueOnce({
          response: { id: 'sv_123', status: 'complete' },
        });
      BaseResource._fetch = mockFetch;

      const session = new Session(sessionJSON);
      await session.verifyWithPasskey();

      expect(mockFetch).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          method: 'POST',
          path: '/client/sessions/session_1/verify/prepare_first_factor',
          body: expect.objectContaining({ strategy: 'passkey' }),
        }),
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          method: 'POST',
          path: '/client/sessions/session_1/verify/attempt_first_factor',
          body: expect.objectContaining({
            strategy: 'passkey',
            publicKeyCredential: expect.any(String),
          }),
        }),
      );
    });

    it('runs the second-factor verification flow when level is second_factor', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValueOnce({
          response: {
            id: 'sv_123',
            second_factor_verification: { nonce: JSON.stringify({ challenge: 'Y2hhbGxlbmdl' }) },
          },
        })
        .mockResolvedValueOnce({
          response: { id: 'sv_123', status: 'complete' },
        });
      BaseResource._fetch = mockFetch;

      const session = new Session(sessionJSON);
      await session.verifyWithPasskey({ level: 'second_factor' });

      expect(mockFetch).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          method: 'POST',
          path: '/client/sessions/session_1/verify/prepare_second_factor',
          body: expect.objectContaining({ strategy: 'passkey' }),
        }),
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          method: 'POST',
          path: '/client/sessions/session_1/verify/attempt_second_factor',
          body: expect.objectContaining({
            strategy: 'passkey',
            publicKeyCredential: expect.any(String),
          }),
        }),
      );
    });

    it('rejects invalid verification levels without calling the API', async () => {
      const mockFetch = vi.fn();
      BaseResource._fetch = mockFetch;

      const session = new Session(sessionJSON);
      await expect(session.verifyWithPasskey({ level: 'third_factor' as any })).rejects.toThrow(
        'not a valid verification level',
      );

      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('touch()', () => {
    let dispatchSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      dispatchSpy = vi.spyOn(eventBus, 'emit');
      BaseResource.clerk = clerkMock();
    });

    afterEach(() => {
      dispatchSpy?.mockRestore();
      BaseResource.clerk = null as any;
    });

    it('dispatches token:update event on touch', async () => {
      const mockToken = { object: 'token', jwt: mockJwt };
      const sessionJSON = {
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        last_active_token: mockToken,
      } as SessionJSON;
      const session = new Session(sessionJSON);

      (BaseResource.clerk.getFapiClient().request as Mock).mockResolvedValue({
        payload: { response: sessionJSON },
        status: 200,
      });

      await session.touch();

      expect(dispatchSpy).toHaveBeenCalledTimes(1);
      expect(dispatchSpy).toHaveBeenCalledWith('token:update', {
        token: session.lastActiveToken,
      });
    });

    it('passes touch intent in the request body', async () => {
      const sessionData = {
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: 'org_123',
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON;
      const session = new Session(sessionData);

      const requestSpy = BaseResource.clerk.getFapiClient().request as Mock;
      requestSpy.mockResolvedValue({
        payload: { response: sessionData },
        status: 200,
      });

      await session.touch({ intent: 'focus' });

      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { active_organization_id: 'org_123', intent: 'focus' },
          method: 'POST',
          path: '/client/sessions/session_1/touch',
        }),
        expect.anything(),
      );
    });

    describe('with a client write in flight', () => {
      const sessionJSON = (orgId: string) =>
        ({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: orgId,
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
          last_active_token: { object: 'token', jwt: mockJwt },
        }) as SessionJSON;

      const clientJSON = (id: string, sessions: SessionJSON[]) => ({
        object: 'client',
        id,
        sessions,
        sign_up: null,
        sign_in: null,
        last_active_session_id: sessions[0]?.id ?? null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      });

      let updateClient: Mock;
      let requestSpy: Mock;

      beforeEach(() => {
        updateClient = vi.fn();
        BaseResource.clerk = clerkMock({ updateClient } as any);
        requestSpy = BaseResource.clerk.getFapiClient().request as Mock;
        Client.clearInstance();
      });

      afterEach(() => {
        Client.clearInstance();
      });

      const respondAfterNewerWrite = (payload: Record<string, unknown>, status = 200) => {
        requestSpy.mockImplementation(() => {
          Client.getOrCreateInstance().fromJSON(clientJSON('client_newer', []) as any);
          return Promise.resolve({ payload, status });
        });
      };

      it('sends _include_client=true on a focus touch when the client is stale', async () => {
        const session = new Session(sessionJSON('org_before'));
        requestSpy.mockResolvedValue({ payload: { response: sessionJSON('org_before') }, status: 200 });
        Client.markClientStale();

        await session.touch({ intent: 'focus' });

        expect(new URLSearchParams(requestSpy.mock.calls[0][0].search).get('_include_client')).toBe('true');
      });

      it('does not send _include_client on a focus touch when the client is fresh', async () => {
        const session = new Session(sessionJSON('org_before'));
        requestSpy.mockResolvedValue({ payload: { response: sessionJSON('org_before') }, status: 200 });

        await session.touch({ intent: 'focus' });

        expect(new URLSearchParams(requestSpy.mock.calls[0][0].search).get('_include_client')).toBeNull();
      });

      it('keeps the client stale until a focus touch brings a client', async () => {
        const session = new Session(sessionJSON('org_before'));
        requestSpy.mockResolvedValue({ payload: { response: sessionJSON('org_before') }, status: 200 });
        Client.markClientStale();

        await session.touch({ intent: 'focus' });
        expect(Client.isClientStale()).toBe(true);

        requestSpy.mockResolvedValue({
          payload: {
            response: sessionJSON('org_after'),
            client: clientJSON('client_touch', [sessionJSON('org_after')]),
          },
          status: 200,
        });
        await session.touch({ intent: 'focus' });
        expect(Client.isClientStale()).toBe(false);
      });

      it('keeps the client stale when another tab changes it during the focus touch', async () => {
        const session = new Session(sessionJSON('org_before'));
        Client.markClientStale();
        requestSpy.mockImplementation(() => {
          Client.markClientStale();
          return Promise.resolve({
            payload: {
              response: sessionJSON('org_after'),
              client: clientJSON('client_touch', [sessionJSON('org_after')]),
            },
            status: 200,
          });
        });

        await session.touch({ intent: 'focus' });

        expect(updateClient).not.toHaveBeenCalled();
        expect(Client.isClientStale()).toBe(true);
      });

      describe('client changed broadcast', () => {
        let emitSpy: ReturnType<typeof vi.spyOn>;
        const changedClient = () =>
          clientJSON('client_1', [{ ...sessionJSON('org_before'), user: createUser({ updated_at: 2 }) }]);

        beforeEach(() => {
          Client.getOrCreateInstance().fromJSON(
            clientJSON('client_1', [{ ...sessionJSON('org_before'), user: createUser({ updated_at: 1 }) }]) as any,
          );
          BaseResource.clerk = clerkMock({
            updateClient,
            get client() {
              return Client.getOrCreateInstance();
            },
          } as any);
          requestSpy = BaseResource.clerk.getFapiClient().request as Mock;
          emitSpy = vi.spyOn(eventBus, 'emit');
        });

        afterEach(() => {
          emitSpy.mockRestore();
        });

        it('does not emit ClientChanged when a focus touch brings a changed client', async () => {
          const session = new Session(sessionJSON('org_before'));
          requestSpy.mockResolvedValue({
            payload: { response: sessionJSON('org_before'), client: changedClient() },
            status: 200,
          });

          await session.touch({ intent: 'focus' });

          expect(updateClient).toHaveBeenCalledTimes(1);
          expect(emitSpy).not.toHaveBeenCalledWith(events.ClientChanged, null);
        });
      });

      it('applies a focus touch without a client', async () => {
        const session = new Session(sessionJSON('org_before'));
        requestSpy.mockResolvedValue({ payload: { response: sessionJSON('org_after') }, status: 200 });

        await session.touch({ intent: 'focus' });

        expect(session.lastActiveOrganizationId).toBe('org_after');
        expect(updateClient).not.toHaveBeenCalled();
        expect(dispatchSpy).toHaveBeenCalledWith('token:update', { token: session.lastActiveToken });
      });

      it('applies the client of a focus touch when nothing was written in flight', async () => {
        const session = new Session(sessionJSON('org_before'));
        requestSpy.mockResolvedValue({
          payload: {
            response: sessionJSON('org_after'),
            client: clientJSON('client_touch', [sessionJSON('org_after')]),
          },
          status: 200,
        });

        await session.touch({ intent: 'focus' });

        expect(updateClient).toHaveBeenCalledTimes(1);
        expect(updateClient).toHaveBeenCalledWith(Client.getOrCreateInstance());
        expect(Client.getOrCreateInstance().id).toBe('client_touch');
        expect(session.lastActiveOrganizationId).toBe('org_after');
        expect(dispatchSpy).toHaveBeenCalledWith('token:update', { token: session.lastActiveToken });
      });

      it('discards a focus touch response when the client was written in flight', async () => {
        const session = new Session(sessionJSON('org_before'));
        respondAfterNewerWrite({
          response: sessionJSON('org_older'),
          client: clientJSON('client_older', [sessionJSON('org_older')]),
        });

        await session.touch({ intent: 'focus' });

        const client = Client.getOrCreateInstance();
        expect(client.id).toBe('client_newer');
        expect(client.sessions).toEqual([]);
        expect(session.lastActiveOrganizationId).toBe('org_before');
        expect(updateClient).not.toHaveBeenCalled();
        expect(dispatchSpy).not.toHaveBeenCalledWith('token:update', expect.anything());
      });

      it('does not emit a token for a discarded focus touch without a client', async () => {
        const session = new Session(sessionJSON('org_before'));
        respondAfterNewerWrite({ response: sessionJSON('org_older') });

        await session.touch({ intent: 'focus' });

        expect(session.lastActiveOrganizationId).toBe('org_before');
        expect(dispatchSpy).not.toHaveBeenCalledWith('token:update', expect.anything());
      });

      it.each([{ intent: 'select_org' as const }, {}])('applies a touch with %o despite the write', async params => {
        const session = new Session(sessionJSON('org_before'));
        respondAfterNewerWrite({
          response: sessionJSON('org_after'),
          client: clientJSON('client_touch', [sessionJSON('org_after')]),
        });

        await session.touch(params);

        expect(Client.getOrCreateInstance().id).toBe('client_touch');
        expect(updateClient).toHaveBeenCalledTimes(1);
        expect(session.lastActiveOrganizationId).toBe('org_after');
        expect(dispatchSpy).toHaveBeenCalledWith('token:update', { token: session.lastActiveToken });
      });

      it('keeps the organization setActive set during a focus touch', async () => {
        const session = new Session(sessionJSON('org_a'));
        BaseResource.clerk = clerkMock({ updateClient, session } as any);
        (BaseResource.clerk.getFapiClient().request as Mock).mockImplementation(() => {
          session.lastActiveOrganizationId = 'org_b';
          return Promise.resolve({
            payload: { response: sessionJSON('org_a'), client: clientJSON('client_touch', [sessionJSON('org_a')]) },
            status: 200,
          });
        });

        await session.touch({ intent: 'focus' });

        expect(session.lastActiveOrganizationId).toBe('org_b');
        expect(updateClient).not.toHaveBeenCalled();
        expect(dispatchSpy).not.toHaveBeenCalledWith('token:update', expect.anything());
      });

      it('does not emit a token for a focus touch after a local sign-out', async () => {
        const session = new Session(sessionJSON('org_a'));
        BaseResource.clerk = clerkMock({ updateClient, session } as any);
        (BaseResource.clerk.getFapiClient().request as Mock).mockImplementation(() => {
          BaseResource.clerk.session = undefined;
          return Promise.resolve({ payload: { response: sessionJSON('org_a') }, status: 200 });
        });

        await session.touch({ intent: 'focus' });

        expect(dispatchSpy).not.toHaveBeenCalledWith('token:update', expect.anything());
      });

      it('never discards __internal_touch with select_org', async () => {
        const session = new Session(sessionJSON('org_before'));
        respondAfterNewerWrite({
          response: sessionJSON('org_after'),
          client: clientJSON('client_touch', [sessionJSON('org_after')]),
        });

        const client = await session.__internal_touch({ intent: 'select_org' });

        expect(client?.id).toBe('client_touch');
        expect(session.lastActiveOrganizationId).toBe('org_after');
      });

      it('throws a discarded focus touch error without applying its client', async () => {
        const session = new Session(sessionJSON('org_before'));
        respondAfterNewerWrite(
          {
            errors: [{ code: 'form_param_invalid', long_message: 'Invalid' }],
            meta: { client: clientJSON('client_error', []) },
          },
          422,
        );

        await expect(session.touch({ intent: 'focus' })).rejects.toThrow('Invalid');

        expect(Client.getOrCreateInstance().id).toBe('client_newer');
        expect(updateClient).not.toHaveBeenCalled();
      });

      it('handles an unauthenticated focus touch', async () => {
        const handleUnauthenticated = vi.fn();
        BaseResource.clerk = clerkMock({ updateClient, handleUnauthenticated } as any);
        (BaseResource.clerk.getFapiClient().request as Mock).mockResolvedValue({
          payload: { errors: [{ code: 'authentication_invalid', long_message: 'Unauthenticated' }] },
          status: 401,
        });
        const session = new Session(sessionJSON('org_before'));

        await expect(session.touch({ intent: 'focus' })).rejects.toThrow('Unauthenticated');

        expect(handleUnauthenticated).toHaveBeenCalled();
      });
    });
  });

  describe('reset password reverification', () => {
    const sessionJSON = {
      status: 'active',
      id: 'session_1',
      object: 'session',
      user: createUser({}),
      last_active_organization_id: null,
      actor: null,
      created_at: new Date().getTime(),
      updated_at: new Date().getTime(),
    } as SessionJSON;

    const verificationResponse = {
      object: 'session_verification',
      id: 'sessver_1',
      status: 'needs_first_factor',
      level: 'first_factor',
      session: sessionJSON,
      first_factor_verification: null,
      second_factor_verification: null,
      supported_first_factors: null,
      supported_second_factors: null,
    };

    let requestSpy: Mock;

    beforeEach(() => {
      BaseResource.clerk = clerkMock();
      requestSpy = BaseResource.clerk.getFapiClient().request as Mock;
      requestSpy.mockResolvedValue({ payload: { response: verificationResponse }, status: 200 });
    });

    afterEach(() => {
      BaseResource.clerk = null as any;
    });

    it.each([
      [{ strategy: 'reset_password_email_code', emailAddressId: 'idn_1' }],
      [{ strategy: 'reset_password_phone_code', phoneNumberId: 'idn_2' }],
    ] as const)('prepares a first factor with %o', async factor => {
      const session = new Session(sessionJSON);

      await session.prepareFirstFactorVerification(factor);

      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          body: factor,
          method: 'POST',
          path: '/client/sessions/session_1/verify/prepare_first_factor',
        }),
        expect.anything(),
      );
    });

    it('attempts a first factor with the code and the new password', async () => {
      const session = new Session(sessionJSON);
      const attempt = {
        strategy: 'reset_password_email_code',
        code: '123456',
        password: 'a-much-better-password-123',
        signOutOfOtherSessions: true,
      } as const;

      await session.attemptFirstFactorVerification(attempt);

      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          body: attempt,
          method: 'POST',
          path: '/client/sessions/session_1/verify/attempt_first_factor',
        }),
        expect.anything(),
      );
    });
  });

  describe('trusted device reverification', () => {
    const sessionJSON = {
      status: 'active',
      id: 'session_1',
      object: 'session',
      user: createUser({}),
      last_active_organization_id: null,
      actor: null,
      created_at: new Date().getTime(),
      updated_at: new Date().getTime(),
    } as SessionJSON;

    const verificationResponse = (factor: 'first_factor_verification' | 'second_factor_verification') => ({
      object: 'session_verification',
      id: 'sessver_1',
      status: factor === 'first_factor_verification' ? 'needs_first_factor' : 'needs_second_factor',
      level: 'multi_factor',
      session: sessionJSON,
      first_factor_verification: null,
      second_factor_verification: null,
      supported_first_factors: null,
      supported_second_factors: null,
      [factor]: {
        object: 'verification',
        status: 'unverified',
        strategy: 'trusted_device',
        attempts: 0,
        expire_at: 1666648310000,
        trusted_device_challenge: {
          object: 'trusted_device_challenge',
          challenge: 'challenge',
          challenge_id: 'tdch_1',
          trusted_device_id: 'td_1',
          client_data: 'client-data',
          expires_at: 1666648310,
          algorithm: 'ES256',
        },
      },
    });

    let requestSpy: Mock;

    beforeEach(() => {
      BaseResource.clerk = clerkMock();
      requestSpy = BaseResource.clerk.getFapiClient().request as Mock;
    });

    afterEach(() => {
      BaseResource.clerk = null as any;
    });

    it('prepares a first factor with the trusted device and parses its challenge', async () => {
      requestSpy.mockResolvedValue({
        payload: { response: verificationResponse('first_factor_verification') },
        status: 200,
      });
      const session = new Session(sessionJSON);

      const verification = await session.prepareFirstFactorVerification({
        strategy: 'trusted_device',
        trustedDeviceId: 'td_1',
      });

      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { strategy: 'trusted_device', trustedDeviceId: 'td_1' },
          method: 'POST',
          path: '/client/sessions/session_1/verify/prepare_first_factor',
        }),
        expect.anything(),
      );
      expect(verification.firstFactorVerification.trustedDeviceChallenge).toEqual({
        challenge: 'challenge',
        challengeId: 'tdch_1',
        trustedDeviceId: 'td_1',
        clientData: 'client-data',
        expiresAt: new Date(1666648310 * 1000),
        algorithm: 'ES256',
      });
    });

    it('attempts a first factor with the signed challenge', async () => {
      requestSpy.mockResolvedValue({
        payload: { response: verificationResponse('first_factor_verification') },
        status: 200,
      });
      const session = new Session(sessionJSON);
      const attempt = {
        strategy: 'trusted_device',
        trustedDeviceId: 'td_1',
        clientData: 'client-data',
        signature: 'signature',
        algorithm: 'ES256',
      } as const;

      await session.attemptFirstFactorVerification(attempt);

      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          body: attempt,
          path: '/client/sessions/session_1/verify/attempt_first_factor',
        }),
        expect.anything(),
      );
    });

    it('prepares and attempts a second factor with the trusted device', async () => {
      requestSpy.mockResolvedValue({
        payload: { response: verificationResponse('second_factor_verification') },
        status: 200,
      });
      const session = new Session(sessionJSON);
      const attempt = {
        strategy: 'trusted_device',
        trustedDeviceId: 'td_1',
        clientData: 'client-data',
        signature: 'signature',
        algorithm: 'ES256',
      } as const;

      const prepared = await session.prepareSecondFactorVerification({
        strategy: 'trusted_device',
        trustedDeviceId: 'td_1',
      });
      await session.attemptSecondFactorVerification(attempt);

      expect(prepared.secondFactorVerification.trustedDeviceChallenge?.clientData).toBe('client-data');
      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { strategy: 'trusted_device', trustedDeviceId: 'td_1' },
          path: '/client/sessions/session_1/verify/prepare_second_factor',
        }),
        expect.anything(),
      );
      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          body: attempt,
          path: '/client/sessions/session_1/verify/attempt_second_factor',
        }),
        expect.anything(),
      );
    });
  });

  describe('__internal_touch()', () => {
    const mockSessionData = {
      status: 'active',
      id: 'session_1',
      object: 'session',
      user: createUser({}),
      last_active_organization_id: 'org_123',
      actor: null,
      created_at: new Date().getTime(),
      updated_at: new Date().getTime(),
      last_active_token: { object: 'token', jwt: mockJwt },
    } as SessionJSON;

    const mockClientData = {
      object: 'client',
      id: 'client_1',
      sessions: [mockSessionData],
      sign_up: null,
      sign_in: null,
      last_active_session_id: 'session_1',
      created_at: new Date().getTime(),
      updated_at: new Date().getTime(),
    };

    beforeEach(() => {
      BaseResource.clerk = clerkMock();
    });

    afterEach(() => {
      BaseResource.clerk = null as any;
    });

    it('does not dispatch token:update event', async () => {
      const dispatchSpy = vi.spyOn(eventBus, 'emit');
      const session = new Session(mockSessionData);

      (BaseResource.clerk.getFapiClient().request as Mock).mockResolvedValue({
        payload: { response: mockSessionData, client: mockClientData },
      });

      await session.__internal_touch();

      expect(dispatchSpy).not.toHaveBeenCalledWith('token:update', expect.anything());
      dispatchSpy.mockRestore();
    });

    it('does not call clerk.updateClient', async () => {
      const session = new Session(mockSessionData);
      const updateClientSpy = vi.fn();
      BaseResource.clerk = clerkMock({ updateClient: updateClientSpy } as any);

      (BaseResource.clerk.getFapiClient().request as Mock).mockResolvedValue({
        payload: { response: mockSessionData, client: mockClientData },
        status: 200,
      });

      await session.__internal_touch();

      expect(updateClientSpy).not.toHaveBeenCalled();
    });

    it('returns piggybacked client when present in response', async () => {
      const session = new Session(mockSessionData);

      (BaseResource.clerk.getFapiClient().request as Mock).mockResolvedValue({
        payload: { response: mockSessionData, client: mockClientData },
        status: 200,
      });

      const result = await session.__internal_touch();

      expect(result).toBeDefined();
      expect(result?.id).toBe('client_1');
      expect(result?.sessions).toHaveLength(1);
    });

    it('returns undefined when response has no piggybacked client', async () => {
      const session = new Session(mockSessionData);

      (BaseResource.clerk.getFapiClient().request as Mock).mockResolvedValue({
        payload: { response: mockSessionData },
        status: 200,
      });

      const result = await session.__internal_touch();

      expect(result).toBeUndefined();
    });

    it('updates session in-place from response', async () => {
      const session = new Session(mockSessionData);
      const updatedSessionData = { ...mockSessionData, last_active_organization_id: 'org_456' };

      (BaseResource.clerk.getFapiClient().request as Mock).mockResolvedValue({
        payload: { response: updatedSessionData },
        status: 200,
      });

      await session.__internal_touch();

      expect(session.lastActiveOrganizationId).toBe('org_456');
    });

    it('passes touch intent in the request body', async () => {
      const session = new Session(mockSessionData);
      const requestSpy = BaseResource.clerk.getFapiClient().request as Mock;

      requestSpy.mockResolvedValue({
        payload: { response: mockSessionData },
        status: 200,
      });

      await session.__internal_touch({ intent: 'select_session' });

      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { active_organization_id: 'org_123', intent: 'select_session' },
          method: 'POST',
          path: '/client/sessions/session_1/touch',
        }),
        expect.anything(),
      );
    });

    it('does not ask for the client on the touch request', async () => {
      const session = new Session(mockSessionData);
      const requestSpy = BaseResource.clerk.getFapiClient().request as Mock;

      requestSpy.mockResolvedValue({
        payload: { response: mockSessionData },
        status: 200,
      });

      await session.__internal_touch();

      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({ method: 'POST', path: '/client/sessions/session_1/touch' }),
        expect.anything(),
      );
      expect(requestSpy.mock.calls[0][0].search).toBeUndefined();
    });
  });

  describe('isAuthorized()', () => {
    it('user with permission to delete the organization should be able to delete the  organization', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({
          organization_memberships: [{ name: 'Org1', id: 'org1' }],
        }),
        last_active_organization_id: 'org1',
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({ permission: 'org:sys_profile:delete' });

      expect(isAuthorized).toBe(true);
    });

    it('user with permission to read memberships should not be deleting the organization', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({
          organization_memberships: [{ name: 'Org1', id: 'org1', permissions: ['org:sys_memberships:read'] }],
        }),
        last_active_organization_id: 'org1',
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({ permission: 'org:sys_profile:delete' });

      expect(isAuthorized).toBe(false);
    });

    it('user with second factor stale and with permission to delete the organization should NOT be able to delete the organization ', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({
          organization_memberships: [{ name: 'Org1', id: 'org1' }],
        }),
        last_active_organization_id: 'org1',
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 11],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        permission: 'org:sys_profile:delete',
        reverification: {
          level: 'multi_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('user with second factor verified and without permission to delete the organization should NOT be able to delete the organization ', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({
          organization_memberships: [{ name: 'Org1', id: 'org1', permissions: [] }],
        }),
        last_active_organization_id: 'org1',
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        permission: 'org:sys_profile:delete',
        reverification: {
          level: 'multi_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('user with second factor verified should be authorized', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'multi_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(true);
    });

    it('user with second factor stale should NOT be authorized', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 10],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'multi_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('user with first factor stale should NOT be authorized', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [10, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'multi_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('user with first factor verified should be authorized', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'multi_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(true);
    });

    it('user with second factor not enrolled should be downgraded to first factor and be considered authorized', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, -1],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'multi_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(true);
    });

    it('user with second factor not enrolled should be downgraded to first factor and be considered unauthorized', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [11, -1],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: 'strict',
      });

      expect(isAuthorized).toBe(false);
    });

    it('user with second factor not enrolled and first factor verified should be authorized for multifactor assurance', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, -1],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: 'strict_mfa',
      });

      expect(isAuthorized).toBe(true);
    });

    it('user with second factor not enrolled and first factor stale should be NOT authorized for multifactor assurance', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [11, -1],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'multi_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('user with second factor verified and first factor verified should be authorized for multifactor assurance', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'multi_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(true);
    });

    it('user with second factor stale and first factor verified should NOT be authorized for multifactor assurance', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 10],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'multiFactor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('user with second factor stale and first factor stale should NOT be authorized for multifactor assurance', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [10, 10],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'multiFactor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('user with missing factor_verification_age should NOT be authorized for multifactor assurance', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: null,
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'multiFactor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('user with missing factor_verification_age should NOT be authorized for fistFactor assurance', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: null,
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'first_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('user with missing factor_verification_age should NOT be authorized for secondFactor assurance', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: null,
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: 'strict',
      });

      expect(isAuthorized).toBe(false);
    });

    /**
     * Test for invalid input
     */
    it('incorrect params for reverification', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          //@ts-expect-error
          level: 'any level',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('incorrect params for reverification', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          //@ts-expect-error
          level: 'any level',
          //@ts-expect-error
          afterMinutes: 'some-value',
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('incorrect params for reverification', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        // @ts-expect-error
        reverification: 'invalid-value',
      });

      expect(isAuthorized).toBe(false);
    });

    it('incorrect params for reverification', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        // @ts-expect-error
        reverification: 123,
      });

      expect(isAuthorized).toBe(false);
    });

    it('incorrect params for reverification', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [0, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'first_factor',
          //@ts-expect-error
          afterMinutes: '10',
        },
      });

      expect(isAuthorized).toBe(false);
    });

    /**
     * Not possible state but still nice to know they work
     */
    it('first factor not enrolled should NOT be authorized for multifactor assurance', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [-1, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'multi_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('first factor not enrolled should NOT be authorized for first_factor assurance', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [-1, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: {
          level: 'first_factor',
          afterMinutes: 10,
        },
      });

      expect(isAuthorized).toBe(false);
    });

    it('first factor not enrolled should be authorized for secondFactor assurance', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser(),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
        factor_verification_age: [-1, 0],
      } as SessionJSON);

      const isAuthorized = session.checkAuthorization({
        reverification: 'strict',
      });

      expect(isAuthorized).toBe(true);
    });
  });

  describe('sends previous token in /tokens request body', () => {
    let dispatchSpy: ReturnType<typeof vi.spyOn>;
    let fetchSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      dispatchSpy = vi.spyOn(eventBus, 'emit');
      fetchSpy = vi.spyOn(BaseResource, '_fetch' as any);
      BaseResource.clerk = clerkMock({
        __internal_environment: {
          authConfig: { sessionMinter: true },
        },
      }) as any;
    });

    afterEach(() => {
      dispatchSpy?.mockRestore();
      fetchSpy?.mockRestore();
      BaseResource.clerk = null as any;
    });

    it('includes token in request body when lastActiveToken exists', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      SessionTokenCache.clear();

      fetchSpy.mockResolvedValueOnce({ object: 'token', jwt: mockJwt });

      await session.getToken();

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy.mock.calls[0][0]).toMatchObject({
        path: '/client/sessions/session_1/tokens',
        method: 'POST',
        body: { organizationId: null, token: mockJwt },
      });
    });

    it('does not include token key in request body when lastActiveToken is null (first mint)', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as unknown as SessionJSON);

      SessionTokenCache.clear();

      fetchSpy.mockResolvedValueOnce({ object: 'token', jwt: mockJwt });

      await session.getToken();

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy.mock.calls[0][0]).toMatchObject({
        path: '/client/sessions/session_1/tokens',
        method: 'POST',
        body: { organizationId: null },
      });
      expect(fetchSpy.mock.calls[0][0].body).not.toHaveProperty('token');
    });

    it('does not include token in request body for template token requests', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      SessionTokenCache.clear();

      fetchSpy.mockResolvedValueOnce({ object: 'token', jwt: mockJwt });

      await session.getToken({ template: 'my-template' });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy.mock.calls[0][0]).toMatchObject({
        path: '/client/sessions/session_1/tokens/my-template',
        method: 'POST',
      });
      expect(fetchSpy.mock.calls[0][0].body).toEqual({});
    });

    it('token value matches lastActiveToken.getRawString() exactly', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      SessionTokenCache.clear();

      fetchSpy.mockResolvedValueOnce({ object: 'token', jwt: mockJwt });

      await session.getToken();

      expect(fetchSpy.mock.calls[0][0].body.token).toBe(mockJwt);
    });
  });

  describe('sends force_origin in /tokens request body when skipCache is true', () => {
    let dispatchSpy: ReturnType<typeof vi.spyOn>;
    let fetchSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      dispatchSpy = vi.spyOn(eventBus, 'emit');
      fetchSpy = vi.spyOn(BaseResource, '_fetch' as any);
      BaseResource.clerk = clerkMock({
        __internal_environment: {
          authConfig: { sessionMinter: true },
        },
      }) as any;
    });

    afterEach(() => {
      dispatchSpy?.mockRestore();
      fetchSpy?.mockRestore();
      BaseResource.clerk = null as any;
    });

    it('includes forceOrigin in body when skipCache is true', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      SessionTokenCache.clear();

      fetchSpy.mockResolvedValueOnce({ object: 'token', jwt: mockJwt });

      await session.getToken({ skipCache: true });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy.mock.calls[0][0]).toMatchObject({
        path: '/client/sessions/session_1/tokens',
        method: 'POST',
        body: expect.objectContaining({ forceOrigin: 'true' }),
        search: { debug: 'skip_cache' },
      });
      expect(fetchSpy.mock.calls[0][0].body).not.toHaveProperty('debug');
    });

    it('does not include forceOrigin in body when skipCache is false or undefined', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      SessionTokenCache.clear();

      fetchSpy.mockResolvedValueOnce({ object: 'token', jwt: mockJwt });

      await session.getToken();

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy.mock.calls[0][0].body).not.toHaveProperty('forceOrigin');
    });

    it('does not include forceOrigin when sessionMinter is false even with skipCache true', async () => {
      BaseResource.clerk = clerkMock({
        __internal_environment: {
          authConfig: { sessionMinter: false },
        },
      }) as any;

      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      SessionTokenCache.clear();

      fetchSpy.mockResolvedValueOnce({ object: 'token', jwt: mockJwt });

      await session.getToken({ skipCache: true });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy.mock.calls[0][0].body).not.toHaveProperty('forceOrigin');
    });
  });

  describe('sends tab_state in /tokens request body', () => {
    const createSession = () =>
      new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

    beforeEach(() => {
      BaseResource.clerk = { getFapiClient: () => createFapiClient(baseFapiClientOptions) } as any;
      mockFetch(true, 200, { object: 'token', jwt: mockJwt });
    });

    afterEach(() => {
      BaseResource.clerk = null as any;
    });

    it.each([
      ['focused', true, 'hidden'],
      ['visible', false, 'visible'],
      ['hidden', false, 'hidden'],
    ])('serializes tab_state=%s', async (tabState, hasFocus, visibilityState) => {
      setDocumentHasFocus(hasFocus);
      setDocumentVisibilityState(visibilityState as DocumentVisibilityState);

      await createSession().getToken({ skipCache: true });

      const [, request] = (global.fetch as Mock).mock.calls[0];
      expect(request.body).toBe(`organization_id=&tab_state=${tabState}`);
    });

    it('omits tab_state when document is undefined', async () => {
      setDocument(undefined);

      await createSession().getToken({ skipCache: true });

      const [, request] = (global.fetch as Mock).mock.calls[0];
      expect(request.body).toBe('organization_id=');
    });

    it('omits tab_state when document.hasFocus is not a function', async () => {
      setDocumentHasFocusValue(undefined);

      await createSession().getToken({ skipCache: true });

      const [, request] = (global.fetch as Mock).mock.calls[0];
      expect(request.body).toBe('organization_id=');
    });

    it('omits tab_state when document.hasFocus throws', async () => {
      setDocumentHasFocusValue(() => {
        throw new Error('focus unavailable');
      });

      await createSession().getToken({ skipCache: true });

      const [, request] = (global.fetch as Mock).mock.calls[0];
      expect(request.body).toBe('organization_id=');
    });
  });

  describe('origin outage mode fallback', () => {
    let dispatchSpy: ReturnType<typeof vi.spyOn>;
    let fetchSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      SessionTokenCache.clear();
      dispatchSpy = vi.spyOn(eventBus, 'emit');
      fetchSpy = vi.spyOn(BaseResource, '_fetch' as any);
      BaseResource.clerk = clerkMock() as any;
    });

    afterEach(() => {
      dispatchSpy?.mockRestore();
      fetchSpy?.mockRestore();
      BaseResource.clerk = null as any;
    });

    it('should retry with expired token when API returns 422 with missing_expired_token error', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      SessionTokenCache.clear();

      const errorResponse = new ClerkAPIResponseError('Missing expired token', {
        data: [
          { code: 'missing_expired_token', message: 'Missing expired token', long_message: 'Missing expired token' },
        ],
        status: 422,
      });
      fetchSpy.mockRejectedValueOnce(errorResponse);

      fetchSpy.mockResolvedValueOnce({ object: 'token', jwt: mockJwt });

      await session.getToken();

      expect(fetchSpy).toHaveBeenCalledTimes(2);

      expect(fetchSpy.mock.calls[0][0]).toMatchObject({
        path: '/client/sessions/session_1/tokens',
        method: 'POST',
        body: { organizationId: null },
      });

      expect(fetchSpy.mock.calls[1][0]).toMatchObject({
        path: '/client/sessions/session_1/tokens',
        method: 'POST',
        body: { organizationId: null },
        search: { expired_token: mockJwt },
      });
    });

    describe('without a document, as in React Native', () => {
      beforeEach(() => {
        setDocument(undefined);
      });

      it('gives the expired_token retry a time limit of its own', async () => {
        const session = new Session({
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          last_active_token: { object: 'token', jwt: mockJwt },
          actor: null,
          created_at: new Date().getTime(),
          updated_at: new Date().getTime(),
        } as SessionJSON);

        SessionTokenCache.clear();

        const errorResponse = new ClerkAPIResponseError('Missing expired token', {
          data: [
            { code: 'missing_expired_token', message: 'Missing expired token', long_message: 'Missing expired token' },
          ],
          status: 422,
        });
        fetchSpy.mockImplementationOnce(
          () => new Promise((_, reject) => setTimeout(() => reject(errorResponse), 6_000)),
        );
        fetchSpy.mockImplementationOnce(
          () => new Promise(resolve => setTimeout(() => resolve({ object: 'token', jwt: mockJwt }), 6_000)),
        );

        let token: string | null | undefined;
        void session.getToken().then(t => (token = t));
        await vi.advanceTimersByTimeAsync(12_000);

        expect(token).toEqual(mockJwt);
        expect(fetchSpy).toHaveBeenCalledTimes(2);
      });
    });

    it('should not retry with expired token when lastActiveToken is not available', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        last_active_token: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as unknown as SessionJSON);

      SessionTokenCache.clear();

      const errorResponse = new ClerkAPIResponseError('Missing expired token', {
        data: [
          { code: 'missing_expired_token', message: 'Missing expired token', long_message: 'Missing expired token' },
        ],
        status: 422,
      });
      fetchSpy.mockRejectedValue(errorResponse);

      await expect(session.getToken()).rejects.toMatchObject({
        status: 422,
        errors: [{ code: 'missing_expired_token' }],
      });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('should not retry with expired token for non-422 errors', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      SessionTokenCache.clear();

      const errorResponse = new ClerkAPIResponseError('Bad request', {
        data: [{ code: 'bad_request', message: 'Bad request', long_message: 'Bad request' }],
        status: 400,
      });
      fetchSpy.mockRejectedValueOnce(errorResponse);

      await expect(session.getToken()).rejects.toThrow(ClerkAPIResponseError);

      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('should not retry with expired token when error code is different', async () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        last_active_token: { object: 'token', jwt: mockJwt },
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as unknown as SessionJSON);

      SessionTokenCache.clear();

      const errorResponse = new ClerkAPIResponseError('Validation failed', {
        data: [{ code: 'validation_error', message: 'Validation failed', long_message: 'Validation failed' }],
        status: 422,
      });
      fetchSpy.mockRejectedValue(errorResponse);

      await expect(session.getToken()).rejects.toMatchObject({
        status: 422,
        errors: [{ code: 'validation_error' }],
      });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('agent', () => {
    it('sets agent to null when actor is null', () => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      expect(session.actor).toBeNull();
      expect(session.agent).toBeNull();
    });

    it('sets agent to null when actor has no type (impersonation)', () => {
      const actor = { sub: 'user_2' };
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      expect(session.actor).toEqual(actor);
      expect(session.agent).toBeNull();
    });

    it('sets agent to only sub, type, task_id and restricted when actor has type "agent" and extra fields', () => {
      const actor = { sub: 'agent_1', type: 'agent' as const, task_id: 'agttsk_1', restricted: true };
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      expect(session.actor).toEqual(actor);
      expect(session.agent).toStrictEqual({ sub: 'agent_1', type: 'agent', task_id: 'agttsk_1', restricted: true });
    });

    it('leaves agent task_id undefined when an agent actor has no task_id', () => {
      const actor = { sub: 'agent_1', type: 'agent' as const };
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as SessionJSON);

      expect(session.actor).toEqual(actor);
      expect(session.agent).toStrictEqual({ sub: 'agent_1', type: 'agent', task_id: undefined, restricted: false });
    });

    it.each([
      ['a number', { sub: 42, type: 'agent', task_id: 'agttsk_1' }],
      ['missing', { type: 'agent', task_id: 'agttsk_1' }],
      ['an empty string', { sub: '', type: 'agent', task_id: 'agttsk_1' }],
    ])('sets agent sub to an empty string when the agent actor sub is %s', (_, actor) => {
      const session = new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor,
        created_at: new Date().getTime(),
        updated_at: new Date().getTime(),
      } as unknown as SessionJSON);

      expect(session.actor).toEqual(actor);
      expect(session.agent).toStrictEqual({ sub: '', type: 'agent', task_id: 'agttsk_1', restricted: false });
    });
  });

  describe('session-minter monotonic guard', () => {
    const NOW = 1666648250;
    const DEFAULT_SID = 'sess_minter';

    // Mirrors tokenCache.test.ts:37 — header carries `oiat`, payload carries `sid`/`iat`/`exp`
    // (+ optional `org_id`). Pass `undefined` for oiat to emit a pre-feature token (no header).
    function createJwtWithOiat(
      iatSeconds: number,
      oiatSeconds: number | undefined,
      opts: { sid?: string; org?: string | null } = {},
    ): string {
      const header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' };
      if (typeof oiatSeconds === 'number') {
        header.oiat = oiatSeconds;
      }
      const payload: Record<string, unknown> = {
        sid: opts.sid ?? DEFAULT_SID,
        iat: iatSeconds,
        exp: iatSeconds + 60,
      };
      if (opts.org) {
        payload.org_id = opts.org;
      }
      const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
      return `${b64(header)}.${b64(payload)}.test-signature`;
    }

    function deferred<T = any>() {
      let resolve!: (value: T) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    }

    const makeSession = (overrides: Partial<SessionJSON> = {}) =>
      new Session({
        status: 'active',
        id: 'session_1',
        object: 'session',
        user: createUser({}),
        last_active_organization_id: null,
        actor: null,
        created_at: Date.now(),
        updated_at: Date.now(),
        ...overrides,
      } as SessionJSON);

    let dispatchSpy: ReturnType<typeof vi.spyOn>;
    let fetchSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      SessionTokenCache.clear();
      dispatchSpy = vi.spyOn(eventBus, 'emit');
      fetchSpy = vi.spyOn(BaseResource, '_fetch' as any);
      BaseResource.clerk = clerkMock({
        __internal_environment: {
          authConfig: { sessionMinter: true },
        },
      }) as any;
    });

    afterEach(() => {
      dispatchSpy?.mockRestore();
      fetchSpy?.mockRestore();
      Client.clearInstance();
      BaseResource.clerk = null as any;
      SessionTokenCache.clear();
    });

    it('concurrent skipCache mints return their own token; cache entry and lastActiveToken stay freshest (resolve high then low)', async () => {
      const session = makeSession();
      const high = createJwtWithOiat(NOW, NOW + 30);
      const low = createJwtWithOiat(NOW, NOW);

      const dHigh = deferred();
      const dLow = deferred();
      fetchSpy.mockReturnValueOnce(dHigh.promise as any).mockReturnValueOnce(dLow.promise as any);

      const pHigh = session.getToken({ skipCache: true });
      const pLow = session.getToken({ skipCache: true });

      dHigh.resolve({ object: 'token', jwt: high });
      await expect(pHigh).resolves.toBe(high);

      // Each skipCache call returns its own mint (main parity): the low fetch resolves last and
      // returns low, but it never regresses the cache entry or lastActiveToken.
      dLow.resolve({ object: 'token', jwt: low });
      await expect(pLow).resolves.toBe(low);

      const tokenId = TokenId.build('session_1', undefined, null);
      expect(SessionTokenCache.get({ tokenId })?.token?.getRawString()).toBe(high);
      expect(await session.getToken()).toBe(high);
      expect(session.lastActiveToken?.getRawString()).toBe(high);
    });

    it('concurrent skipCache mints return their own token; cache entry and lastActiveToken stay freshest (resolve low then high)', async () => {
      const session = makeSession();
      const high = createJwtWithOiat(NOW, NOW + 30);
      const low = createJwtWithOiat(NOW, NOW);

      const dFirst = deferred();
      const dSecond = deferred();
      fetchSpy.mockReturnValueOnce(dFirst.promise as any).mockReturnValueOnce(dSecond.promise as any);

      const pFirst = session.getToken({ skipCache: true });
      const pSecond = session.getToken({ skipCache: true });

      // Each skipCache call returns its own mint (main parity).
      dFirst.resolve({ object: 'token', jwt: low });
      await expect(pFirst).resolves.toBe(low);

      dSecond.resolve({ object: 'token', jwt: high });
      await expect(pSecond).resolves.toBe(high);

      const tokenId = TokenId.build('session_1', undefined, null);
      expect(SessionTokenCache.get({ tokenId })?.token?.getRawString()).toBe(high);
      expect(await session.getToken()).toBe(high);
      expect(session.lastActiveToken?.getRawString()).toBe(high);
    });

    it('a stale fetch after a fresh one returns its own mint but never regresses lastActiveToken or the next /tokens token field', async () => {
      const session = makeSession();
      const high = createJwtWithOiat(NOW, NOW + 30);
      const low = createJwtWithOiat(NOW, NOW);

      fetchSpy
        .mockResolvedValueOnce({ object: 'token', jwt: high })
        .mockResolvedValueOnce({ object: 'token', jwt: low })
        .mockResolvedValueOnce({ object: 'token', jwt: low });

      expect(await session.getToken()).toBe(high);
      // Each skipCache call returns its own mint (main parity), so the staler fetches return low.
      expect(await session.getToken({ skipCache: true })).toBe(low);
      expect(await session.getToken({ skipCache: true })).toBe(low);

      // The first stale fetch carried high as the previous token, and the next request still does,
      // proving lastActiveToken never regressed to the stale token.
      expect(fetchSpy.mock.calls[1][0].body.token).toBe(high);
      expect(fetchSpy.mock.calls[2][0].body.token).toBe(high);

      const tokenId = TokenId.build('session_1', undefined, null);
      expect(SessionTokenCache.get({ tokenId })?.token?.getRawString()).toBe(high);
      expect(session.lastActiveToken?.getRawString()).toBe(high);
    });

    it('explicit organizationId does not write lastActiveToken but keeps its own cache monotonic', async () => {
      const session = makeSession();
      const high = createJwtWithOiat(NOW, NOW + 30, { org: 'org_other' });
      const low = createJwtWithOiat(NOW, NOW, { org: 'org_other' });

      const dHigh = deferred();
      const dLow = deferred();
      fetchSpy.mockReturnValueOnce(dHigh.promise as any).mockReturnValueOnce(dLow.promise as any);

      const pHigh = session.getToken({ organizationId: 'org_other', skipCache: true });
      const pLow = session.getToken({ organizationId: 'org_other', skipCache: true });

      // Each skipCache call returns its own mint (main parity); the cache entry still stays freshest.
      dHigh.resolve({ object: 'token', jwt: high });
      await expect(pHigh).resolves.toBe(high);
      dLow.resolve({ object: 'token', jwt: low });
      await expect(pLow).resolves.toBe(low);

      const tokenId = TokenId.build('session_1', undefined, 'org_other');
      expect(SessionTokenCache.get({ tokenId })?.token?.getRawString()).toBe(high);
      expect(session.lastActiveToken).toBeNull();
    });

    it('template tokens never write lastActiveToken and keep the template cache monotonic', async () => {
      const session = makeSession();
      const high = createJwtWithOiat(NOW, NOW + 30);
      const low = createJwtWithOiat(NOW, NOW);

      const dHigh = deferred();
      const dLow = deferred();
      fetchSpy.mockReturnValueOnce(dHigh.promise as any).mockReturnValueOnce(dLow.promise as any);

      const pHigh = session.getToken({ template: 't', skipCache: true });
      const pLow = session.getToken({ template: 't', skipCache: true });

      // Each skipCache call returns its own mint (main parity); the cache entry still stays freshest.
      dHigh.resolve({ object: 'token', jwt: high });
      await expect(pHigh).resolves.toBe(high);
      dLow.resolve({ object: 'token', jwt: low });
      await expect(pLow).resolves.toBe(low);

      const tokenId = TokenId.build('session_1', 't', null);
      expect(SessionTokenCache.get({ tokenId })?.token?.getRawString()).toBe(high);
      expect(session.lastActiveToken).toBeNull();
    });

    it("resolving one session's fetch never writes another session's lastActiveToken", async () => {
      const sessionA = makeSession({ id: 'session_A' } as Partial<SessionJSON>);
      const sessionB = makeSession({ id: 'session_B' } as Partial<SessionJSON>);
      const tokenA = createJwtWithOiat(NOW, NOW + 30, { sid: 'sess_A' });

      fetchSpy.mockResolvedValueOnce({ object: 'token', jwt: tokenA });

      expect(await sessionA.getToken()).toBe(tokenA);

      expect(sessionA.lastActiveToken?.getRawString()).toBe(tokenA);
      expect(sessionB.lastActiveToken).toBeNull();
    });

    it('successive tokens without oiat keep writing lastActiveToken (equal rank, newest wins)', async () => {
      const session = makeSession();
      const first = createJwtWithOiat(NOW, undefined);
      const second = createJwtWithOiat(NOW + 5, undefined);

      fetchSpy
        .mockResolvedValueOnce({ object: 'token', jwt: first })
        .mockResolvedValueOnce({ object: 'token', jwt: second });

      expect(await session.getToken()).toBe(first);
      expect(session.lastActiveToken?.getRawString()).toBe(first);

      expect(await session.getToken({ skipCache: true })).toBe(second);
      expect(session.lastActiveToken?.getRawString()).toBe(second);
    });

    it('an org-switch token minted with a lower oiat still replaces the previous org lastActiveToken', async () => {
      const session = makeSession();
      const personalHigh = createJwtWithOiat(NOW, NOW + 30);
      const orgLow = createJwtWithOiat(NOW + 5, NOW, { org: 'org_next' });

      fetchSpy
        .mockResolvedValueOnce({ object: 'token', jwt: personalHigh })
        .mockResolvedValueOnce({ object: 'token', jwt: orgLow });

      expect(await session.getToken()).toBe(personalHigh);
      expect(session.lastActiveToken?.getRawString()).toBe(personalHigh);

      // setActive commits the new organization before its first token fetch.
      session.lastActiveOrganizationId = 'org_next';

      expect(await session.getToken()).toBe(orgLow);
      // A cross-org lastActiveToken is not a freshness baseline: the new org's token
      // wins even though a stale edge minted it with a lower oiat.
      expect(session.lastActiveToken?.getRawString()).toBe(orgLow);
    });

    describe('fromJSON', () => {
      const tokenJSON = (jwt: string) => ({ object: 'token' as const, id: 'tok_1', jwt });

      const touchResponse = (lastActiveToken: ReturnType<typeof tokenJSON> | null) => ({
        response: {
          status: 'active',
          id: 'session_1',
          object: 'session',
          user: createUser({}),
          last_active_organization_id: null,
          actor: null,
          created_at: Date.now(),
          updated_at: Date.now(),
          last_active_token: lastActiveToken,
        } as unknown as SessionJSON,
      });

      it('a stale touch response does not regress lastActiveToken', async () => {
        const high = createJwtWithOiat(NOW, NOW + 30);
        const low = createJwtWithOiat(NOW, NOW);
        const session = makeSession({ last_active_token: tokenJSON(high) } as Partial<SessionJSON>);

        fetchSpy.mockResolvedValueOnce(touchResponse(tokenJSON(low)) as any);
        await session.touch();

        expect(session.lastActiveToken?.getRawString()).toBe(high);
      });

      it('a fresher touch response replaces lastActiveToken', async () => {
        const low = createJwtWithOiat(NOW, NOW);
        const high = createJwtWithOiat(NOW, NOW + 30);
        const session = makeSession({ last_active_token: tokenJSON(low) } as Partial<SessionJSON>);

        fetchSpy.mockResolvedValueOnce(touchResponse(tokenJSON(high)) as any);
        await session.touch();

        expect(session.lastActiveToken?.getRawString()).toBe(high);
      });

      it('a touch response without a token still clears lastActiveToken', async () => {
        const high = createJwtWithOiat(NOW, NOW + 30);
        const session = makeSession({ last_active_token: tokenJSON(high) } as Partial<SessionJSON>);

        fetchSpy.mockResolvedValueOnce(touchResponse(null) as any);
        await session.touch();

        expect(session.lastActiveToken).toBeNull();
      });

      it('a stale piggybacked client payload does not regress the rebuilt session token', () => {
        const high = createJwtWithOiat(NOW, NOW + 30);
        const low = createJwtWithOiat(NOW, NOW);
        const higher = createJwtWithOiat(NOW, NOW + 60);

        const clientJSON = (lastActiveToken: ReturnType<typeof tokenJSON> | null) =>
          ({
            object: 'client',
            id: 'client_1',
            last_active_session_id: 'session_1',
            sessions: [touchResponse(lastActiveToken).response],
          }) as any;

        const client = Client.getOrCreateInstance().fromJSON(clientJSON(tokenJSON(high)));
        expect(client.sessions[0]?.lastActiveToken?.getRawString()).toBe(high);

        client.fromJSON(clientJSON(tokenJSON(low)));
        expect(client.sessions[0]?.lastActiveToken?.getRawString()).toBe(high);

        client.fromJSON(clientJSON(tokenJSON(higher)));
        expect(client.sessions[0]?.lastActiveToken?.getRawString()).toBe(higher);

        client.fromJSON(clientJSON(null));
        expect(client.sessions[0]?.lastActiveToken).toBeNull();
      });
    });
  });
});
