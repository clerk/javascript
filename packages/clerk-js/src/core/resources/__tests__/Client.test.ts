import type { ClientJSON, ClientJSONSnapshot } from '@clerk/shared/types';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createSession, createSignIn, createSignUp, createUser } from '@/test/core-fixtures';

import { SessionTokenCache } from '../../tokenCache';
import { BaseResource, Client } from '../internal';

const FIXED_DATE = new Date('2025-01-01T00:00:00Z');

beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_DATE);
});

afterAll(() => {
  vi.useRealTimers();
});

describe('Client Singleton', () => {
  it('moves the revision when marked stale and stays stale across fromJSON', () => {
    const revision = Client.getRevision();

    Client.markClientStale();
    expect(Client.getRevision()).toBeGreaterThan(revision);

    Client.getOrCreateInstance().fromJSON({ object: 'client', id: 'client_1', sessions: [] } as any);
    expect(Client.isClientStale()).toBe(true);
    Client.clearInstance();
  });

  describe('__internal_sendCaptchaToken', () => {
    it('sends captcha token', async () => {
      const user = createUser({ first_name: 'John', last_name: 'Doe', id: 'user_1' });
      const session = createSession({ id: 'session_1' }, user);
      const clientObjectJSON: ClientJSON = {
        object: 'client',
        id: 'test_id',
        status: 'active',
        last_active_session_id: 'test_session_id',
        sign_in: createSignIn({ id: 'test_sign_in_id' }, user),
        sign_up: createSignUp({ id: 'test_sign_up_id' }), //  This is only for testing purposes, this will never happen
        sessions: [session],
        created_at: Date.now() - 1000,
        updated_at: Date.now(),
      } as any;

      // @ts-expect-error This is a private method that we are mocking
      BaseResource._baseFetch = vi.fn();

      const client = Client.getOrCreateInstance().fromJSON(clientObjectJSON);
      await client.__internal_sendCaptchaToken({ captcha_token: 'test_captcha_token' });
      // @ts-expect-error This is a private method that we are mocking
      expect(BaseResource._baseFetch).toHaveBeenCalledWith({
        method: 'POST',
        path: `/client/verify`,
        body: {
          captcha_token: 'test_captcha_token',
        },
      });
    });

    it('ignores null response payload', async () => {
      const user = createUser({ first_name: 'John', last_name: 'Doe', id: 'user_1' });
      const session = createSession({ id: 'session_1' }, user);
      const clientObjectJSON: ClientJSON = {
        object: 'client',
        id: 'test_id',
        status: 'active',
        last_active_session_id: 'test_session_id',
        sign_in: createSignIn({ id: 'test_sign_in_id' }, user),
        sign_up: createSignUp({ id: 'test_sign_up_id' }), //  This is only for testing purposes, this will never happen
        sessions: [session],
        created_at: Date.now() - 1000,
        updated_at: Date.now(),
      } as any;

      // @ts-expect-error This is a private method that we are mocking
      BaseResource._baseFetch = vi.fn().mockResolvedValueOnce(Promise.resolve(null));

      const client = Client.getOrCreateInstance().fromJSON(clientObjectJSON);
      await client.__internal_sendCaptchaToken({ captcha_token: 'test_captcha_token' });
      // @ts-expect-error This is a private method that we are mocking
      expect(BaseResource._baseFetch).toHaveBeenCalledWith({
        method: 'POST',
        path: `/client/verify`,
        body: {
          captcha_token: 'test_captcha_token',
        },
      });
      expect(client.id).toBe('test_id');
    });
  });

  it('destroy', async () => {
    const user = createUser({ first_name: 'John', last_name: 'Doe', id: 'user_1' });
    const session = createSession({ id: 'session_1' }, user);
    const clientObjectJSON: ClientJSON = {
      object: 'client',
      id: 'test_id',
      status: 'active',
      last_active_session_id: 'test_session_id',
      sign_in: createSignIn({ id: 'test_sign_in_id' }, user),
      sign_up: createSignUp({ id: 'test_sign_up_id' }), //  This is only for testing purposes, this will never happen
      sessions: [session],
      created_at: Date.now() - 1000,
      updated_at: Date.now(),
    };

    const destroyedSession = createSession(
      {
        id: 'test_session_id',
        abandon_at: Date.now(),
        status: 'ended',
        last_active_token: undefined,
      },
      user,
    );

    const clientObjectDeletedJSON = {
      id: 'test_id_deleted',
      status: 'ended',
      last_active_session_id: null,
      sign_in: null,
      sign_up: null,
      sessions: [destroyedSession],
      created_at: Date.now() - 1000,
      updated_at: Date.now(),
    };

    // @ts-expect-error This is a private method that we are mocking
    BaseResource._fetch = vi.fn().mockReturnValue(
      Promise.resolve({
        client: null,
        response: clientObjectDeletedJSON,
      }),
    );

    const client = Client.getOrCreateInstance().fromJSON(clientObjectJSON);
    expect(client.sessions.length).toBe(1);
    expect(client.createdAt).not.toBeNull();
    expect(client.updatedAt).not.toBeNull();
    expect(client.lastActiveSessionId).not.toBeNull();
    expect(client.signUp.id).toBe('test_sign_up_id');
    expect(client.signIn.id).toBe('test_sign_in_id');

    await client.destroy();

    expect(client.sessions.length).toBe(0);
    expect(client.createdAt).toBeNull();
    expect(client.updatedAt).toBeNull();
    expect(client.lastActiveSessionId).toBeNull();
    expect(client.signUp.id).toBeUndefined();
    expect(client.signIn.id).toBeUndefined();

    // @ts-expect-error This is a private method that we are mocking
    expect(BaseResource._fetch).toHaveBeenCalledWith({
      method: 'DELETE',
      path: `/client`,
    });
  });

  it('moves the client revision on every write of the singleton', async () => {
    const clientObjectJSON = {
      object: 'client',
      id: 'test_id',
      sessions: [],
      sign_in: null,
      sign_up: null,
      last_active_session_id: null,
      created_at: Date.now(),
      updated_at: Date.now(),
    } as unknown as ClientJSON;
    // @ts-expect-error This is a private method that we are mocking
    BaseResource._fetch = vi.fn().mockResolvedValue(null);

    const client = Client.getOrCreateInstance();
    let revision = Client.getRevision();

    client.fromJSON(null);
    expect(Client.getRevision()).toBe(revision);

    client.fromJSON(clientObjectJSON);
    expect(Client.getRevision()).toBeGreaterThan(revision);
    revision = Client.getRevision();

    await client.destroy();
    expect(Client.getRevision()).toBeGreaterThan(revision);
    revision = Client.getRevision();

    Client.clearInstance();
    expect(Client.getRevision()).toBeGreaterThan(revision);
  });

  it('replaces the session list when a reload applies a response and keeps it when the reload resolves with nothing', async () => {
    const clientObjectJSON = {
      object: 'client',
      id: 'test_id',
      sessions: [],
      sign_in: null,
      sign_up: null,
      last_active_session_id: null,
      created_at: Date.now(),
      updated_at: Date.now(),
    } as unknown as ClientJSON;
    const client = Client.getOrCreateInstance().fromJSON(clientObjectJSON);
    let sessions = client.sessions;

    BaseResource._fetch = vi.fn().mockResolvedValue({ response: clientObjectJSON });
    await client.reload();
    expect(client.sessions).not.toBe(sessions);
    sessions = client.sessions;

    BaseResource._fetch = vi.fn().mockResolvedValue(null);
    Client.markClientStale();
    await client.reload();
    expect(client.sessions).toBe(sessions);

    Client.clearInstance();
  });

  describe('__internal_signOut', () => {
    it('returns the response URL and clears sessions while retaining the client', async () => {
      const user = createUser({ id: 'user_1' });
      const initial: ClientJSON = {
        object: 'client',
        id: 'client_before',
        sessions: [createSession({ id: 'session_1' }, user)],
        sign_in: createSignIn({ id: 'sign_in_before' }, user),
        sign_up: createSignUp({ id: 'sign_up_before' }),
        last_active_session_id: 'session_1',
        last_authentication_strategy: 'password',
        cookie_expires_at: Date.now() + 30 * 24 * 60 * 60 * 1000,
        created_at: Date.now() - 1000,
        updated_at: Date.now(),
      };
      const response = { ...initial, id: 'client_after', sessions: [], last_active_session_id: null };
      const request = vi.fn().mockResolvedValue({ response, sign_out_url: 'https://primary.test/sign-out' });
      BaseResource._fetch = request;
      const clearCache = vi.spyOn(SessionTokenCache, 'clear');
      const client = Client.getOrCreateInstance().fromJSON(initial);
      const result = await client.__internal_signOut({
        redirectUrl: 'https://satellite.test/after?tab=security#settings',
      });

      expect(request).toHaveBeenCalledWith({
        method: 'DELETE',
        path: '/client/sessions',
        search: { sign_out_redirect_url: 'https://satellite.test/after?tab=security#settings' },
      });
      expect(result).toEqual({ signOutUrl: 'https://primary.test/sign-out' });
      expect(clearCache).toHaveBeenCalledOnce();
      expect(client.sessions).toEqual([]);
      expect(client.id).toBe('client_after');
      expect(client.signIn.id).toBe('sign_in_before');
      expect(client.signUp.id).toBe('sign_up_before');
      expect(client.lastActiveSessionId).toBeNull();
      expect(client.lastAuthenticationStrategy).toBe('password');
      expect(client.cookieExpiresAt).toEqual(new Date(initial.cookie_expires_at!));
      expect(client.createdAt).toEqual(new Date(initial.created_at!));
      expect(client.updatedAt).toEqual(new Date(initial.updated_at!));
      clearCache.mockRestore();
    });

    it.each([null, { response: null }])('accepts a response without a sign-out URL', async response => {
      BaseResource._fetch = vi.fn().mockResolvedValue(response);
      const result = await Client.getOrCreateInstance().__internal_signOut({
        redirectUrl: 'https://satellite.test/',
      });
      expect(result).toEqual({ signOutUrl: undefined });
    });

    it('does not reuse the URL from an earlier request', async () => {
      BaseResource._fetch = vi
        .fn()
        .mockResolvedValueOnce({ response: null, sign_out_url: 'https://primary.test/sign-out' })
        .mockResolvedValueOnce(null);
      const client = Client.getOrCreateInstance();
      expect(await client.__internal_signOut({ redirectUrl: 'https://satellite.test/' })).toEqual({
        signOutUrl: 'https://primary.test/sign-out',
      });
      expect(await client.__internal_signOut({ redirectUrl: 'https://satellite.test/' })).toEqual({
        signOutUrl: undefined,
      });
    });
  });

  it('preserves sign up and sign in identity when fromJSON receives matching ids', () => {
    const user = createUser({ first_name: 'John', last_name: 'Doe', id: 'user_1' });
    const session = createSession({ id: 'session_1' }, user);
    const initialClientJSON: ClientJSON = {
      object: 'client',
      id: 'test_id',
      status: 'active',
      last_active_session_id: 'test_session_id',
      sign_in: createSignIn({ id: 'test_sign_in_id', status: 'needs_first_factor' }, user),
      sign_up: createSignUp({ id: 'test_sign_up_id', status: 'missing_requirements' }),
      sessions: [session],
      created_at: Date.now() - 1000,
      updated_at: Date.now(),
    } as any;

    // @ts-expect-error We cannot mess with the singleton when tests are running in parallel
    const client = new Client(initialClientJSON);
    const initialSignUp = client.signUp;
    const initialSignIn = client.signIn;

    client.fromJSON({
      ...initialClientJSON,
      sign_in: createSignIn(
        {
          id: 'test_sign_in_id',
          status: 'needs_second_factor',
          identifier: 'updated@example.com',
        },
        user,
      ),
      sign_up: createSignUp({
        id: 'test_sign_up_id',
        status: 'missing_requirements',
        email_address: 'updated@example.com',
      }),
      updated_at: Date.now() + 1000,
    });

    expect(client.signUp).toBe(initialSignUp);
    expect(client.signIn).toBe(initialSignIn);
    expect(client.signUp.emailAddress).toBe('updated@example.com');
    expect(client.signIn.identifier).toBe('updated@example.com');
    expect(client.signIn.status).toBe('needs_second_factor');
  });

  it('replaces sign up and sign in identity when fromJSON receives new ids', () => {
    const user = createUser({ first_name: 'John', last_name: 'Doe', id: 'user_1' });
    const session = createSession({ id: 'session_1' }, user);
    const initialClientJSON: ClientJSON = {
      object: 'client',
      id: 'test_id',
      status: 'active',
      last_active_session_id: 'test_session_id',
      sign_in: createSignIn({ id: 'test_sign_in_id', status: 'needs_first_factor' }, user),
      sign_up: createSignUp({ id: 'test_sign_up_id', status: 'missing_requirements' }),
      sessions: [session],
      created_at: Date.now() - 1000,
      updated_at: Date.now(),
    } as any;

    // @ts-expect-error We cannot mess with the singleton when tests are running in parallel
    const client = new Client(initialClientJSON);
    const initialSignUp = client.signUp;
    const initialSignIn = client.signIn;

    client.fromJSON({
      ...initialClientJSON,
      sign_in: createSignIn({ id: 'test_sign_in_id_v2', status: 'needs_first_factor' }, user),
      sign_up: createSignUp({ id: 'test_sign_up_id_v2', status: 'missing_requirements' }),
      updated_at: Date.now() + 1000,
    });

    expect(client.signUp).not.toBe(initialSignUp);
    expect(client.signIn).not.toBe(initialSignIn);
    expect(client.signUp.id).toBe('test_sign_up_id_v2');
    expect(client.signIn.id).toBe('test_sign_in_id_v2');
  });

  it('has the same initial properties', () => {
    const clientJSON = {
      object: 'client',
      status: null,
      id: 'client_DUMMY_ID',
      sessions: [],
      sign_up: {
        object: 'sign_up',
        id: '',
        status: null,
        required_fields: [],
        optional_fields: [],
        missing_fields: [],
        unverified_fields: [],
        verifications: {
          email_address: {
            object: 'verification',
            id: '',
            status: null,
            strategy: null,
            nonce: null,
            message: null,
            external_verification_redirect_url: null,
            attempts: null,
            expire_at: 1733924546849,
            error: { code: '', message: '', meta: {} },
            verified_at_client: null,
            next_action: '',
            supported_strategies: [],
          },
          phone_number: {
            object: 'verification',
            id: '',
            status: null,
            strategy: null,
            nonce: null,
            message: null,
            external_verification_redirect_url: null,
            attempts: null,
            expire_at: 1733924546849,
            error: { code: '', message: '', meta: {} },
            verified_at_client: null,
            next_action: '',
            supported_strategies: [],
          },
          web3_wallet: {
            object: 'verification',
            id: '',
            status: null,
            strategy: null,
            nonce: null,
            message: null,
            external_verification_redirect_url: null,
            attempts: null,
            expire_at: 1733924546849,
            error: { code: '', message: '', meta: {} },
            verified_at_client: null,
            next_action: '',
            supported_strategies: [],
          },
          external_account: {
            object: 'verification',
            id: '',
            status: null,
            strategy: null,
            nonce: null,
            message: null,
            external_verification_redirect_url: null,
            attempts: null,
            expire_at: 1733924546849,
            error: { code: '', message: '', meta: {} },
            verified_at_client: null,
          },
        },
        username: null,
        first_name: null,
        last_name: null,
        email_address: null,
        phone_number: null,
        has_password: false,
        unsafe_metadata: {},
        created_session_id: null,
        created_user_id: null,
        abandon_at: null,
        web3_wallet: null,
        legal_accepted_at: null,
      },
      sign_in: {
        object: 'sign_in',
        id: '',
        status: null,
        supported_identifiers: [],
        supported_first_factors: [],
        supported_second_factors: null,
        first_factor_verification: {
          object: 'verification',
          id: '',
          status: null,
          strategy: null,
          nonce: null,
          message: null,
          external_verification_redirect_url: null,
          attempts: null,
          expire_at: 1733924546849,
          error: { code: '', message: '', meta: {} },
          verified_at_client: null,
        },
        second_factor_verification: {
          object: 'verification',
          id: '',
          status: null,
          strategy: null,
          nonce: null,
          message: null,
          external_verification_redirect_url: null,
          attempts: null,
          expire_at: 1733924546849,
          error: { code: '', message: '', meta: {} },
          verified_at_client: null,
        },
        identifier: null,
        created_session_id: null,
        user_data: {},
      },
      last_active_session_id: null,
      cookie_expires_at: null,
      created_at: 1733924546843,
      updated_at: 1733924546843,
    } as unknown as ClientJSONSnapshot;

    // @ts-expect-error We cannot mess with the singleton when tests are running in parallel
    const client = new Client(clientJSON);

    expect(client).toMatchObject({
      id: 'client_DUMMY_ID',
      sessions: [],
      signUp: expect.objectContaining({
        status: null,
        missingFields: [],
        unverifiedFields: [],
        verifications: expect.objectContaining({
          emailAddress: expect.objectContaining({
            status: null,
          }),
        }),
      }),
      signIn: expect.objectContaining({
        status: null,
        identifier: null,
      }),
      lastActiveSessionId: null,
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date),
    });
  });

  it('__internal_toSnapshot()', () => {
    const clientJSON = {
      object: 'client',
      status: null,
      id: 'client_DUMMY_ID',
      sessions: [],
      sign_up: {
        object: 'sign_up',
        id: '',
        status: null,
        required_fields: [],
        optional_fields: [],
        missing_fields: [],
        unverified_fields: [],
        verifications: {
          email_address: {
            object: 'verification',
            id: '',
            status: null,
            strategy: null,
            nonce: null,
            message: null,
            external_verification_redirect_url: null,
            attempts: null,
            expire_at: 1733924546849,
            error: { code: '', message: '', meta: {} },
            verified_at_client: null,
            next_action: '',
            supported_strategies: [],
          },
          phone_number: {
            object: 'verification',
            id: '',
            status: null,
            strategy: null,
            nonce: null,
            message: null,
            external_verification_redirect_url: null,
            attempts: null,
            expire_at: 1733924546849,
            error: { code: '', message: '', meta: {} },
            verified_at_client: null,
            next_action: '',
            supported_strategies: [],
          },
          web3_wallet: {
            object: 'verification',
            id: '',
            status: null,
            strategy: null,
            nonce: null,
            message: null,
            external_verification_redirect_url: null,
            attempts: null,
            expire_at: 1733924546849,
            error: { code: '', message: '', meta: {} },
            verified_at_client: null,
            next_action: '',
            supported_strategies: [],
          },
          external_account: {
            object: 'verification',
            id: '',
            status: null,
            strategy: null,
            nonce: null,
            message: null,
            external_verification_redirect_url: null,
            attempts: null,
            expire_at: 1733924546849,
            error: { code: '', message: '', meta: {} },
            verified_at_client: null,
          },
        },
        username: null,
        first_name: null,
        last_name: null,
        email_address: null,
        phone_number: null,
        has_password: false,
        unsafe_metadata: {},
        created_session_id: null,
        created_user_id: null,
        abandon_at: null,
        web3_wallet: null,
        legal_accepted_at: null,
      },
      sign_in: {
        object: 'sign_in',
        id: '',
        status: null,
        supported_identifiers: [],
        supported_first_factors: [],
        supported_second_factors: null,
        first_factor_verification: {
          object: 'verification',
          id: '',
          status: null,
          strategy: null,
          nonce: null,
          message: null,
          external_verification_redirect_url: null,
          attempts: null,
          expire_at: 1733924546849,
          error: { code: '', message: '', meta: {} },
          verified_at_client: null,
        },
        second_factor_verification: {
          object: 'verification',
          id: '',
          status: null,
          strategy: null,
          nonce: null,
          message: null,
          external_verification_redirect_url: null,
          attempts: null,
          expire_at: 1733924546849,
          error: { code: '', message: '', meta: {} },
          verified_at_client: null,
        },
        identifier: null,
        created_session_id: null,
        user_data: {},
      },
      last_active_session_id: null,
      cookie_expires_at: null,
      created_at: 1733924546843,
      updated_at: 1733924546843,
    } as unknown as ClientJSONSnapshot;

    // @ts-expect-error We cannot mess with the singleton when tests are running in parallel
    const client = new Client(clientJSON);

    expect(client.__internal_toSnapshot()).toMatchObject({
      object: 'client',
      id: 'client_DUMMY_ID',
      sessions: [],
      sign_up: expect.objectContaining({
        status: null,
        missing_fields: [],
        unverified_fields: [],
        verifications: expect.objectContaining({
          email_address: expect.objectContaining({
            status: null,
          }),
        }),
      }),
      sign_in: expect.objectContaining({
        status: null,
        identifier: null,
      }),
      last_active_session_id: null,
      created_at: expect.any(Number),
      updated_at: expect.any(Number),
    });
  });

  it('parses device_binding and persists it in __internal_toSnapshot()', () => {
    // @ts-expect-error We cannot mess with the singleton when tests are running in parallel
    const enrolled = new Client({
      id: 'client_db_1',
      sessions: [],
      device_binding: { key: 'enrolled', frontend_api_key: false },
    } as unknown as ClientJSONSnapshot);
    expect(enrolled.deviceBinding).toEqual({ key: 'enrolled', frontend_api_key: false });
    expect(enrolled.__internal_toSnapshot().device_binding).toEqual({ key: 'enrolled', frontend_api_key: false });

    // @ts-expect-error We cannot mess with the singleton when tests are running in parallel
    const unknown = new Client({
      id: 'client_db_2',
      sessions: [],
      device_binding: { key: 'unknown', frontend_api_key: true },
    } as unknown as ClientJSONSnapshot);
    expect(unknown.deviceBinding).toEqual({ key: 'unknown', frontend_api_key: true });
    expect(unknown.__internal_toSnapshot().device_binding).toEqual({ key: 'unknown', frontend_api_key: true });

    // @ts-expect-error We cannot mess with the singleton when tests are running in parallel
    const invalid = new Client({
      id: 'client_db_3',
      sessions: [],
      device_binding: { key: 'invalid', frontend_api_key: 'yes' },
    } as unknown as ClientJSONSnapshot);
    expect(invalid.deviceBinding).toBeNull();
    expect(invalid.__internal_toSnapshot().device_binding).toBeUndefined();
  });
});
