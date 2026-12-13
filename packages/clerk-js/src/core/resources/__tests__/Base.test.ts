import type { OrganizationJSON, SessionJSON, UserJSON } from '@clerk/shared/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createUser } from '@/test/core-fixtures';

import { eventBus, events } from '../../events';
import { BaseResource, Client, Organization } from '../internal';

class TestResource extends BaseResource {
  constructor() {
    super();
  }

  fetch() {
    return this._baseGet();
  }

  mutate() {
    return BaseResource._fetch({ method: 'PATCH', path: '/test' });
  }

  fromJSON() {
    return this;
  }
}

describe('BaseResource', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  it('populates retryAfter on 429 error responses', async () => {
    BaseResource.clerk = {
      // @ts-expect-error - We're not about to mock the entire FapiClient
      getFapiClient: () => {
        return {
          request: vi.fn().mockResolvedValue({
            payload: {},
            status: 429,
            statusText: 'Too Many Requests',
            headers: new Headers({ 'Retry-After': '60' }),
          }),
        };
      },
      __internal_setCountry: vi.fn(),
    };
    const resource = new TestResource();
    const errResponse = await resource.fetch().catch(err => err);
    console.dir(errResponse);
    expect(errResponse.retryAfter).toBe(60);
  });

  it('does not populate retryAfter on invalid header', async () => {
    BaseResource.clerk = {
      // @ts-expect-error - We're not about to mock the entire FapiClient
      getFapiClient: () => {
        return {
          request: vi.fn().mockResolvedValue({
            payload: {},
            status: 429,
            statusText: 'Too Many Requests',
            headers: new Headers({ 'Retry-After': 'abcd' }),
          }),
        };
      },
      __internal_setCountry: vi.fn(),
    };
    const resource = new TestResource();
    const errResponse = await resource.fetch().catch(err => err);
    console.dir(errResponse);
    expect(errResponse.retryAfter).toBe(undefined);
  });

  describe('_include_client', () => {
    const mockRequest = (response: unknown) => {
      const request = vi.fn().mockResolvedValue({ payload: { response }, status: 200 });
      BaseResource.clerk = {
        // @ts-expect-error - We're not about to mock the entire FapiClient
        getFapiClient: () => ({ request }),
        __internal_setCountry: vi.fn(),
        updateClient: vi.fn(),
      };
      return request;
    };

    const searchOf = (request: ReturnType<typeof vi.fn>) => new URLSearchParams(request.mock.calls[0][0].search);

    const organization = () =>
      new Organization({
        id: 'org_123',
        object: 'organization',
        created_at: 0,
        updated_at: 0,
      } as unknown as OrganizationJSON);

    it('asks for the client on reload() and keeps the rotating token nonce', async () => {
      const request = mockRequest({});

      await new TestResource().reload({ rotatingTokenNonce: 'nonce_123' });

      expect(request.mock.calls[0][0].rotatingTokenNonce).toBe('nonce_123');
      expect(searchOf(request).get('_include_client')).toBe('true');
    });

    it('asks for the client on Organization.reload()', async () => {
      const request = mockRequest({ id: 'org_123', object: 'organization' });

      await organization().reload();

      expect(request.mock.calls[0][0].path).toBe('/organizations/org_123');
      expect(searchOf(request).get('_include_client')).toBe('true');
    });

    it('does not ask for the client on other GET requests', async () => {
      const request = mockRequest({ data: [], total_count: 0 });

      await organization().getRoles({ pageSize: 5 });

      expect(searchOf(request).get('_include_client')).toBeNull();
      expect(searchOf(request).get('limit')).toBe('5');
    });
  });

  describe('client changed broadcast', () => {
    const sessionJSON = (id: string, user: UserJSON, updatedAt = 1) =>
      ({ object: 'session', id, status: 'active', user, created_at: 1, updated_at: updatedAt }) as SessionJSON;

    const clientJSON = (sessions: SessionJSON[], updatedAt = 1) => ({
      object: 'client',
      id: 'client_1',
      sessions,
      sign_up: null,
      sign_in: null,
      last_active_session_id: sessions[0]?.id ?? null,
      created_at: 1,
      updated_at: updatedAt,
    });

    const user = (updatedAt: number, orgUpdatedAt = 1) =>
      createUser({ updated_at: updatedAt, organization_memberships: [{ name: 'Org', updated_at: orgUpdatedAt }] });

    let emitSpy: ReturnType<typeof vi.spyOn>;

    const respondWith = (client: unknown, method: 'GET' | 'PATCH' = 'PATCH') => {
      BaseResource.clerk = {
        // @ts-expect-error - We're not about to mock the entire FapiClient
        getFapiClient: () => ({
          request: vi.fn().mockResolvedValue({ payload: { response: {}, client }, status: 200 }),
        }),
        __internal_setCountry: vi.fn(),
        updateClient: vi.fn(),
        get client() {
          return Client.getOrCreateInstance();
        },
      };
      return method === 'GET' ? new TestResource().reload() : new TestResource().mutate();
    };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(1);
      Client.clearInstance();
      Client.getOrCreateInstance().fromJSON(clientJSON([sessionJSON('sess_1', user(1))]) as any);
      emitSpy = vi.spyOn(eventBus, 'emit');
    });

    afterEach(() => {
      emitSpy.mockRestore();
      vi.useRealTimers();
      Client.clearInstance();
    });

    it('emits ClientChanged when a write moves the user updated_at', async () => {
      await respondWith(clientJSON([sessionJSON('sess_1', user(2))]));

      expect(emitSpy).toHaveBeenCalledWith(events.ClientChanged, null);
    });

    it('emits ClientChanged when a write moves an organization updated_at', async () => {
      await respondWith(clientJSON([sessionJSON('sess_1', user(1, 2))]));

      expect(emitSpy).toHaveBeenCalledWith(events.ClientChanged, null);
    });

    it('emits ClientChanged when a write moves a membership updated_at', async () => {
      const roleChanged = user(1);
      roleChanged.organization_memberships[0].updated_at = 2;

      await respondWith(clientJSON([sessionJSON('sess_1', roleChanged)]));

      expect(emitSpy).toHaveBeenCalledWith(events.ClientChanged, null);
    });

    it('emits ClientChanged when a write adds a session', async () => {
      await respondWith(clientJSON([sessionJSON('sess_1', user(1)), sessionJSON('sess_2', user(1))]));

      expect(emitSpy).toHaveBeenCalledWith(events.ClientChanged, null);
    });

    it('does not emit ClientChanged when a write leaves the updated_ats', async () => {
      await respondWith(clientJSON([sessionJSON('sess_1', user(1), 5)], 5));

      expect(emitSpy).not.toHaveBeenCalledWith(events.ClientChanged, null);
    });

    it('emits ClientChanged when reload() moves the user updated_at', async () => {
      await respondWith(clientJSON([sessionJSON('sess_1', user(2))]), 'GET');

      expect(emitSpy).toHaveBeenCalledWith(events.ClientChanged, null);
    });
  });

  it('applies a piggybacked client update before throwing a failed mutation response', async () => {
    const requestingSession = { id: 'sess_requesting', status: 'ended' };
    const otherSession = { id: 'sess_other', status: 'active' };
    const client = { id: 'client_1', sessions: [requestingSession, otherSession] };
    const updateClient = vi.fn();

    BaseResource.clerk = {
      getFapiClient: () => ({
        request: vi.fn().mockResolvedValue({
          payload: {
            client,
            errors: [{ code: 'form_password_validation_failed', message: 'Password is incorrect' }],
          },
          status: 422,
          statusText: 'Unprocessable Entity',
          headers: new Headers(),
        }),
      }),
      __internal_setCountry: vi.fn(),
      updateClient,
    } as any;

    const resource = new TestResource();
    await expect(resource.mutate()).rejects.toMatchObject({
      errors: [expect.objectContaining({ code: 'form_password_validation_failed' })],
    });

    expect(updateClient).toHaveBeenCalledWith(
      expect.objectContaining({
        sessions: expect.arrayContaining([
          expect.objectContaining({ id: requestingSession.id, status: requestingSession.status }),
          expect.objectContaining({ id: otherSession.id, status: otherSession.status }),
        ]),
      }),
    );
  });
  it.each([
    [0, 'form_password_validation_failed', 422, 1],
    [0, 'form_password_incorrect', 422, 1],
    [1, 'form_password_validation_failed', 422, 0],
    [0, 'unrelated_error', 422, 0],
    [0, 'form_password_incorrect', 409, 0],
  ])(
    'completes the sign-out when a password confirmation ends the session (remaining attempts: %i)',
    async (remainingAttempts, code, status, expectedCalls) => {
      const updateClient = vi.fn();
      const handleSessionEnded = vi.fn().mockResolvedValue(undefined);

      BaseResource.clerk = {
        publishableKey: 'pk_test_confirmation',
        getFapiClient: () => ({
          request: vi.fn().mockResolvedValue({
            payload: {
              client: { id: 'client_1', sessions: [] },
              errors: [
                {
                  code,
                  message: 'Password is incorrect',
                  meta: { remaining_attempts: remainingAttempts },
                },
              ],
            },
            status,
            statusText: 'Unprocessable Entity',
            headers: new Headers(),
          }),
        }),
        __internal_setCountry: vi.fn(),
        __internal_handleSessionEnded: handleSessionEnded,
        updateClient,
      } as any;

      const resource = new TestResource();
      await expect(resource.mutate()).rejects.toMatchObject({
        errors: [expect.objectContaining({ meta: expect.objectContaining({ remainingAttempts }) })],
      });

      expect(updateClient).toHaveBeenCalledTimes(expectedCalls ? 0 : 1);
      if (expectedCalls) {
        expect(handleSessionEnded).toHaveBeenCalledWith(expect.objectContaining({ id: 'client_1' }));
      }
      expect(handleSessionEnded).toHaveBeenCalledTimes(expectedCalls);
    },
  );

  describe('session not found', () => {
    const errorResponse = (status: number, code: string) => ({
      payload: { errors: [{ code, message: 'Session not found', long_message: 'Session not found' }] },
      status,
      statusText: 'Not Found',
      headers: new Headers(),
    });

    const setupClerk = (request = vi.fn().mockResolvedValue(errorResponse(404, 'resource_not_found'))) => {
      const clerk = {
        session: { id: 'sess_1' } as { id: string } | null,
        getFapiClient: () => ({ request }),
        __internal_setCountry: vi.fn(),
        handleUnauthenticated: vi.fn().mockResolvedValue(undefined),
        updateClient: vi.fn((newClient: { sessions: { id: string }[] }) => {
          clerk.session = newClient.sessions.find(session => session.id === clerk.session?.id) ?? null;
        }),
        setActive: vi.fn().mockResolvedValue(undefined),
      };
      BaseResource.clerk = clerk as any;
      return clerk;
    };

    let fetchClient: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      fetchClient = vi.spyOn(Client.prototype, 'fetch');
    });

    afterEach(() => {
      fetchClient.mockRestore();
    });

    it.each(['/client/sessions/sess_1/tokens', '/client/sessions/sess_1/touch'])(
      'refreshes the client when the current session request 404s: %s',
      async path => {
        const clerk = setupClerk();
        fetchClient.mockResolvedValue({ sessions: [] } as any);
        const emitSpy = vi.spyOn(eventBus, 'emit');

        await expect(BaseResource._fetch({ method: 'POST', path })).rejects.toMatchObject({
          status: 404,
          errors: [expect.objectContaining({ code: 'resource_not_found' })],
        });

        expect(fetchClient).toHaveBeenCalledTimes(1);
        expect(clerk.handleUnauthenticated).not.toHaveBeenCalled();
        expect(clerk.session).toBeNull();
        expect(clerk.setActive).toHaveBeenCalledWith({ session: null });
        expect(emitSpy).toHaveBeenCalledWith(events.UserSignOut, null);
        emitSpy.mockRestore();
      },
    );

    it.each([
      ['/client/sessions/sess_other/tokens', 404, 'resource_not_found'],
      ['/organizations/org_1', 404, 'resource_not_found'],
      ['/client/sessions/sess_1/tokens', 404, 'unrelated_error'],
      ['/client/sessions/sess_1/tokens', 422, 'resource_not_found'],
    ])('does not refresh the client for %s (%i %s)', async (path, status, code) => {
      const clerk = setupClerk(vi.fn().mockResolvedValue(errorResponse(status, code)));

      await expect(BaseResource._fetch({ method: 'POST', path })).rejects.toMatchObject({ status });

      expect(fetchClient).not.toHaveBeenCalled();
      expect(clerk.handleUnauthenticated).not.toHaveBeenCalled();
    });

    it('keeps the session when the refreshed client still contains it', async () => {
      const clerk = setupClerk();
      fetchClient.mockResolvedValue({ sessions: [{ id: 'sess_1' }] } as any);

      await expect(
        BaseResource._fetch({ method: 'POST', path: '/client/sessions/sess_1/tokens' }),
      ).rejects.toMatchObject({ status: 404 });

      expect(clerk.session).toEqual({ id: 'sess_1' });
      expect(clerk.setActive).not.toHaveBeenCalled();
    });

    it.each([new Error('network error'), Object.assign(new Error('Internal Server Error'), { status: 500 })])(
      'throws the original 404 and keeps the session when the client refresh fails: %s',
      async refreshError => {
        const clerk = setupClerk();
        fetchClient.mockRejectedValue(refreshError);

        await expect(
          BaseResource._fetch({ method: 'POST', path: '/client/sessions/sess_1/tokens' }),
        ).rejects.toMatchObject({
          status: 404,
          errors: [expect.objectContaining({ code: 'resource_not_found' })],
        });

        expect(fetchClient).toHaveBeenCalledTimes(1);
        expect(clerk.session).toEqual({ id: 'sess_1' });
        expect(clerk.setActive).not.toHaveBeenCalled();
      },
    );

    it('replays a missing-session failure received during an active refresh', async () => {
      const clerk = setupClerk();
      let resolveFirstRefresh!: (client: { sessions: { id: string }[] }) => void;
      fetchClient
        .mockImplementationOnce(
          () =>
            new Promise(resolve => {
              resolveFirstRefresh = resolve as typeof resolveFirstRefresh;
            }) as any,
        )
        .mockResolvedValue({ sessions: [] } as any);

      const first = BaseResource._fetch({ method: 'POST', path: '/client/sessions/sess_1/tokens' }).catch(err => err);
      await vi.waitFor(() => expect(fetchClient).toHaveBeenCalledTimes(1));

      await expect(
        BaseResource._fetch({ method: 'POST', path: '/client/sessions/sess_1/touch' }),
      ).rejects.toMatchObject({ status: 404 });

      resolveFirstRefresh({ sessions: [{ id: 'sess_1' }] });

      await expect(first).resolves.toMatchObject({ status: 404 });
      expect(fetchClient).toHaveBeenCalledTimes(2);
      expect(clerk.session).toBeNull();
      expect(clerk.setActive).toHaveBeenCalledWith({ session: null });
    });

    it('replays a missing-session failure received during a 401 refresh', async () => {
      const request = vi
        .fn()
        .mockResolvedValueOnce(errorResponse(401, 'unauthenticated'))
        .mockResolvedValue(errorResponse(404, 'resource_not_found'));
      const clerk = setupClerk(request);
      let resolveRefresh!: () => void;
      clerk.handleUnauthenticated.mockImplementation(
        () =>
          new Promise<void>(resolve => {
            resolveRefresh = resolve;
          }),
      );
      fetchClient.mockResolvedValue({ sessions: [] } as any);

      const first = BaseResource._fetch({ method: 'POST', path: '/client/sessions/sess_1/tokens' }).catch(err => err);
      await vi.waitFor(() => expect(clerk.handleUnauthenticated).toHaveBeenCalledTimes(1));

      await expect(
        BaseResource._fetch({ method: 'POST', path: '/client/sessions/sess_1/touch' }),
      ).rejects.toMatchObject({ status: 404 });

      resolveRefresh();

      await expect(first).resolves.toMatchObject({ status: 401 });
      expect(fetchClient).toHaveBeenCalledTimes(1);
      expect(clerk.session).toBeNull();
      expect(clerk.setActive).toHaveBeenCalledWith({ session: null });
    });

    it('does not recurse when the client refresh itself returns 401', async () => {
      fetchClient.mockRestore();
      const request = vi.fn(({ path }: { path: string }) =>
        Promise.resolve(
          path === '/client' ? errorResponse(401, 'unauthenticated') : errorResponse(404, 'resource_not_found'),
        ),
      );
      const clerk = setupClerk(request);

      await expect(
        BaseResource._fetch({ method: 'POST', path: '/client/sessions/sess_1/tokens' }),
      ).rejects.toMatchObject({
        status: 404,
        errors: [expect.objectContaining({ code: 'resource_not_found' })],
      });

      expect(request).toHaveBeenCalledTimes(2);
      expect(clerk.handleUnauthenticated).not.toHaveBeenCalled();
      expect(clerk.session).toEqual({ id: 'sess_1' });
      expect(clerk.setActive).not.toHaveBeenCalled();
    });

    it('settles a 401 when the client refresh itself returns 401', async () => {
      const request = vi.fn(({ path }: { path: string }) =>
        Promise.resolve(
          path === '/client' ? errorResponse(401, 'unauthenticated') : errorResponse(401, 'unauthenticated'),
        ),
      );
      const clerk = setupClerk(request);
      let refreshCalls = 0;
      clerk.handleUnauthenticated.mockImplementation(async () => {
        refreshCalls++;
        if (refreshCalls > 5) {
          return;
        }
        await BaseResource._fetch({ method: 'GET', path: '/client' });
      });

      await expect(
        BaseResource._fetch({ method: 'POST', path: '/client/sessions/sess_1/tokens' }),
      ).rejects.toMatchObject({ status: 401 });

      expect(clerk.handleUnauthenticated).toHaveBeenCalledTimes(1);
    });
  });
});
