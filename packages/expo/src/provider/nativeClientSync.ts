import { is4xxError } from '@clerk/shared/error';
import { isomorphicAtob } from '@clerk/shared/isomorphicAtob';
import { retry } from '@clerk/shared/retry';
import type {
  __internal_UserVerificationModalProps,
  ClientResource,
  ReverificationResult,
  SessionVerificationLevel,
  SignedInSessionResource,
} from '@clerk/shared/types';
import { AppState } from 'react-native';

import { MemoryTokenCache } from '../cache/MemoryTokenCache';
import type { TokenCache } from '../cache/types';
import { CLERK_CLIENT_JWT_KEY } from '../constants';
import type { ClerkExpoNativeModule } from '../utils/native-module';
import { waitUntilAppIsActive } from '../utils/runtime';

export const CONFIGURE_TIMEOUT_MS = 3_000;
const INVALIDATED_EVENT = 'clerkNativeClientInvalidated';
const REVERIFICATION_CANCELLED_CODE = 'E_REVERIFICATION_CANCELLED';

type FetchableClient = ClientResource & {
  fetch?: (options?: { fetchMaxTries?: number; abortSignal?: AbortSignal }) => Promise<ClientResource>;
};

export type SyncableClerk = {
  addListener: (listener: () => void) => () => void;
  client?: ClientResource | null;
  session?: SignedInSessionResource | null;
  setActive: (params: { session: SignedInSessionResource | null }) => Promise<void>;
  updateClient: (client: ClientResource, options?: { __internal_dangerouslySkipEmit?: boolean }) => void;
  handleUnauthenticated: (options?: { broadcast?: boolean }) => Promise<unknown>;
  signOut?: (...args: unknown[]) => Promise<void>;
  __internal_reloadInitialResources?: () => Promise<void>;
  __internal_setActiveInProgress?: boolean;
  __internal_openReverification?: (props?: __internal_UserVerificationModalProps) => void;
};

/** A token cache whose client JWT writes are compare-and-set against the token the request used. */
export type ClientTokenCache = TokenCache & {
  saveClientToken: (token: string, requestToken: string | null) => Promise<void>;
  isDiscardedClient: (clientId: string) => boolean;
  isStaleRequest: (signal: AbortSignal) => boolean;
};

type SingleFlight = { run: () => Promise<void>; current: () => Promise<void> | null };

const noop = () => undefined;

let configuration: {
  publishableKey: string;
  proxyUrl: string | null;
  ready: () => Promise<boolean>;
  settled: () => Promise<boolean>;
} | null = null;

const pullRequests = new WeakMap<AbortSignal, () => boolean>();
let needsRepair = false;

function warn(message: string, error?: unknown): void {
  if (__DEV__) {
    console.warn(`Clerk: ${message}`, error);
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, error: () => Error): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(error()), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function isReverificationCancelled(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as { code?: unknown }).code === REVERIFICATION_CANCELLED_CODE;
}

export function attachNativeReverification(
  clerk: Pick<SyncableClerk, 'client' | 'session' | 'setActive' | '__internal_openReverification'>,
  reverify: (level: SessionVerificationLevel | null) => Promise<ReverificationResult | null | undefined>,
): () => void {
  const original = clerk.__internal_openReverification;

  const openReverification = (props?: __internal_UserVerificationModalProps) => {
    const sessionId = clerk.session?.id;
    void (async () => {
      let result: ReverificationResult | null | undefined;
      try {
        result = await reverify(props?.level ?? null);
      } catch (error) {
        if (!isReverificationCancelled(error)) {
          warn('Failed to reverify with the native Clerk SDK.', error);
        }
        props?.afterVerificationCancelled?.();
        return;
      }
      if (sessionId) {
        const session = clerk.client?.signedInSessions.find(signedIn => signedIn.id === sessionId);
        if (!session) {
          props?.afterVerificationCancelled?.();
          return;
        }
        try {
          await clerk.setActive({ session });
        } catch (error) {
          warn('Failed to refresh the session after reverification.', error);
          props?.afterVerificationCancelled?.();
          return;
        }
      }
      props?.afterVerification?.({ passwordReset: result?.passwordReset });
    })();
  };

  clerk.__internal_openReverification = openReverification;
  return () => {
    if (clerk.__internal_openReverification === openReverification) {
      clerk.__internal_openReverification = original;
    }
  };
}

