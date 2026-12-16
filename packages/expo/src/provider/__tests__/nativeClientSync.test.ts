import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { TokenCache } from '../../cache/types';
import { CLERK_CLIENT_JWT_KEY } from '../../constants';
import type { ClerkExpoNativeModule } from '../../utils/native-module';

const mocks = vi.hoisted(() => {
  const listeners = new Set<(state: string) => void>();
  return {
    listeners,
    appState: {
      currentState: 'active' as string,
      addEventListener: (_event: string, listener: (state: string) => void) => {
        listeners.add(listener);
        return { remove: () => listeners.delete(listener) };
      },
    },
  };
});

vi.mock('react-native', () => ({ AppState: mocks.appState, Platform: { OS: 'ios' } }));

function nativeModule(): ClerkExpoNativeModule {
  return {
    configureNative: vi.fn().mockResolvedValue(undefined),
    getDeviceToken: vi.fn().mockResolvedValue('native-token'),
    setDeviceToken: vi.fn().mockResolvedValue(true),
    refreshClient: vi.fn().mockResolvedValue(undefined),
  };
}

function userTokenCache(getToken: TokenCache['getToken']): TokenCache {
  return { getToken, saveToken: vi.fn().mockResolvedValue(undefined) };
}

function storedTokenCache(clientToken: string): TokenCache {
  const stored: Record<string, string> = { [CLERK_CLIENT_JWT_KEY]: clientToken };
  return {
    getToken: key => Promise.resolve(stored[key] ?? null),
    saveToken: (key, token) => {
      stored[key] = token;
      return Promise.resolve();
    },
  };
}

function clientToken(clientId: string, rotation: number): string {
  const payload = Buffer.from(JSON.stringify({ id: clientId, rotating_token: `rotation_${rotation}` })).toString(
    'base64url',
  );
  return `header.${payload}.signature`;
}

function nativeWithStoredToken(initial: string): ClerkExpoNativeModule {
  const native = nativeModule();
  let nativeToken: string | null = initial;
  vi.mocked(native.getDeviceToken).mockImplementation(() => Promise.resolve(nativeToken));
  vi.mocked(native.setDeviceToken).mockImplementation((token, expected) => {
    const didSet = nativeToken === expected;
    if (didSet) {
      nativeToken = token;
    }
    return Promise.resolve(didSet);
  });
  return native;
}

async function loadEngine() {
  const { createNativeClientSync } = await import('../nativeClientSync');
  return createNativeClientSync;
}

