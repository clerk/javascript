import { beforeEach, describe, expect, test, vi } from 'vitest';

import type { TokenCache } from '../../cache/types';
import { CLERK_CLIENT_JWT_KEY } from '../../constants';
import type { ClerkExpoNativeModule } from '../../utils/native-module';
import type { SyncableClerk } from '../nativeClientSync';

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
    configure: vi.fn().mockResolvedValue(undefined),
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

function clerkWithFailingSignOut(clientId: string): SyncableClerk {
  return {
    client: { id: clientId, signedInSessions: [{ id: 'sess_1' }] },
    session: undefined,
    addListener: () => () => undefined,
    setActive: vi.fn().mockResolvedValue(undefined),
    updateClient: vi.fn(),
    handleUnauthenticated: vi.fn(),
    signOut: vi.fn().mockRejectedValue(new TypeError('Network request failed')),
  } as unknown as SyncableClerk;
}

function clearableTokenCache(clientToken: string) {
  const stored = new Map<string, string>([[CLERK_CLIENT_JWT_KEY, clientToken]]);
  const cache: TokenCache = {
    getToken: key => Promise.resolve(stored.get(key) ?? null),
    saveToken: (key, token) => {
      stored.set(key, token);
      return Promise.resolve();
    },
    clearToken: key => {
      stored.delete(key);
    },
  };
  return { cache, stored };
}

function reverifiableClerk(): SyncableClerk {
  return {
    client: { id: 'client_1', lastActiveSessionId: 'sess_1', signedInSessions: [{ id: 'sess_1' }] },
    session: { id: 'sess_1' },
    addListener: () => () => undefined,
    setActive: vi.fn().mockResolvedValue(undefined),
    updateClient: vi.fn(),
    handleUnauthenticated: vi.fn(),
    __internal_openReverification: vi.fn(),
  } as unknown as SyncableClerk;
}