function singleFlight(task: () => Promise<void>): SingleFlight {
  let running: Promise<void> | null = null;
  let rerun = false;
  const run = (): Promise<void> => {
    if (running) {
      rerun = true;
      return running;
    }
    running = (async () => {
      let failure: { error: unknown } | null = null;
      try {
        do {
          rerun = false;
          try {
            await task();
            failure = null;
          } catch (error) {
            failure = { error };
          }
        } while (rerun);
      } finally {
        running = null;
      }
      if (failure) {
        throw failure.error;
      }
    })();
    return running;
  };
  return { run, current: () => running };
}

function defaultSession(client: ClientResource | null | undefined): SignedInSessionResource | null {
  const sessions = client?.signedInSessions ?? [];
  return sessions.find(session => session.id === client?.lastActiveSessionId) ?? sessions[0] ?? null;
}

function fingerprint(clerk: SyncableClerk): string {
  const client = clerk.client;
  const user = clerk.session?.user;
  return JSON.stringify([
    client?.id ?? null,
    client?.lastActiveSessionId ?? null,
    client?.signedInSessions.map(session => [session.id, session.status]) ?? [],
    user?.id ?? null,
    +(user?.updatedAt ?? 0),
    clerk.session?.lastActiveOrganizationId ?? null,
  ]);
}

function clientIdOf(token: string | null): string | null {
  const payload = token?.split('.')[1];
  if (!payload) {
    return null;
  }
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const { id } = JSON.parse(isomorphicAtob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))) as {
      id?: unknown;
    };
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

async function readSeedDeviceToken(tokenCache: TokenCache): Promise<string | null> {
  try {
    return (await tokenCache.getToken(CLERK_CLIENT_JWT_KEY)) ?? null;
  } catch {
    await waitUntilAppIsActive();
  }
  return (await tokenCache.getToken(CLERK_CLIENT_JWT_KEY)) ?? null;
}

function configureOnce(
  native: ClerkExpoNativeModule,
  publishableKey: string,
  proxyUrl: string | null,
  tokenCache: TokenCache,
  updateRequiredViewEnabled: boolean,
) {
  if (configuration?.publishableKey !== publishableKey || configuration.proxyUrl !== proxyUrl) {
    needsRepair = false;
    let configured = false;
    let timedOut = false;
    const seeding = readSeedDeviceToken(tokenCache);
    const configuring = (async () => {
      const seed = await seeding;
      await native
        .setUpdateRequiredViewEnabled?.(updateRequiredViewEnabled)
        .catch(error => warn('Failed to set whether the native SDK shows its update screen.', error));
      await native
        .configure(publishableKey, seed, proxyUrl)
        .catch(() => native.configure(publishableKey, seed, proxyUrl));
      const latest = timedOut ? ((await tokenCache.getToken(CLERK_CLIENT_JWT_KEY)) ?? null) : seed;
      const didHandOff = !!latest && latest !== seed && (await native.setDeviceToken(latest, seed));
      configured = true;
      if (didHandOff) {
        void native.refreshClient().catch(error => warn('Failed to refresh the native client.', error));
      }
    })().catch(error => {
      warn('Native client sync is disabled because the native Clerk SDK failed to configure.', error);
    });
    // A background launch can wait for the app to open before the keychain is readable.
    const startup = seeding
      .catch(noop)
      .then(() =>
        withTimeout(configuring, CONFIGURE_TIMEOUT_MS, () => new Error('Timed out configuring the native Clerk SDK.')),
      )
      .catch(error => {
        timedOut = true;
        warn('Native client sync is waiting for the native Clerk SDK to configure.', error);
      });
    configuration = {
      publishableKey,
      proxyUrl,
      ready: async () => {
        await startup;
        return configured;
      },
      settled: async () => {
        await configuring;
        return configured;
      },
    };
  }
  return configuration.ready();
}

/**
 * Shares one device token, owned by native storage, between clerk-js and the native Clerk SDK, and
 * keeps both clients current by refetching on a payload-free "client changed" signal in each direction.
 */
