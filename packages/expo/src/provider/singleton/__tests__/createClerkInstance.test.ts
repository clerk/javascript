import type { Clerk } from '@clerk/clerk-js';
import { ClerkRuntimeError } from '@clerk/shared/error';
import type { PublicKeyCredentialRequestOptionsWithoutExtensions } from '@clerk/shared/types';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { DUMMY_CLERK_CLIENT_RESOURCE, DUMMY_CLERK_ENVIRONMENT_RESOURCE } from '../../../cache';
import type { TokenCache } from '../../../cache/types';
import { CLERK_CLIENT_JWT_KEY } from '../../../constants';

const mocks = vi.hoisted(() => {
  const appStateListeners = new Set<(state: string) => void>();
  return {
    constructorSpy: vi.fn(),
    requestInitialResources: vi.fn<() => Promise<void>>(),
    appStateListeners,
    appState: {
      currentState: 'active' as string,
      addEventListener: (_type: 'change', listener: (state: string) => void) => {
        appStateListeners.add(listener);
        return { remove: () => appStateListeners.delete(listener) };
      },
    },
  };
});

const setAppState = (state: string) => {
  mocks.appState.currentState = state;
  for (const listener of [...mocks.appStateListeners]) {
    listener(state);
  }
};

vi.mock('react-native', () => {
  return {
    AppState: mocks.appState,
    Platform: {
      OS: 'ios',
    },
  };
});

vi.mock('../../../app-version/appVersionRequestHooks', () => ({
  createAppVersionRequestHooks: () => ({
    checkOnForeground: () => {},
    beforeRequest: ({ headers }: { headers: Headers }) => {
      headers.set('x-bundle-id', 'com.example.app');
      headers.set('x-app-version', '4.8.4');
    },
    afterResponse: () => {},
  }),
}));

class MockClerk {
  public publishableKey: string;
  public proxyUrl: unknown;
  public domain: unknown;

  constructor(publishableKey: string, options?: { proxyUrl?: unknown; domain?: unknown }) {
    this.publishableKey = publishableKey;
    this.proxyUrl = options?.proxyUrl;
    this.domain = options?.domain;
    mocks.constructorSpy(publishableKey, options);
  }

  addListener = vi.fn();
  __internal_reloadInitialResources = () => mocks.requestInitialResources();
  __internal_getCachedResources?: () => Promise<{ client: unknown; environment: unknown }>;
  __internal_onBeforeRequest = vi.fn();
  __internal_onAfterResponse = vi.fn();
  __internal_onBeforeFetch = vi.fn();
  __internal_onFetchResponse = vi.fn();
}

const createUnavailableResourceCache = () => ({
  get: () => Promise.resolve(null),
  set: () => Promise.resolve(),
});

const createResourceCacheStub =
  ({
    environment,
    client,
    set = () => Promise.resolve(),
  }: {
    environment?: unknown;
    client?: unknown;
    set?: (key: string, value: string) => Promise<void>;
  }) =>
  () => ({
    get: (key: string) => {
      if (environment && key.startsWith('__clerk_cache_environment')) {
        return Promise.resolve(JSON.stringify(environment));
      }
      if (client && key.startsWith('__clerk_cache_client')) {
        return Promise.resolve(JSON.stringify(client));
      }
      return Promise.resolve(null);
    },
    set,
  });

const loadCreateClerkInstance = async () => {
  const mod = await import('../createClerkInstance');
  return mod.createClerkInstance;
};

const setUpBeforeRequest = async (tokenCache: TokenCache) => {
  const createClerkInstance = await loadCreateClerkInstance();
  const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
  const clerk = getClerkInstance({
    publishableKey: 'pk_test_123',
    tokenCache,
  }) as unknown as MockClerk;

  return {
    beforeRequest: clerk.__internal_onBeforeRequest.mock.calls[0][0],
    getClerkInstance,
    requestInit: {
      headers: new Headers(),
      url: new URL('https://clerk.example.com/v1/client'),
    },
  };
};

