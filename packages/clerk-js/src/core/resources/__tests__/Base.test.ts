import type { OrganizationJSON, SessionJSON, UserJSON } from '@clerk/shared/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createUser } from '@/test/core-fixtures';

import { browserDevice401s } from '../../browserDeviceCallback';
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

  describe('device_binding 401 handling', () => {
    const mock401Clerk = (overrides: {
      isStandardBrowser: boolean;
      webDeviceBinding?: 'off' | 'observe' | 'enforce';
      code?: string;
    }) => {
      const handleUnauthenticated = vi.fn().mockResolvedValue(undefined);
      BaseResource.clerk = {
        isStandardBrowser: overrides.isStandardBrowser,
        __internal_environment:
          overrides.webDeviceBinding !== undefined ? { webDeviceBinding: overrides.webDeviceBinding } : undefined,
        getFapiClient: () => ({
          request: vi.fn().mockResolvedValue({
            payload: {
              errors: [{ code: overrides.code ?? 'device_binding_key_mismatch', message: 'Device key mismatch' }],
            },
            status: 401,
            statusText: 'Unauthorized',
            headers: new Headers(),
          }),
        }),
        __internal_setCountry: vi.fn(),
        handleUnauthenticated,
        updateClient: vi.fn(),
      } as any;
      return handleUnauthenticated;
    };

    it('suppresses handleUnauthenticated for standard browser cookie-mode device_binding 401s', async () => {
      const handleUnauthenticated = mock401Clerk({ isStandardBrowser: true, webDeviceBinding: 'enforce' });

      await expect(BaseResource._fetch({ method: 'GET', path: '/client' })).rejects.toMatchObject({ status: 401 });
      expect(handleUnauthenticated).not.toHaveBeenCalled();
    });

    it('calls handleUnauthenticated for non-standard-browser (native/Expo) device_binding 401s', async () => {
      const handleUnauthenticated = mock401Clerk({ isStandardBrowser: false, webDeviceBinding: 'enforce' });

      await expect(BaseResource._fetch({ method: 'GET', path: '/client' })).rejects.toMatchObject({ status: 401 });
      expect(handleUnauthenticated).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['Authorization bearer header', { headers: { Authorization: 'Bearer token_123' } }],
      ['DPoP header', { headers: { dpop: 'native_proof' } }],
      ['_is_native=1 query param', { url: new URL('https://clerk.example.com/v1/client?_is_native=1') }],
    ])('calls handleUnauthenticated for %s even when isStandardBrowser is true', async (_label, extraInit) => {
      const handleUnauthenticated = mock401Clerk({ isStandardBrowser: true, webDeviceBinding: 'enforce' });

      await expect(BaseResource._fetch({ method: 'GET', path: '/client', ...extraInit })).rejects.toMatchObject({
        status: 401,
      });
      expect(handleUnauthenticated).toHaveBeenCalledTimes(1);
    });

    it('calls handleUnauthenticated when webDeviceBinding is off', async () => {
      const handleUnauthenticated = mock401Clerk({ isStandardBrowser: true, webDeviceBinding: 'off' });

      await expect(BaseResource._fetch({ method: 'GET', path: '/client' })).rejects.toMatchObject({ status: 401 });
      expect(handleUnauthenticated).toHaveBeenCalledTimes(1);
    });

    it('calls handleUnauthenticated when webDeviceBinding switches to off even if the response was marked in browserDevice401s', async () => {
      const handleUnauthenticated = vi.fn().mockResolvedValue(undefined);
      const response = {
        payload: {
          errors: [{ code: 'device_binding_key_mismatch', message: 'Device key mismatch' }],
        },
        status: 401,
        statusText: 'Unauthorized',
        headers: new Headers(),
      };
      browserDevice401s.add(response);

      BaseResource.clerk = {
        isStandardBrowser: true,
        __internal_environment: { webDeviceBinding: 'off' },
        getFapiClient: () => ({
          request: vi.fn().mockResolvedValue(response),
        }),
        __internal_setCountry: vi.fn(),
        handleUnauthenticated,
        updateClient: vi.fn(),
      } as any;

      await expect(BaseResource._fetch({ method: 'GET', path: '/client' })).rejects.toMatchObject({ status: 401 });
      expect(handleUnauthenticated).toHaveBeenCalledTimes(1);
    });
  });
});