export function createNativeClientSync(
  native: ClerkExpoNativeModule,
  publishableKey: string,
  proxyUrl: string | null,
  getUserTokenCache: () => TokenCache | undefined,
  getNativeUpdateRequiredViewEnabled: () => boolean = () => true,
) {
  const fallback = () => getUserTokenCache() ?? MemoryTokenCache;
  const ready = () => configureOnce(native, publishableKey, proxyUrl, fallback(), getNativeUpdateRequiredViewEnabled());
  let mirroredToken: string | null | undefined;
  let usedFallbackTokenCache = false;
  let signedOutInJs = false;
  const discardedClientIds = new Set<string>();
  let lastFingerprint: string | undefined;

  const isDiscarded = (token: string | null) => {
    const clientId = clientIdOf(token);
    return !!clientId && discardedClientIds.has(clientId);
  };

  let cacheWrites: Promise<void> = Promise.resolve();
  const writeCachedToken = (token: string | null) => {
    const cache = fallback();
    const write = cacheWrites.then(async () => {
      if (token) {
        await cache.saveToken(CLERK_CLIENT_JWT_KEY, token);
      } else if (cache.clearToken) {
        await cache.clearToken(CLERK_CLIENT_JWT_KEY);
      } else {
        await cache.saveToken(CLERK_CLIENT_JWT_KEY, '');
      }
    });
    cacheWrites = write.catch(noop);
    return write;
  };

  const mirror = (token: string | null) => {
    if (token === mirroredToken || isDiscarded(token)) {
      return;
    }
    mirroredToken = token;
    void writeCachedToken(token).catch(noop);
  };

  const setDeviceToken = (token: string | null, expected: string | null) =>
    native.setDeviceToken(token, expected).catch(error => {
      warn('Failed to update the native device token.', error);
      return false;
    });

  const reclaimRotatedToken = async (token: string, requestToken: string | null, current: string | null) => {
    const clientId = clientIdOf(requestToken);
    if (!clientId || clientIdOf(token) !== clientId || isDiscarded(token)) {
      return false;
    }
    const currentClientId = clientIdOf(current);
    if (!currentClientId || currentClientId === clientId || !(await setDeviceToken(token, current))) {
      return false;
    }
    if (isDiscarded(token)) {
      await setDeviceToken(null, token);
      return false;
    }
    return true;
  };

  const tokenCache: ClientTokenCache = {
    getToken: async key => {
      if (key !== CLERK_CLIENT_JWT_KEY) {
        return fallback().getToken(key);
      }
      if (!(await ready())) {
        usedFallbackTokenCache = true;
        return fallback().getToken(key);
      }
      return native.getDeviceToken().then(
        token => {
          mirror(token);
          return token;
        },
        error => {
          warn('Failed to read the native device token.', error);
          usedFallbackTokenCache = true;
          return fallback().getToken(key);
        },
      );
    },
    saveToken: async (key, token) => {
      if (key !== CLERK_CLIENT_JWT_KEY) {
        return fallback().saveToken(key, token);
      }
      if (!(await ready())) {
        usedFallbackTokenCache = true;
        return fallback().saveToken(key, token);
      }
      await tokenCache.saveClientToken(token, await native.getDeviceToken().catch(() => null));
    },
    clearToken: key => fallback().clearToken?.(key),
    isDiscardedClient: clientId => discardedClientIds.has(clientId),
    isStaleRequest: signal => pullRequests.get(signal)?.() === false,
    saveClientToken: async (token, requestToken) => {
      if (isDiscarded(token)) {
        return;
      }
      const isReady = await ready();
      if (isDiscarded(token)) {
        return;
      }
      if (!isReady) {
        usedFallbackTokenCache = true;
        return fallback().saveToken(CLERK_CLIENT_JWT_KEY, token);
      }
      if (token === requestToken && token === mirroredToken) {
        return;
      }
      if (token !== requestToken && (await setDeviceToken(token, requestToken))) {
        mirror(token);
        return;
      }
      const current = await native.getDeviceToken().catch(() => undefined);
      const didReclaim = token !== requestToken && (await reclaimRotatedToken(token, requestToken, current ?? null));
      if (didReclaim || current !== undefined) {
        mirror(didReclaim ? token : (current ?? null));
      }
      if (didReclaim) {
        void native.refreshClient().catch(error => warn('Failed to refresh the native client.', error));
      }
    },
  };

  const clearNativeDeviceToken = async (clientId: string | null) => {
    let current = await native.getDeviceToken().catch(() => null);
    const nativeClientId = clientIdOf(current);
    if (clientId && nativeClientId && nativeClientId !== clientId) {
      return;
    }
    while (current && !(await setDeviceToken(null, current))) {
      const next = await native.getDeviceToken().catch(() => null);
      if (next === current || clientIdOf(next) !== nativeClientId) {
        return;
      }
      current = next;
    }
  };

  const discardDeviceToken = async (clientId: string | null) => {
    if (clientId) {
      discardedClientIds.add(clientId);
    }
    mirroredToken = null;
    await writeCachedToken(null).catch(error => warn('Failed to clear the cached device token.', error));
    if (await ready()) {
      await clearNativeDeviceToken(clientId);
      return;
    }
    const settled = configuration?.settled;
    void settled?.()
      .then(didConfigure => (didConfigure ? clearNativeDeviceToken(clientId) : undefined))
      .catch(error => warn('Failed to clear the native device token.', error));
  };

  const attach = (clerk: SyncableClerk): (() => void) => {
    let reconciling: Promise<void> | null = null;

    // Refetches the JS client with the shared device token.
    const refetchClient = async (isCurrent: () => boolean = () => true) => {
      const client = clerk.client as FetchableClient | null | undefined;
      if (typeof client?.fetch === 'function') {
        const abortSignal = new AbortController().signal;
        pullRequests.set(abortSignal, isCurrent);
        let fetched = await client.fetch({ fetchMaxTries: 1, abortSignal });
        const sharedClientId = clientIdOf(await native.getDeviceToken().catch(() => null));
        if (sharedClientId && fetched.id && fetched.id !== sharedClientId) {
          fetched = await client.fetch({ fetchMaxTries: 1, abortSignal });
        }
        if (isCurrent()) {
          clerk.updateClient(fetched);
        }
      } else {
        await clerk.__internal_reloadInitialResources?.();
      }
    };

    const activateDefaultSession = async () => {
      const target = defaultSession(clerk.client);
      if (target && clerk.session?.id !== target.id && !reconciling && !clerk.__internal_setActiveInProgress) {
        await clerk.setActive({ session: target });
      }
    };

    const pull = async () => {
      await refetchClient();
      await activateDefaultSession();
    };

    let attached = true;
    let jsSignOuts = 0;
    let signOutsAtPull = 0;
    const isCurrent = () => attached && jsSignOuts === signOutsAtPull;
    const fromNative = singleFlight(async () => {
      signOutsAtPull = jsSignOuts;
      if (await ready()) {
        try {
          await retry(
            async () => {
              if (isCurrent()) {
                await refetchClient(isCurrent);
              }
            },
            {
              initialDelay: 300,
              maxDelayBetweenRetries: 2_000,
              shouldRetry: (error, iterations) => isCurrent() && iterations <= 2 && !is4xxError(error),
            },
          );
          if (!isCurrent()) {
            return;
          }
          await activateDefaultSession();
          if (isCurrent()) {
            needsRepair = false;
          }
        } catch (error) {
          if (!isCurrent()) {
            return;
          }
          needsRepair = true;
          throw error;
        }
        await reconciling;
      }
    });
    const pullInBackground = () =>
      void fromNative.run().catch(error => warn('Failed to refresh the client from native.', error));

    const shouldConverge = () =>
      usedFallbackTokenCache && attached && !!clerk.client?.id && !clerk.session && !signedOutInJs;

    const convergeOnNative = async () => {
      if (!shouldConverge() || !(await ready())) {
        return;
      }
      const nativeToken = await native.getDeviceToken().catch(() => undefined);
      if (!shouldConverge()) {
        return;
      }
      if (nativeToken === undefined) {
        needsRepair = true;
        return;
      }
      const nativeClientId = clientIdOf(nativeToken);
      if (!nativeClientId || discardedClientIds.has(nativeClientId)) {
        return;
      }
      usedFallbackTokenCache = false;
      if (nativeClientId !== clerk.client?.id) {
        pullInBackground();
        return;
      }
      await activateDefaultSession().catch(error => {
        if (!signedOutInJs) {
          needsRepair = true;
        }
        warn('Failed to activate the native session.', error);
      });
    };

    const toNative = singleFlight(async () => {
      // Let an in-flight native pull settle first so one refresh covers what it applied.
      await fromNative.current()?.catch(noop);
      const next = fingerprint(clerk);
      if (next === lastFingerprint || !(await ready())) {
        return;
      }
      lastFingerprint = next;
      try {
        await native.refreshClient();
      } catch (error) {
        lastFingerprint = undefined;
        throw error;
      }
    });

    const originalUpdateClient = clerk.updateClient;
    const updateClient: SyncableClerk['updateClient'] = (client, options) => {
      const sessionId = clerk.session?.id;
      const fallbackSession = defaultSession(client);
      const wasRemoved = !!sessionId && !client.signedInSessions.some(session => session.id === sessionId);
      if (!fallbackSession || !(wasRemoved || reconciling)) {
        return originalUpdateClient(client, options);
      }
      // clerk-js would emit a transient signed-out state before another session is activated.
      originalUpdateClient(client, { __internal_dangerouslySkipEmit: true });
      if (reconciling || clerk.__internal_setActiveInProgress) {
        return;
      }
      reconciling = clerk
        .setActive({ session: fallbackSession })
        .catch(error => {
          warn('Failed to activate the remaining session.', error);
          originalUpdateClient(client, options);
        })
        .finally(() => {
          reconciling = null;
        });
    };

    const originalHandleUnauthenticated = clerk.handleUnauthenticated;
    let isHandlingUnauthenticated = false;
    const handleUnauthenticated: SyncableClerk['handleUnauthenticated'] = async options => {
      if (isHandlingUnauthenticated) {
        return;
      }
      isHandlingUnauthenticated = true;
      try {
        if (await ready()) {
          // Native may have moved the client to another session that JS has not seen yet.
          const pendingReconcile = reconciling;
          await pull();
          // A reconcile that predates this call may be the request that got the 401, so it is not awaited.
          if (reconciling !== pendingReconcile) {
            await reconciling;
          }
          if (clerk.session || reconciling) {
            return;
          }
        }
      } catch (error) {
        warn('Failed to refresh the client from native after an unauthenticated response.', error);
      } finally {
        isHandlingUnauthenticated = false;
      }
      return originalHandleUnauthenticated(options);
    };

    const originalSignOut = clerk.signOut;
    const signOut: SyncableClerk['signOut'] =
      originalSignOut &&
      (async (...args) => {
        const options = args.find(arg => !!arg && typeof arg === 'object') as { sessionId?: string } | undefined;
        const client = clerk.client;
        const signsOutEverySession = !options?.sessionId || (client?.signedInSessions.length ?? 0) <= 1;
        if (signsOutEverySession || options?.sessionId === clerk.session?.id) {
          signedOutInJs = true;
          jsSignOuts += 1;
          needsRepair = false;
        }
        let failure: { error: unknown } | null = null;
        try {
          await originalSignOut(...args);
        } catch (error) {
          failure = { error };
        }
        if (signsOutEverySession && !clerk.session && clerk.client === client && client?.signedInSessions.length) {
          await discardDeviceToken(client.id || null);
        }
        if (failure && clerk.session === undefined) {
          await clerk
            .setActive({ session: null })
            .catch(error => warn('Failed to finish signing out after the sign-out request failed.', error));
        }
        if (failure) {
          throw failure.error;
        }
      });

    clerk.updateClient = updateClient;
    clerk.handleUnauthenticated = handleUnauthenticated;
    if (signOut) {
      clerk.signOut = signOut;
    }
    const detachReverification = native.reverify
      ? attachNativeReverification(clerk, async level => {
          await toNative.run();
          return native.reverify?.(level);
        })
      : noop;
    const removeClerkListener = clerk.addListener(() => {
      void toNative.run().catch(error => warn('Failed to refresh the native client.', error));
      void convergeOnNative();
    });
    void ready()
      .then(() => configuration?.settled())
      .then(convergeOnNative);
    const subscription = native.addListener?.(INVALIDATED_EVENT, pullInBackground);
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active' && needsRepair) {
        pullInBackground();
      }
    });
    if (needsRepair) {
      pullInBackground();
    }

    return () => {
      if (fromNative.current() && isCurrent()) {
        needsRepair = true;
      }
      attached = false;
      removeClerkListener();
      detachReverification();
      subscription?.remove();
      appStateSubscription.remove();
      if (clerk.updateClient === updateClient) {
        clerk.updateClient = originalUpdateClient;
      }
      if (clerk.handleUnauthenticated === handleUnauthenticated) {
        clerk.handleUnauthenticated = originalHandleUnauthenticated;
      }
      if (signOut && clerk.signOut === signOut) {
        clerk.signOut = originalSignOut;
      }
    };
  };

  return { tokenCache, attach };
}