function openReverification(clerk: SyncableClerk) {
  return new Promise<'verified' | 'cancelled'>(resolve => {
    clerk.__internal_openReverification?.({
      level: 'first_factor',
      afterVerification: () => resolve('verified'),
      afterVerificationCancelled: () => resolve('cancelled'),
    });
  });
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
      vi.mocked(native.configure).mock.invocationCallOrder[0],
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

    expect(native.configure).toHaveBeenCalledWith('pk_test_123', null, null);
  });

  test('configures native again when the proxy URL changes', async () => {
    const createNativeClientSync = await loadEngine();
    const native = nativeModule();
    const cache = userTokenCache(vi.fn().mockResolvedValue(null));

    await createNativeClientSync(native, 'pk_test_123', null, () => cache).tokenCache.getToken(CLERK_CLIENT_JWT_KEY);
    await createNativeClientSync(native, 'pk_test_123', 'https://example.com/__clerk', () => cache).tokenCache.getToken(
      CLERK_CLIENT_JWT_KEY,
    );

    expect(native.configure).toHaveBeenNthCalledWith(1, 'pk_test_123', null, null);
    expect(native.configure).toHaveBeenNthCalledWith(2, 'pk_test_123', null, 'https://example.com/__clerk');
  });

  test('retries a configure that rejects once', async () => {
    const createNativeClientSync = await loadEngine();
    const native = nativeModule();
    vi.mocked(native.configure).mockRejectedValueOnce(new Error('keystore busy'));
    const cache = userTokenCache(vi.fn().mockResolvedValue('seed-token'));

    const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);

    await expect(sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY)).resolves.toBe('native-token');
    expect(native.configure).toHaveBeenCalledTimes(2);
  });

  test('uses the app token cache while a slow configure is pending and the native token once it finishes', async () => {
    vi.useFakeTimers();
    try {
      const createNativeClientSync = await loadEngine();
      const native = nativeModule();
      let finishConfigure!: () => void;
      vi.mocked(native.configure).mockReturnValue(new Promise<void>(resolve => (finishConfigure = resolve)));
      const cache = userTokenCache(vi.fn().mockResolvedValue('seed-token'));

      const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
      const duringStartup = sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY);
      await vi.advanceTimersByTimeAsync(3_000);

      await expect(duringStartup).resolves.toBe('seed-token');
      expect(native.getDeviceToken).not.toHaveBeenCalled();

      finishConfigure();
      await vi.advanceTimersByTimeAsync(0);
      await expect(sync.tokenCache.getToken(CLERK_CLIENT_JWT_KEY)).resolves.toBe('native-token');
      expect(native.configure).toHaveBeenCalledTimes(1);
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
      vi.mocked(native.configure).mockImplementation(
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
      vi.mocked(native.configure).mockReturnValue(new Promise<void>(resolve => (finishConfigure = resolve)));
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
    expect(native.configure).not.toHaveBeenCalled();

    mocks.appState.currentState = 'active';
    mocks.listeners.forEach(listener => listener('active'));

    await expect(read).resolves.toBe('native-token');
    expect(getToken).toHaveBeenCalledTimes(2);
    expect(native.configure).toHaveBeenCalledWith('pk_test_123', 'seed-token', null);
  });

  test('clears the device token when native rotates it during a failed sign-out', async () => {
    const createNativeClientSync = await loadEngine();
    const beforeRotation = clientToken('client_signed_in', 1);
    const native = nativeWithStoredToken(clientToken('client_signed_in', 2));
    vi.mocked(native.getDeviceToken).mockResolvedValueOnce(beforeRotation);
    const clerk = clerkWithFailingSignOut('client_signed_in');

    createNativeClientSync(native, 'pk_test_123', null, () => storedTokenCache(beforeRotation)).attach(clerk);

    await expect(clerk.signOut?.()).rejects.toThrow('Network request failed');
    await expect(native.getDeviceToken()).resolves.toBeNull();
  });

  test('keeps a response that lands while a failed sign-out is clearing the token out of the app token cache', async () => {
    const createNativeClientSync = await loadEngine();
    const signedIn = clientToken('client_signed_in', 1);
    const native = nativeWithStoredToken(signedIn);
    const { cache, stored } = clearableTokenCache(signedIn);
    let finishClear!: () => void;
    cache.clearToken = key => {
      stored.delete(key);
      return new Promise<void>(resolve => (finishClear = resolve));
    };
    const clerk = clerkWithFailingSignOut('client_signed_in');
    const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
    sync.attach(clerk);

    const signOut = clerk.signOut?.();
    await vi.waitFor(() => expect(finishClear).toBeDefined());
    await sync.tokenCache.saveClientToken(signedIn, signedIn);
    finishClear();

    await expect(signOut).rejects.toThrow('Network request failed');
    expect(stored.get(CLERK_CLIENT_JWT_KEY)).toBeUndefined();
  });

  test('keeps a late response out of the app token cache after a failed sign-out when native never configured', async () => {
    const createNativeClientSync = await loadEngine();
    const signedIn = clientToken('client_signed_in', 1);
    const native = nativeModule();
    vi.mocked(native.configure).mockRejectedValue(new Error('native configure failed'));
    const { cache, stored } = clearableTokenCache(signedIn);
    const clerk = clerkWithFailingSignOut('client_signed_in');
    const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
    sync.attach(clerk);

    await expect(clerk.signOut?.()).rejects.toThrow('Network request failed');
    await sync.tokenCache.saveClientToken(clientToken('client_signed_in', 2), signedIn);

    expect(stored.get(CLERK_CLIENT_JWT_KEY)).toBeUndefined();
  });

  test('leaves native alone when it already moved to another client before a failed sign-out', async () => {
    const createNativeClientSync = await loadEngine();
    const otherClient = clientToken('client_other', 1);
    const native = nativeWithStoredToken(otherClient);
    const clerk = clerkWithFailingSignOut('client_signed_in');
    createNativeClientSync(native, 'pk_test_123', null, () => clearableTokenCache(otherClient).cache).attach(clerk);

    await expect(clerk.signOut?.()).rejects.toThrow('Network request failed');

    await expect(native.getDeviceToken()).resolves.toBe(otherClient);
  });

  test('keeps the device token of a client that replaced the signed-out client during a failed sign-out', async () => {
    const createNativeClientSync = await loadEngine();
    const newClient = clientToken('client_new', 1);
    const native = nativeWithStoredToken(newClient);
    const { cache, stored } = clearableTokenCache(newClient);
    const clerk = clerkWithFailingSignOut('client_signed_in');
    vi.mocked(clerk.signOut!).mockImplementation(() => {
      clerk.client = { id: 'client_new', signedInSessions: [{ id: 'sess_new' }] } as SyncableClerk['client'];
      return Promise.reject(new TypeError('Network request failed'));
    });
    createNativeClientSync(native, 'pk_test_123', null, () => cache).attach(clerk);

    await expect(clerk.signOut?.()).rejects.toThrow('Network request failed');

    await expect(native.getDeviceToken()).resolves.toBe(newClient);
    expect(stored.get(CLERK_CLIENT_JWT_KEY)).toBe(newClient);
  });

  test.each([
    ['rejects', () => Promise.reject(new Error('keychain locked'))],
    [
      'throws',
      () => {
        throw new Error('keychain locked');
      },
    ],
  ])('finishes a failed sign-out when clearing the app token cache %s', async (_, clearToken) => {
    const createNativeClientSync = await loadEngine();
    const signedIn = clientToken('client_signed_in', 1);
    const native = nativeWithStoredToken(signedIn);
    const { cache } = clearableTokenCache(signedIn);
    cache.clearToken = clearToken;
    const clerk = clerkWithFailingSignOut('client_signed_in');
    createNativeClientSync(native, 'pk_test_123', null, () => cache).attach(clerk);

    await expect(clerk.signOut?.()).rejects.toThrow('Network request failed');

    await expect(native.getDeviceToken()).resolves.toBeNull();
    expect(clerk.setActive).toHaveBeenCalledWith({ session: null });
  });

  test('empties an app token cache that cannot clear tokens after a failed sign-out', async () => {
    const createNativeClientSync = await loadEngine();
    const signedIn = clientToken('client_signed_in', 1);
    const native = nativeWithStoredToken(signedIn);
    const cache = storedTokenCache(signedIn);
    const clerk = clerkWithFailingSignOut('client_signed_in');
    createNativeClientSync(native, 'pk_test_123', null, () => cache).attach(clerk);

    await expect(clerk.signOut?.()).rejects.toThrow('Network request failed');

    await expect(cache.getToken(CLERK_CLIENT_JWT_KEY)).resolves.toBe('');
  });

  test('keeps native on another client when a save for the signed-out client finishes after the sign-out', async () => {
    const createNativeClientSync = await loadEngine();
    const otherClient = clientToken('client_other', 1);
    const native = nativeWithStoredToken(otherClient);
    const compareAndSet = vi.mocked(native.setDeviceToken).getMockImplementation()!;
    let releaseSave!: () => void;
    vi.mocked(native.setDeviceToken).mockImplementationOnce(
      (token, expected) => new Promise(resolve => (releaseSave = () => resolve(compareAndSet(token, expected)))),
    );
    const clerk = clerkWithFailingSignOut('client_signed_in');
    const sync = createNativeClientSync(native, 'pk_test_123', null, () => clearableTokenCache(otherClient).cache);
    sync.attach(clerk);

    const save = sync.tokenCache.saveClientToken(
      clientToken('client_signed_in', 2),
      clientToken('client_signed_in', 1),
    );
    await vi.waitFor(() => expect(releaseSave).toBeDefined());
    await expect(clerk.signOut?.()).rejects.toThrow('Network request failed');
    releaseSave();
    await save;

    await expect(native.getDeviceToken()).resolves.toBe(otherClient);
  });

  test('clears the device token once a slow configure finishes after a failed sign-out', async () => {
    vi.useFakeTimers();
    try {
      const createNativeClientSync = await loadEngine();
      const signedIn = clientToken('client_signed_in', 1);
      const native = nativeWithStoredToken(signedIn);
      let finishConfigure!: () => void;
      vi.mocked(native.configure).mockReturnValue(new Promise<void>(resolve => (finishConfigure = resolve)));
      const clerk = clerkWithFailingSignOut('client_signed_in');
      createNativeClientSync(native, 'pk_test_123', null, () => clearableTokenCache(signedIn).cache).attach(clerk);

      const signOut = expect(clerk.signOut?.()).rejects.toThrow('Network request failed');
      await vi.advanceTimersByTimeAsync(3_000);
      await signOut;
      finishConfigure();
      await vi.advanceTimersByTimeAsync(0);

      await expect(native.getDeviceToken()).resolves.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  test('keeps a save that waited on a failed configure out of the app token cache after a failed sign-out', async () => {
    vi.useFakeTimers();
    try {
      const createNativeClientSync = await loadEngine();
      const signedIn = clientToken('client_signed_in', 1);
      const native = nativeModule();
      vi.mocked(native.configure).mockReturnValue(new Promise<void>(() => undefined));
      const { cache, stored } = clearableTokenCache(signedIn);
      const clerk = clerkWithFailingSignOut('client_signed_in');
      const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
      sync.attach(clerk);

      const save = sync.tokenCache.saveClientToken(clientToken('client_signed_in', 2), signedIn);
      const signOut = expect(clerk.signOut?.()).rejects.toThrow('Network request failed');
      await vi.advanceTimersByTimeAsync(3_000);
      await Promise.all([save, signOut]);

      expect(stored.get(CLERK_CLIENT_JWT_KEY)).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  test('keeps refusing an earlier signed-out client after a later failed sign-out of another client', async () => {
    const createNativeClientSync = await loadEngine();
    const first = clientToken('client_first', 1);
    const native = nativeModule();
    vi.mocked(native.configure).mockRejectedValue(new Error('native configure failed'));
    const { cache, stored } = clearableTokenCache(first);
    const clerk = clerkWithFailingSignOut('client_first');
    const sync = createNativeClientSync(native, 'pk_test_123', null, () => cache);
    sync.attach(clerk);

    await expect(clerk.signOut?.()).rejects.toThrow('Network request failed');
    (clerk.client as { id: string }).id = 'client_second';
    await expect(clerk.signOut?.()).rejects.toThrow('Network request failed');
    await sync.tokenCache.saveClientToken(clientToken('client_first', 2), first);

    expect(stored.get(CLERK_CLIENT_JWT_KEY)).toBeUndefined();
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

  test('refreshes the native client before native reverifies', async () => {
    const createNativeClientSync = await loadEngine();
    const reverify = vi.fn().mockResolvedValue(undefined);
    const native = { ...nativeModule(), reverify };
    const clerk = reverifiableClerk();

    const detach = createNativeClientSync(native, 'pk_test_123', null, () => undefined).attach(clerk);
    await expect(openReverification(clerk)).resolves.toBe('verified');
    detach();

    expect(reverify).toHaveBeenCalledWith('first_factor');
    expect(vi.mocked(native.refreshClient).mock.invocationCallOrder[0]).toBeLessThan(
      reverify.mock.invocationCallOrder[0],
    );
  });

  test('passes what native reverify reports to the retry', async () => {
    const createNativeClientSync = await loadEngine();
    const passwordReset = { newPassword: 'new-password', signOutOfOtherSessions: false };
    const native = { ...nativeModule(), reverify: vi.fn().mockResolvedValue({ passwordReset }) };
    const clerk = reverifiableClerk();
    const afterVerification = vi.fn();

    const detach = createNativeClientSync(native, 'pk_test_123', null, () => undefined).attach(clerk);
    await new Promise<void>(resolve => {
      clerk.__internal_openReverification?.({
        level: 'first_factor',
        afterVerification: result => {
          afterVerification(result);
          resolve();
        },
        afterVerificationCancelled: resolve,
      });
    });
    detach();

    expect(afterVerification).toHaveBeenCalledWith({ passwordReset });
  });

  test('cancels reverification without opening native when the native client refresh fails', async () => {
    const createNativeClientSync = await loadEngine();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reverify = vi.fn().mockResolvedValue(undefined);
    const native = { ...nativeModule(), reverify };
    vi.mocked(native.setDeviceToken).mockRejectedValue(new TypeError('Network request failed'));
    vi.mocked(native.refreshClient).mockRejectedValue(new TypeError('Network request failed'));
    const clerk = reverifiableClerk();

    const detach = createNativeClientSync(native, 'pk_test_123', null, () => undefined).attach(clerk);
    await expect(openReverification(clerk)).resolves.toBe('cancelled');
    detach();

    expect(reverify).not.toHaveBeenCalled();
  });

  test('keeps clerk-js reverification when the native build has no reverify', async () => {
    const createNativeClientSync = await loadEngine();
    const clerk = reverifiableClerk();
    const original = clerk.__internal_openReverification;

    const detach = createNativeClientSync(nativeModule(), 'pk_test_123', null, () => undefined).attach(clerk);

    expect(clerk.__internal_openReverification).toBe(original);
    detach();
  });
});