describe('createNativeClientSync', () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.appState.currentState = 'active';
    mocks.listeners.clear();
  });

  test('tells native whether to show its update screen before configuring it', async () => {
    const createNativeClientSync = await loadEngine();
    const native = { ...nativeModule(), setUpdateRequiredViewEnabled: vi.fn().mockResolvedValue(undefined) };
    const cache = userTokenCache(vi.fn().mockResolvedValue(null));

    await createNativeClientSync(
      native,
      'pk_test_123',
      null,
      () => cache,
      () => false,
    ).tokenCache.getToken(CLERK_CLIENT_JWT_KEY);

    expect(native.setUpdateRequiredViewEnabled).toHaveBeenCalledWith(false);
    expect(vi.mocked(native.setUpdateRequiredViewEnabled).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(native.configureNative).mock.invocationCallOrder[0],
    );
  });

  test('leaves the native update screen on unless told otherwise', async () => {
    const createNativeClientSync = await loadEngine();
    const native = { ...nativeModule(), setUpdateRequiredViewEnabled: vi.fn().mockResolvedValue(undefined) };
    const cache = userTokenCache(vi.fn().mockResolvedValue(null));

    await createNativeClientSync(native, 'pk_test_123', null, () => cache).tokenCache.getToken(CLERK_CLIENT_JWT_KEY);

    expect(native.setUpdateRequiredViewEnabled).toHaveBeenCalledWith(true);
  });

  test('still configures native when setting its update screen fails', async () => {
    const createNativeClientSync = await loadEngine();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const native = {
      ...nativeModule(),
      setUpdateRequiredViewEnabled: vi.fn().mockRejectedValue(new Error('not available')),
    };
    const cache = userTokenCache(vi.fn().mockResolvedValue(null));

    await createNativeClientSync(
      native,
      'pk_test_123',
      null,
      () => cache,
      () => false,
    ).tokenCache.getToken(CLERK_CLIENT_JWT_KEY);

    expect(native.configureNative).toHaveBeenCalledWith('pk_test_123', null, null);
  });

  test('configures native again when the proxy URL changes', async () => {
    const createNativeClientSync = await loadEngine();
    const native = nativeModule();
    const cache = userTokenCache(vi.fn().mockResolvedValue(null));

    await createNativeClientSync(native, 'pk_test_123', null, () => cache).tokenCache.getToken(CLERK_CLIENT_JWT_KEY);
    await createNativeClientSync(native, 'pk_test_123', 'https://example.com/__clerk', () => cache).tokenCache.getToken(
      CLERK_CLIENT_JWT_KEY,
    );

    expect(native.configureNative).toHaveBeenNthCalledWith(1, 'pk_test_123', null, null);
    expect(native.configureNative).toHaveBeenNthCalledWith(2, 'pk_test_123', null, 'https://example.com/__clerk');
  });

  test('retries a configure that rejects once', async () => {
    const createNativeClientSync = await loadEngine();
    const native = nativeModule();
    vi.mocked(native.configureNative).mockRejectedValueOnce(new Error('keystore busy'));
    const cache = userTokenCache(vi.fn().mockResolvedValue('seed-token'));

    const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);

    await expect(sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY)).resolves.toBe('native-token');
    expect(native.configureNative).toHaveBeenCalledTimes(2);
  });

  test('uses the app token cache while a slow configure is pending and the native token once it finishes', async () => {
    vi.useFakeTimers();
    try {
      const createNativeClientSync = await loadEngine();
      const native = nativeModule();
      let finishConfigure!: () => void;
      vi.mocked(native.configureNative).mockReturnValue(new Promise<void>(resolve => (finishConfigure = resolve)));
      const cache = userTokenCache(vi.fn().mockResolvedValue('seed-token'));

      const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
      const duringStartup = sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY);
      await vi.advanceTimersByTimeAsync(3_000);

      await expect(duringStartup).resolves.toBe('seed-token');
      expect(native.getDeviceToken).not.toHaveBeenCalled();

      finishConfigure();
      await vi.advanceTimersByTimeAsync(0);
      await expect(sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY)).resolves.toBe('native-token');
      expect(native.configureNative).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('hands native a token rotated while a slow configure was pending', async () => {
    vi.useFakeTimers();
    try {
      const createNativeClientSync = await loadEngine();
      const native = nativeModule();
      let nativeToken: string | null = null;
      let finishConfigure!: () => void;
      vi.mocked(native.configureNative).mockImplementation(
        (_publishableKey, seed) =>
          new Promise<void>(resolve => {
            finishConfigure = () => {
              nativeToken ??= seed;
              resolve();
            };
          }),
      );
      vi.mocked(native.getDeviceToken).mockImplementation(() => Promise.resolve(nativeToken));
      vi.mocked(native.setDeviceToken).mockImplementation((token, expected) => {
        const didSet = nativeToken === expected;
        if (didSet) {
          nativeToken = token;
        }
        return Promise.resolve(didSet);
      });
      const cache = storedTokenCache('seed-token');

      const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
      const duringStartup = sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY);
      await vi.advanceTimersByTimeAsync(3_000);
      await expect(duringStartup).resolves.toBe('seed-token');
      await sync.tokenCache.saveClientToken('signed-in-token', 'seed-token');

      finishConfigure();
      await vi.advanceTimersByTimeAsync(0);

      await expect(sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY)).resolves.toBe('signed-in-token');
      expect(native.setDeviceToken).toHaveBeenCalledWith('signed-in-token', 'seed-token');
      expect(native.refreshClient).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('keeps the native token when native already had its own during a slow configure', async () => {
    vi.useFakeTimers();
    try {
      const createNativeClientSync = await loadEngine();
      const native = nativeModule();
      let finishConfigure!: () => void;
      vi.mocked(native.configureNative).mockReturnValue(new Promise<void>(resolve => (finishConfigure = resolve)));
      vi.mocked(native.setDeviceToken).mockResolvedValue(false);
      const cache = storedTokenCache('seed-token');

      const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
      void sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY);
      await vi.advanceTimersByTimeAsync(3_000);
      await sync.tokenCache.saveClientToken('signed-in-token', 'seed-token');

      finishConfigure();
      await vi.advanceTimersByTimeAsync(0);

      await expect(sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY)).resolves.toBe('native-token');
      expect(native.refreshClient).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  test('waits for the app to become active and reads the seed again when the first read fails', async () => {
    const createNativeClientSync = await loadEngine();
    const native = nativeModule();
    const getToken = vi
      .fn<TokenCache['getToken']>()
      .mockRejectedValueOnce(new Error('keychain locked'))
      .mockResolvedValue('seed-token');
    mocks.appState.currentState = 'background';

    const sync = createNativeClientSync(native, 'pk_test_123', null, () => userTokenCache(getToken));
    const read = sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY);

    await vi.waitFor(() => expect(mocks.listeners.size).toBe(1));
    expect(native.configureNative).not.toHaveBeenCalled();

    mocks.appState.currentState = 'active';
    mocks.listeners.forEach(listener => listener('active'));

    await expect(read).resolves.toBe('native-token');
    expect(getToken).toHaveBeenCalledTimes(2);
    expect(native.configureNative).toHaveBeenCalledWith('pk_test_123', 'seed-token', null);
  });

  test('keeps the rotated token when a late response mints another client from the old token', async () => {
    const createNativeClientSync = await loadEngine();
    const beforeSignIn = clientToken('client_signed_in', 1);
    const afterSignIn = clientToken('client_signed_in', 2);
    const native = nativeWithStoredToken(afterSignIn);
    const cache = storedTokenCache(beforeSignIn);

    const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
    await sync.tokenCache.saveClientToken(clientToken('client_minted', 1), beforeSignIn);

    await expect(sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY)).resolves.toBe(afterSignIn);
  });

  test('keeps a newer native token for the same client', async () => {
    const createNativeClientSync = await loadEngine();
    const newer = clientToken('client_signed_in', 3);
    const native = nativeWithStoredToken(newer);
    const cache = storedTokenCache(clientToken('client_signed_in', 1));

    const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
    await sync.tokenCache.saveClientToken(clientToken('client_signed_in', 2), clientToken('client_signed_in', 1));

    await expect(sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY)).resolves.toBe(newer);
    expect(native.setDeviceToken).toHaveBeenCalledTimes(1);
  });

  test('keeps a native token that is not a client JWT', async () => {
    const createNativeClientSync = await loadEngine();
    const native = nativeWithStoredToken('other-native-token');
    const cache = storedTokenCache(clientToken('client_signed_in', 1));

    const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
    await sync.tokenCache.saveClientToken(clientToken('client_signed_in', 2), clientToken('client_signed_in', 1));

    await expect(sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY)).resolves.toBe('other-native-token');
    expect(native.setDeviceToken).toHaveBeenCalledTimes(1);
  });
});