describe('createClerkInstance', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mocks.requestInitialResources.mockResolvedValue(undefined);
    mocks.appState.currentState = 'active';
    mocks.appStateListeners.clear();
  });

  test('passes proxyUrl to the native Clerk constructor', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);

    getClerkInstance({
      publishableKey: 'pk_test_123',
      proxyUrl: 'https://proxy.example.com/api/__clerk',
    });

    expect(mocks.constructorSpy).toHaveBeenCalledWith('pk_test_123', {
      proxyUrl: 'https://proxy.example.com/api/__clerk',
      domain: undefined,
    });
  });

  test('passes domain to the native Clerk constructor', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);

    getClerkInstance({
      publishableKey: 'pk_test_123',
      domain: 'satellite.example.com',
    });

    expect(mocks.constructorSpy).toHaveBeenCalledWith('pk_test_123', {
      proxyUrl: undefined,
      domain: 'satellite.example.com',
    });
  });

  test('reuses the singleton when the config is unchanged', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);

    const first = getClerkInstance({
      publishableKey: 'pk_test_123',
      proxyUrl: 'https://proxy.example.com/api/__clerk',
    });
    const second = getClerkInstance({
      publishableKey: 'pk_test_123',
      proxyUrl: 'https://proxy.example.com/api/__clerk',
    });

    expect(first).toBe(second);
    expect(mocks.constructorSpy).toHaveBeenCalledTimes(1);
  });

  test('reuses the singleton when called without options after initialization', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);

    const first = getClerkInstance({
      publishableKey: 'pk_test_123',
      proxyUrl: 'https://proxy.example.com/api/__clerk',
    });
    const second = getClerkInstance();

    expect(first).toBe(second);
    expect(mocks.constructorSpy).toHaveBeenCalledTimes(1);
  });

  test('routes passkey assertion requests for sign-in and reverification through the native adapter', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
    const get = vi.fn().mockResolvedValue({ publicKeyCredential: null, error: null });
    const clerk = getClerkInstance({
      publishableKey: 'pk_test_123',
      __experimental_passkeys: {
        get,
        create: vi.fn(),
        isSupported: vi.fn(() => true),
        isAutoFillSupported: vi.fn(() => Promise.resolve(false)),
      },
    }) as unknown as MockClerk & {
      __internal_getPublicCredentials: (params: {
        publicKeyOptions: PublicKeyCredentialRequestOptionsWithoutExtensions;
      }) => Promise<unknown>;
    };
    const signInSecondFactorOptions = {
      challenge: new Uint8Array([1]).buffer,
      rpId: 'example.com',
    } as PublicKeyCredentialRequestOptionsWithoutExtensions;
    const sessionSecondFactorOptions = {
      challenge: new Uint8Array([2]).buffer,
      rpId: 'example.com',
    } as PublicKeyCredentialRequestOptionsWithoutExtensions;

    await clerk.__internal_getPublicCredentials({ publicKeyOptions: signInSecondFactorOptions });
    await clerk.__internal_getPublicCredentials({ publicKeyOptions: sessionSecondFactorOptions });

    expect(get).toHaveBeenNthCalledWith(1, { publicKeyOptions: signInSecondFactorOptions });
    expect(get).toHaveBeenNthCalledWith(2, { publicKeyOptions: sessionSecondFactorOptions });
  });

  test('forwards preferImmediatelyAvailableCredentials to the native passkey adapter', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
    const get = vi.fn().mockResolvedValue({ publicKeyCredential: null, error: null });
    const clerk = getClerkInstance({
      publishableKey: 'pk_test_123',
      __experimental_passkeys: {
        get,
        create: vi.fn(),
        isSupported: vi.fn(() => true),
        isAutoFillSupported: vi.fn(() => Promise.resolve(false)),
      },
    }) as unknown as MockClerk & {
      __internal_getPublicCredentials: (params: {
        publicKeyOptions: PublicKeyCredentialRequestOptionsWithoutExtensions;
        preferImmediatelyAvailableCredentials?: boolean;
      }) => Promise<unknown>;
    };
    const publicKeyOptions = {
      challenge: new Uint8Array([1]).buffer,
      rpId: 'example.com',
    } as PublicKeyCredentialRequestOptionsWithoutExtensions;

    await clerk.__internal_getPublicCredentials({ publicKeyOptions, preferImmediatelyAvailableCredentials: true });

    expect(get).toHaveBeenCalledWith({ publicKeyOptions, preferImmediatelyAvailableCredentials: true });
  });

  test('recreates the singleton when proxyUrl changes', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);

    const first = getClerkInstance({
      publishableKey: 'pk_test_123',
      proxyUrl: 'https://proxy-a.example.com/api/__clerk',
    });
    const second = getClerkInstance({
      publishableKey: 'pk_test_123',
      proxyUrl: 'https://proxy-b.example.com/api/__clerk',
    });

    expect(first).not.toBe(second);
    expect(mocks.constructorSpy).toHaveBeenNthCalledWith(2, 'pk_test_123', {
      proxyUrl: 'https://proxy-b.example.com/api/__clerk',
      domain: undefined,
    });
  });

  test('preserves the existing publishable key when only proxyUrl changes', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);

    getClerkInstance({
      publishableKey: 'pk_test_123',
      proxyUrl: 'https://proxy-a.example.com/api/__clerk',
    });
    getClerkInstance({
      proxyUrl: 'https://proxy-b.example.com/api/__clerk',
    });

    expect(mocks.constructorSpy).toHaveBeenNthCalledWith(2, 'pk_test_123', {
      proxyUrl: 'https://proxy-b.example.com/api/__clerk',
      domain: undefined,
    });
  });

  test('recreates the singleton when proxyUrl is explicitly removed', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);

    getClerkInstance({
      publishableKey: 'pk_test_123',
      proxyUrl: 'https://proxy.example.com/api/__clerk',
    });
    getClerkInstance({
      proxyUrl: undefined,
    });

    expect(mocks.constructorSpy).toHaveBeenNthCalledWith(2, 'pk_test_123', {
      proxyUrl: undefined,
      domain: undefined,
    });
  });

  test('does not carry proxy config across publishable key changes', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);

    getClerkInstance({
      publishableKey: 'pk_test_old',
      proxyUrl: 'https://proxy.example.com/api/__clerk',
      domain: 'satellite.example.com',
    });
    getClerkInstance({
      publishableKey: 'pk_test_new',
    });

    expect(mocks.constructorSpy).toHaveBeenNthCalledWith(2, 'pk_test_new', {
      proxyUrl: undefined,
      domain: undefined,
    });
  });

  test('recreates the singleton when domain changes', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);

    const first = getClerkInstance({
      publishableKey: 'pk_test_123',
      domain: 'satellite-a.example.com',
    });
    const second = getClerkInstance({
      publishableKey: 'pk_test_123',
      domain: 'satellite-b.example.com',
    });

    expect(first).not.toBe(second);
    expect(mocks.constructorSpy).toHaveBeenNthCalledWith(2, 'pk_test_123', {
      proxyUrl: undefined,
      domain: 'satellite-b.example.com',
    });
  });

  test('recreates the singleton when domain is explicitly removed', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);

    getClerkInstance({
      publishableKey: 'pk_test_123',
      domain: 'satellite.example.com',
    });
    getClerkInstance({
      domain: undefined,
    });

    expect(mocks.constructorSpy).toHaveBeenNthCalledWith(2, 'pk_test_123', {
      proxyUrl: undefined,
      domain: undefined,
    });
  });

  test('throws when proxyUrl is not absolute', async () => {
    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);

    expect(() =>
      getClerkInstance({
        publishableKey: 'pk_test_123',
        proxyUrl: '/api/__clerk',
      }),
    ).toThrow(/`proxyUrl` must be an absolute URL/);

    expect(() =>
      getClerkInstance({
        publishableKey: 'pk_test_123',
        proxyUrl: () => '/api/__clerk',
      }),
    ).toThrow(/`proxyUrl` must be a string/);
  });

  test('preserves tokenCache method context for class instances', async () => {
    class InstanceTokenCache implements TokenCache {
      private readonly tokens = new Map<string, string>();

      getToken(key: string) {
        return Promise.resolve(this.tokens.get(key) ?? null);
      }

      saveToken(key: string, token: string) {
        this.tokens.set(key, token);
        return Promise.resolve();
      }
    }

    const tokenCache = new InstanceTokenCache();
    await tokenCache.saveToken(CLERK_CLIENT_JWT_KEY, 'cached-token');

    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
    const clerk = getClerkInstance({
      publishableKey: 'pk_test_123',
      tokenCache,
    }) as unknown as MockClerk;

    const beforeRequest = clerk.__internal_onBeforeRequest.mock.calls[0][0];
    const requestInit = {
      headers: new Headers(),
      url: new URL('https://clerk.example.com/v1/client'),
    };
    await beforeRequest(requestInit);

    expect(requestInit.headers.get('authorization')).toBe('cached-token');

    const afterResponse = clerk.__internal_onAfterResponse.mock.calls[0][0];
    await afterResponse(requestInit, {
      headers: new Headers({ authorization: 'fresh-token' }),
      payload: null,
    });

    await expect(tokenCache.getToken(CLERK_CLIENT_JWT_KEY)).resolves.toBe('fresh-token');
  });

  test('identifies the app without changing the API version', async () => {
    const { beforeRequest, requestInit } = await setUpBeforeRequest({
      getToken: vi.fn().mockResolvedValue(null),
      saveToken: vi.fn(),
    });
    requestInit.url.searchParams.set('__clerk_api_version', '2026-08-20');

    await beforeRequest(requestInit);

    expect(requestInit.url.searchParams.getAll('__clerk_api_version')).toEqual(['2026-08-20']);
    expect(requestInit.headers.get('x-bundle-id')).toBe('com.example.app');
    expect(requestInit.headers.get('x-app-version')).toBe('4.8.4');
  });

  test('waits until the app is active and retries when the token cache read fails in the background', async () => {
    setAppState('background');
    const getToken = vi
      .fn<TokenCache['getToken']>()
      .mockRejectedValueOnce(new Error('User interaction is not allowed.'))
      .mockResolvedValueOnce('cached-token');
    const { beforeRequest, requestInit } = await setUpBeforeRequest({ getToken, saveToken: vi.fn() });

    let settled = false;
    const pending = beforeRequest(requestInit).finally(() => {
      settled = true;
    });
    await vi.waitFor(() => expect(mocks.appStateListeners.size).toBe(1));
    setAppState('inactive');
    await Promise.resolve();
    expect(settled).toBe(false);
    expect(getToken).toHaveBeenCalledTimes(1);

    setAppState('active');
    await pending;

    expect(getToken).toHaveBeenCalledTimes(2);
    expect(requestInit.headers.get('authorization')).toBe('cached-token');
    expect(mocks.appStateListeners.size).toBe(0);
  });

  test('retries immediately when the token cache read fails while the app is active', async () => {
    const getToken = vi
      .fn<TokenCache['getToken']>()
      .mockRejectedValueOnce(new Error('Keychain is busy.'))
      .mockResolvedValueOnce('cached-token');
    const { beforeRequest, requestInit } = await setUpBeforeRequest({ getToken, saveToken: vi.fn() });

    await beforeRequest(requestInit);

    expect(getToken).toHaveBeenCalledTimes(2);
    expect(requestInit.headers.get('authorization')).toBe('cached-token');
    expect(mocks.appStateListeners.size).toBe(0);
  });

  test('rejects with the token cache error when the read still fails once the app is active', async () => {
    setAppState('background');
    const readError = new Error('Biometric authentication was cancelled.');
    const getToken = vi.fn<TokenCache['getToken']>(() => Promise.reject(readError));
    const { beforeRequest, requestInit } = await setUpBeforeRequest({ getToken, saveToken: vi.fn() });

    const pending = beforeRequest(requestInit).catch((err: unknown) => err);
    await vi.waitFor(() => expect(mocks.appStateListeners.size).toBe(1));
    setAppState('active');

    await expect(pending).resolves.toBe(readError);
    expect(getToken).toHaveBeenCalledTimes(2);
    expect(requestInit.headers.has('authorization')).toBe(false);
  });

  test('does not wait for the app to become active inside an app extension', async () => {
    setAppState('extension');
    const readError = new Error('Unable to decode the provided data.');
    const getToken = vi.fn<TokenCache['getToken']>(() => Promise.reject(readError));
    const { beforeRequest, requestInit } = await setUpBeforeRequest({ getToken, saveToken: vi.fn() });

    await expect(beforeRequest(requestInit)).rejects.toBe(readError);
    expect(getToken).toHaveBeenCalledTimes(2);
    expect(mocks.appStateListeners.size).toBe(0);
  });

  test('retries with the latest tokenCache when it changes while waiting for the app to become active', async () => {
    setAppState('background');
    const { beforeRequest, getClerkInstance, requestInit } = await setUpBeforeRequest({
      getToken: () => Promise.reject(new Error('User interaction is not allowed.')),
      saveToken: vi.fn(),
    });

    const pending = beforeRequest(requestInit);
    await vi.waitFor(() => expect(mocks.appStateListeners.size).toBe(1));
    getClerkInstance({
      publishableKey: 'pk_test_123',
      tokenCache: { getToken: () => Promise.resolve('latest-token'), saveToken: vi.fn() },
    });
    setAppState('active');
    await pending;

    expect(requestInit.headers.get('authorization')).toBe('latest-token');
  });

  test('uses the latest explicit tokenCache for request authorization when the singleton is reused', async () => {
    const initialTokenCache: TokenCache = {
      getToken: vi.fn(() => Promise.resolve(null)),
      saveToken: vi.fn(() => Promise.resolve()),
    };
    const latestTokenCache: TokenCache = {
      getToken: vi.fn(() => Promise.resolve('cached-token')),
      saveToken: vi.fn(() => Promise.resolve()),
    };

    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
    const clerk = getClerkInstance({
      publishableKey: 'pk_test_123',
      tokenCache: initialTokenCache,
    }) as unknown as MockClerk;

    getClerkInstance({
      publishableKey: 'pk_test_123',
      tokenCache: latestTokenCache,
    });
    getClerkInstance();

    const beforeRequest = clerk.__internal_onBeforeRequest.mock.calls[0][0];
    const requestInit = {
      headers: new Headers(),
      url: new URL('https://clerk.example.com/v1/client'),
    };
    await beforeRequest(requestInit);

    expect(requestInit.headers.get('authorization')).toBe('cached-token');
  });

  test('preserves the latest tokenCache when the singleton is reused without one', async () => {
    const initialTokenCache: TokenCache = {
      getToken: vi.fn(() => Promise.resolve(null)),
      saveToken: vi.fn(() => Promise.resolve()),
    };
    const latestTokenCache: TokenCache = {
      getToken: vi.fn(() => Promise.resolve('cached-token')),
      saveToken: vi.fn(() => Promise.resolve()),
    };

    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
    const clerk = getClerkInstance({
      publishableKey: 'pk_test_123',
      tokenCache: initialTokenCache,
    }) as unknown as MockClerk;

    getClerkInstance({
      publishableKey: 'pk_test_123',
      tokenCache: latestTokenCache,
    });
    getClerkInstance({ publishableKey: 'pk_test_123' });

    const beforeRequest = clerk.__internal_onBeforeRequest.mock.calls[0][0];
    const requestInit = {
      headers: new Headers(),
      url: new URL('https://clerk.example.com/v1/client'),
    };
    await beforeRequest(requestInit);

    expect(requestInit.headers.get('authorization')).toBe('cached-token');
  });

  test('uses the latest explicit tokenCache for response authorization when the singleton is reused', async () => {
    const initialTokenCache: TokenCache = {
      getToken: vi.fn(() => Promise.resolve(null)),
      saveToken: vi.fn(() => Promise.resolve()),
    };
    const latestTokenCache: TokenCache = {
      getToken: vi.fn(() => Promise.resolve(null)),
      saveToken: vi.fn(() => Promise.resolve()),
    };

    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
    const clerk = getClerkInstance({
      publishableKey: 'pk_test_123',
      tokenCache: initialTokenCache,
    }) as unknown as MockClerk;

    getClerkInstance({
      publishableKey: 'pk_test_123',
      tokenCache: latestTokenCache,
    });

    const afterResponse = clerk.__internal_onAfterResponse.mock.calls[0][0];
    await afterResponse(
      {
        headers: new Headers(),
        url: new URL('https://clerk.example.com/v1/client'),
      },
      {
        headers: new Headers({ authorization: 'fresh-token' }),
        payload: null,
      },
    );

    expect(initialTokenCache.saveToken).not.toHaveBeenCalled();
    expect(latestTokenCache.saveToken).toHaveBeenCalledWith(CLERK_CLIENT_JWT_KEY, 'fresh-token');
  });

  test('writes a rotated client token against the token each request was sent with', async () => {
    const tokenCache = {
      getToken: vi.fn().mockResolvedValueOnce('token-a').mockResolvedValueOnce('token-b'),
      saveToken: vi.fn(() => Promise.resolve()),
      saveClientToken: vi.fn(() => Promise.resolve()),
    };

    const createClerkInstance = await loadCreateClerkInstance();
    const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
    const clerk = getClerkInstance({ publishableKey: 'pk_test_123', tokenCache }) as unknown as MockClerk;

    const beforeRequest = clerk.__internal_onBeforeRequest.mock.calls[0][0];
    const afterResponse = clerk.__internal_onAfterResponse.mock.calls[0][0];
    const firstRequest = { headers: new Headers(), url: new URL('https://clerk.example.com/v1/client') };
    const secondRequest = { headers: new Headers(), url: new URL('https://clerk.example.com/v1/me') };
    await beforeRequest(firstRequest);
    await beforeRequest(secondRequest);
    await afterResponse(secondRequest, { headers: new Headers({ authorization: 'token-c' }), payload: null });
    await afterResponse(firstRequest, { headers: new Headers({ authorization: 'token-d' }), payload: null });

    expect(tokenCache.saveClientToken.mock.calls).toEqual([
      ['token-c', 'token-b'],
      ['token-d', 'token-a'],
    ]);
    expect(tokenCache.saveToken).not.toHaveBeenCalled();
  });

  describe('device binding', () => {
    const fetchAttempt = () => ({
      url: new URL('https://clerk.example.com/v1/client'),
      method: 'GET' as const,
      headers: new Headers(),
      attempt: 0,
    });

    const deviceBinding = () => ({
      beforeFetch: vi.fn(() => Promise.resolve()),
      onFetchResponse: vi.fn(() => Promise.resolve(true)),
    });

    test('runs the binding on every fetch attempt', async () => {
      const binding = deviceBinding();
      const tokenCache = {
        getToken: vi.fn().mockResolvedValue('bound-token'),
        saveToken: vi.fn(() => Promise.resolve()),
      };
      const createClerkInstance = await loadCreateClerkInstance();
      const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
      const clerk = getClerkInstance({
        publishableKey: 'pk_test_123',
        tokenCache,
        __internal_deviceBinding: binding,
      }) as unknown as MockClerk;

      const beforeRequest = clerk.__internal_onBeforeRequest.mock.calls[0][0];
      const beforeFetch = clerk.__internal_onBeforeFetch.mock.calls[0][0];
      const onFetchResponse = clerk.__internal_onFetchResponse.mock.calls[0][0];
      const request = { headers: new Headers(), url: new URL('https://clerk.example.com/v1/client') };
      const attempt = fetchAttempt();
      const rejected = new Response('{}', { status: 401 });

      await beforeRequest(request);
      await beforeFetch(attempt, request);
      const refetch = await onFetchResponse(attempt, rejected, request);

      expect(binding.beforeFetch).toHaveBeenCalledWith(attempt);
      expect(binding.onFetchResponse).toHaveBeenCalledWith(attempt, rejected);
      expect(refetch).toBe(true);
    });

    test('changes no request without a binding', async () => {
      const createClerkInstance = await loadCreateClerkInstance();
      const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
      const clerk = getClerkInstance({ publishableKey: 'pk_test_123' }) as unknown as MockClerk;
      const attempt = fetchAttempt();

      await clerk.__internal_onBeforeFetch.mock.calls[0][0](attempt, {});
      const refetch = await clerk.__internal_onFetchResponse.mock.calls[0][0](attempt, new Response('{}'), {});

      expect([...attempt.headers.keys()]).toEqual([]);
      expect(refetch).toBe(false);
    });

    test('registers neither fetch attempt hook unless clerk-js has both', async () => {
      class ClerkWithoutFetchResponseHook extends MockClerk {
        __internal_onFetchResponse = undefined as unknown as MockClerk['__internal_onFetchResponse'];
      }
      const createClerkInstance = await loadCreateClerkInstance();
      const getClerkInstance = createClerkInstance(ClerkWithoutFetchResponseHook as unknown as typeof Clerk);
      const clerk = getClerkInstance({
        publishableKey: 'pk_test_123',
        __internal_deviceBinding: deviceBinding(),
      }) as unknown as MockClerk;

      expect(clerk.__internal_onBeforeFetch).not.toHaveBeenCalled();
    });

    test('uses the binding of the latest provider render', async () => {
      const first = deviceBinding();
      const latest = deviceBinding();
      const createClerkInstance = await loadCreateClerkInstance();
      const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
      const clerk = getClerkInstance({
        publishableKey: 'pk_test_123',
        __internal_deviceBinding: first,
      }) as unknown as MockClerk;
      getClerkInstance({ publishableKey: 'pk_test_123', __internal_deviceBinding: latest });

      await clerk.__internal_onBeforeFetch.mock.calls[0][0](fetchAttempt(), {});

      expect(first.beforeFetch).not.toHaveBeenCalled();
      expect(latest.beforeFetch).toHaveBeenCalled();
    });
  });

  describe('client token rejected for device binding', () => {
    const rejection = (code: string, status = 401) => ({
      status,
      headers: new Headers(),
      payload: { errors: [{ code }] },
    });

    const cacheWith = (clientToken: string) => {
      const stored: Record<string, string | undefined> = { [CLERK_CLIENT_JWT_KEY]: clientToken };
      return {
        stored,
        tokenCache: {
          getToken: vi.fn((key: string) => Promise.resolve(stored[key] ?? null)),
          saveToken: vi.fn((key: string, token: string) => {
            stored[key] = token;
            return Promise.resolve();
          }),
        },
      };
    };

    const sendRequest = async (tokenCache: TokenCache, response: ReturnType<typeof rejection>) => {
      const createClerkInstance = await loadCreateClerkInstance();
      const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
      const clerk = getClerkInstance({ publishableKey: 'pk_test_123', tokenCache }) as unknown as MockClerk;
      const request = { headers: new Headers(), url: new URL('https://clerk.example.com/v1/client') };
      await clerk.__internal_onBeforeRequest.mock.calls[0][0](request);
      return {
        clerk,
        request,
        afterResponse: () => clerk.__internal_onAfterResponse.mock.calls[0][0](request, response),
      };
    };

    test.each(['device_binding_proof_missing', 'device_binding_key_mismatch'])(
      'drops the token the request sent after %s, without a device binding',
      async code => {
        const { stored, tokenCache } = cacheWith('bound-token');
        const { afterResponse } = await sendRequest(tokenCache, rejection(code));

        await afterResponse();

        expect(tokenCache.saveToken).toHaveBeenCalledWith(CLERK_CLIENT_JWT_KEY, '');
        expect(stored[CLERK_CLIENT_JWT_KEY]).toBe('');
      },
    );

    test('sends the next request without the dropped token', async () => {
      const { tokenCache } = cacheWith('bound-token');
      const { clerk, afterResponse } = await sendRequest(tokenCache, rejection('device_binding_proof_missing'));
      await afterResponse();
      const next = { headers: new Headers(), url: new URL('https://clerk.example.com/v1/client') };

      await clerk.__internal_onBeforeRequest.mock.calls[0][0](next);

      expect(next.headers.get('authorization')).toBe('');
    });

    test('keeps a token that rotated while the rejected request was in flight', async () => {
      const { stored, tokenCache } = cacheWith('bound-token');
      const { afterResponse } = await sendRequest(tokenCache, rejection('device_binding_proof_missing'));
      stored[CLERK_CLIENT_JWT_KEY] = 'rotated-token';

      await afterResponse();

      expect(stored[CLERK_CLIENT_JWT_KEY]).toBe('rotated-token');
    });

    test('keeps the token after any other response', async () => {
      for (const response of [
        rejection('device_binding_proof_missing', 503),
        rejection('device_binding_proof_invalid'),
        rejection('authentication_invalid'),
      ]) {
        const { stored, tokenCache } = cacheWith('bound-token');
        const { afterResponse } = await sendRequest(tokenCache, response);

        await afterResponse();

        expect(stored[CLERK_CLIENT_JWT_KEY]).toBe('bound-token');
      }
    });

    test('lets a client token cache drop the token itself', async () => {
      const { tokenCache } = cacheWith('bound-token');
      const clientTokenCache = {
        ...tokenCache,
        saveClientToken: vi.fn(() => Promise.resolve()),
        dropClientToken: vi.fn(() => Promise.resolve()),
      };
      const { afterResponse } = await sendRequest(clientTokenCache, rejection('device_binding_key_mismatch'));

      await afterResponse();

      expect(clientTokenCache.dropClientToken).toHaveBeenCalledWith('bound-token');
      expect(tokenCache.saveToken).not.toHaveBeenCalled();
    });
  });

  describe('initial resource recovery', () => {
    const setupUnavailableResources = async () => {
      const createClerkInstance = await loadCreateClerkInstance();
      const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
      const clerk = getClerkInstance({
        publishableKey: 'pk_test_123',
        __experimental_resourceCache: createUnavailableResourceCache,
      }) as unknown as MockClerk;

      return { clerk, getClerkInstance };
    };

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    test('keeps one FAPI recovery attempt active across repeated cache misses', async () => {
      mocks.requestInitialResources.mockImplementation(() => new Promise(() => {}));

      const { clerk } = await setupUnavailableResources();

      const cachedResources = await Promise.all([
        clerk.__internal_getCachedResources?.(),
        clerk.__internal_getCachedResources?.(),
      ]);

      expect(cachedResources).toEqual([
        { client: expect.any(Object), environment: expect.any(Object) },
        { client: expect.any(Object), environment: expect.any(Object) },
      ]);

      await vi.advanceTimersByTimeAsync(3_000);

      expect(mocks.requestInitialResources).toHaveBeenCalledTimes(1);
    });

    test('does not retry a failed recovery after the instance is replaced', async () => {
      mocks.requestInitialResources.mockRejectedValue(
        new ClerkRuntimeError('FAPI unavailable', { code: 'network_error' }),
      );

      const { clerk, getClerkInstance } = await setupUnavailableResources();

      await clerk.__internal_getCachedResources?.();
      await vi.advanceTimersByTimeAsync(3_000);
      expect(mocks.requestInitialResources).toHaveBeenCalledTimes(1);

      getClerkInstance({ publishableKey: 'pk_test_second' });
      await vi.advanceTimersByTimeAsync(30_000);

      expect(mocks.requestInitialResources).toHaveBeenCalledTimes(1);
    });

    test('does not start another FAPI recovery while one is still pending', async () => {
      mocks.requestInitialResources.mockImplementation(() => new Promise(() => {}));

      const { clerk } = await setupUnavailableResources();

      await clerk.__internal_getCachedResources?.();
      await vi.advanceTimersByTimeAsync(3_000);
      await clerk.__internal_getCachedResources?.();
      await vi.advanceTimersByTimeAsync(3_000);

      expect(mocks.requestInitialResources).toHaveBeenCalledTimes(1);
    });

    test('backs off failed FAPI recovery attempts without waiting more than 30 seconds', async () => {
      mocks.requestInitialResources.mockRejectedValue(
        new ClerkRuntimeError('FAPI unavailable', { code: 'network_error' }),
      );

      const { clerk } = await setupUnavailableResources();

      await clerk.__internal_getCachedResources?.();
      await vi.advanceTimersByTimeAsync(3_000);
      expect(mocks.requestInitialResources).toHaveBeenCalledTimes(1);

      const retryDelays = [2_000, 4_000, 8_000, 16_000, 30_000, 30_000];
      for (const [index, retryDelay] of retryDelays.entries()) {
        await vi.advanceTimersByTimeAsync(retryDelay);
        expect(mocks.requestInitialResources).toHaveBeenCalledTimes(index + 2);
      }
    });

    test('keeps a cached environment when the client cache is empty', async () => {
      mocks.requestInitialResources.mockImplementation(() => new Promise(() => {}));

      const cachedEnvironment = {
        object: 'environment',
        id: 'env_cached',
        auth_config: { object: 'auth_config', id: 'aac_cached', session_minter: true },
      };

      const createClerkInstance = await loadCreateClerkInstance();
      const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
      const clerk = getClerkInstance({
        publishableKey: 'pk_test_123',
        __experimental_resourceCache: createResourceCacheStub({ environment: cachedEnvironment }),
      }) as unknown as MockClerk;

      const resources = await clerk.__internal_getCachedResources?.();

      expect(resources?.environment).toEqual(cachedEnvironment);
      expect(resources?.client).toMatchObject({ id: DUMMY_CLERK_CLIENT_RESOURCE.id });

      // The client is still missing, so recovery is still scheduled.
      await vi.advanceTimersByTimeAsync(3_000);
      expect(mocks.requestInitialResources).toHaveBeenCalledTimes(1);
    });

    test('treats a persisted dummy client as missing', async () => {
      mocks.requestInitialResources.mockImplementation(() => new Promise(() => {}));

      const cachedEnvironment = {
        object: 'environment',
        id: 'env_cached',
        auth_config: { object: 'auth_config', id: 'aac_cached', session_minter: true },
      };

      const createClerkInstance = await loadCreateClerkInstance();
      const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
      const clerk = getClerkInstance({
        publishableKey: 'pk_test_123',
        __experimental_resourceCache: createResourceCacheStub({
          environment: cachedEnvironment,
          client: DUMMY_CLERK_CLIENT_RESOURCE,
        }),
      }) as unknown as MockClerk;

      const resources = await clerk.__internal_getCachedResources?.();

      expect(resources?.environment).toEqual(cachedEnvironment);
      expect(resources?.client).toMatchObject({ id: DUMMY_CLERK_CLIENT_RESOURCE.id });

      await vi.advanceTimersByTimeAsync(3_000);
      expect(mocks.requestInitialResources).toHaveBeenCalledTimes(1);
    });

    test('does not persist the dummy client snapshot but still clears the cached session JWT', async () => {
      const set = vi.fn(() => Promise.resolve());

      const createClerkInstance = await loadCreateClerkInstance();
      const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
      const clerk = getClerkInstance({
        publishableKey: 'pk_test_123',
        __experimental_resourceCache: createResourceCacheStub({ set }),
      }) as unknown as MockClerk;

      const listener = clerk.addListener.mock.calls[0]?.[0] as (payload: { client: unknown }) => void;
      expect(listener).toBeTypeOf('function');

      listener({ client: { id: DUMMY_CLERK_CLIENT_RESOURCE.id, lastActiveSessionId: null } });
      expect(set).not.toHaveBeenCalledWith(expect.stringContaining('__clerk_cache_client'), expect.any(String));
      // A sessionless emission, dummy or not, still wipes the offline JWT fallback.
      expect(set).toHaveBeenCalledWith(expect.stringContaining('__clerk_cache_session_jwt'), '');

      listener({
        client: {
          id: 'client_real',
          lastActiveSessionId: null,
          signedInSessions: [],
          __internal_toSnapshot: () => ({ id: 'client_real' }),
        },
      });
      expect(set).toHaveBeenCalledWith(expect.stringContaining('__clerk_cache_client'), expect.any(String));
    });

    test('does not persist the dummy environment snapshot', async () => {
      const set = vi.fn(() => Promise.resolve());

      const createClerkInstance = await loadCreateClerkInstance();
      const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
      const clerk = getClerkInstance({
        publishableKey: 'pk_test_123',
        __experimental_resourceCache: createResourceCacheStub({ set }),
      }) as unknown as MockClerk;

      (clerk as unknown as { __internal_environment: unknown }).__internal_environment = {
        displayConfig: { id: DUMMY_CLERK_ENVIRONMENT_RESOURCE.display_config.id },
        __internal_toSnapshot: () => ({
          object: 'environment',
          id: '',
          display_config: { id: DUMMY_CLERK_ENVIRONMENT_RESOURCE.display_config.id },
        }),
      };

      const listener = clerk.addListener.mock.calls[0]?.[0] as (payload: { client: unknown }) => void;
      listener({ client: null });
      expect(set).not.toHaveBeenCalledWith(expect.stringContaining('__clerk_cache_environment'), expect.any(String));

      (clerk as unknown as { __internal_environment: unknown }).__internal_environment = {
        displayConfig: { id: 'display_config_real' },
        __internal_toSnapshot: () => ({
          object: 'environment',
          id: 'env_real',
          display_config: { id: 'display_config_real' },
        }),
      };
      listener({ client: null });
      expect(set).toHaveBeenCalledWith(expect.stringContaining('__clerk_cache_environment'), expect.any(String));
    });

    test('treats a persisted dummy environment as missing', async () => {
      mocks.requestInitialResources.mockImplementation(() => new Promise(() => {}));

      const cachedClient = { object: 'client', id: 'client_cached', sessions: [] };
      const dummyEnvironmentSnapshot = {
        object: 'environment',
        id: '',
        display_config: { id: DUMMY_CLERK_ENVIRONMENT_RESOURCE.display_config.id },
      };

      const createClerkInstance = await loadCreateClerkInstance();
      const getClerkInstance = createClerkInstance(MockClerk as unknown as typeof Clerk);
      const clerk = getClerkInstance({
        publishableKey: 'pk_test_123',
        __experimental_resourceCache: createResourceCacheStub({
          environment: dummyEnvironmentSnapshot,
          client: cachedClient,
        }),
      }) as unknown as MockClerk;

      const resources = await clerk.__internal_getCachedResources?.();

      expect(resources?.client).toEqual(cachedClient);
      expect(resources?.environment).toMatchObject({
        auth_config: { session_minter: false },
      });

      await vi.advanceTimersByTimeAsync(3_000);
      expect(mocks.requestInitialResources).toHaveBeenCalledTimes(1);
    });

    test('stops recovering after the initial resources load', async () => {
      mocks.requestInitialResources.mockResolvedValue(undefined);

      const { clerk } = await setupUnavailableResources();

      await clerk.__internal_getCachedResources?.();
      await vi.advanceTimersByTimeAsync(3_000);
      expect(mocks.requestInitialResources).toHaveBeenCalledTimes(1);

      await clerk.__internal_getCachedResources?.();
      await vi.advanceTimersByTimeAsync(30_000);

      expect(mocks.requestInitialResources).toHaveBeenCalledTimes(1);
    });
  });
});