describe('device binding', () => {
  const bound = (rotation: number) =>
    `header.${Buffer.from(JSON.stringify({ id: 'client_bound', rotating_token: `r${rotation}`, cnf: { jkt: 'thumbprint' } })).toString('base64url')}.signature`;

  function signingNative(initial: string | null): ClerkExpoNativeModule {
    const native = initial === null ? nativeModule() : nativeWithStoredToken(initial);
    return {
      ...native,
      setHostSignsRequests: vi.fn().mockResolvedValue(undefined),
      createDpopProof: vi.fn().mockResolvedValue('proof'),
      recordServerDate: vi.fn(),
    };
  }

  function cacheWith(clientToken: string): TokenCache & { clearToken: ReturnType<typeof vi.fn> } {
    const stored: Record<string, string | undefined> = { [CLERK_CLIENT_JWT_KEY]: clientToken };
    return {
      getToken: key => Promise.resolve(stored[key] ?? null),
      saveToken: (key, token) => {
        stored[key] = token;
        return Promise.resolve();
      },
      clearToken: vi.fn((key: string) => {
        stored[key] = undefined;
      }),
    };
  }

  beforeEach(() => {
    vi.resetModules();
    mocks.appState.currentState = 'active';
  });

  test('asks a native module that can sign to bind the client', async () => {
    const createNativeClientSync = await loadEngine();
    const native = signingNative(null);
    const cache = userTokenCache(vi.fn().mockResolvedValue(null));

    const sync = createNativeClientSync(
      native,
      'pk_test_123',
      null,
      () => cache,
      () => true,
      () => true,
    );
    await sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY);

    expect(native.setHostSignsRequests).toHaveBeenCalledWith(true);
    expect(vi.mocked(native.setHostSignsRequests!).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(native.configureNative).mock.invocationCallOrder[0],
    );
    expect(native.configureNative).toHaveBeenCalledWith('pk_test_123', null, null);
    expect(sync.deviceBinding).not.toBeNull();
  });

  test('does not bind the client when clerk-js cannot sign each fetch attempt', async () => {
    const createNativeClientSync = await loadEngine();
    const native = signingNative(null);
    const cache = userTokenCache(vi.fn().mockResolvedValue(null));

    const sync = createNativeClientSync(
      native,
      'pk_test_123',
      null,
      () => cache,
      () => true,
      () => false,
    );
    await sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY);

    expect(native.setHostSignsRequests).not.toHaveBeenCalled();
    expect(native.configureNative).toHaveBeenCalledWith('pk_test_123', null, null);
  });

  test('configures a native module that cannot sign as before, and does not sign', async () => {
    const createNativeClientSync = await loadEngine();
    const native = nativeModule();
    const cache = userTokenCache(vi.fn().mockResolvedValue(null));

    const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
    await sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY);

    expect(native.configureNative).toHaveBeenCalledWith('pk_test_123', null, null);
    expect(sync.deviceBinding).toBeNull();
  });

  test('drops a rejected token from native storage and from the app cache', async () => {
    const createNativeClientSync = await loadEngine();
    const token = bound(1);
    const native = signingNative(token);
    const cache = cacheWith(token);
    const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);

    await sync.tokenCache.dropClientToken(token);

    expect(native.setDeviceToken).toHaveBeenCalledWith(null, token);
    await expect(native.getDeviceToken()).resolves.toBeNull();
    expect(cache.clearToken).toHaveBeenCalledWith(CLERK_CLIENT_JWT_KEY);
  });

  test('keeps a token that rotated while the rejected request was in flight', async () => {
    const createNativeClientSync = await loadEngine();
    const rotated = bound(2);
    const native = signingNative(rotated);
    const cache = cacheWith(rotated);
    const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);

    await sync.tokenCache.dropClientToken(bound(1));

    await expect(native.getDeviceToken()).resolves.toBe(rotated);
    expect(cache.clearToken).not.toHaveBeenCalled();
  });
});
