import { is4xxError } from '@clerk/shared/error';
import { isomorphicAtob } from '@clerk/shared/isomorphicAtob';
import { retry } from '@clerk/shared/retry';
import type { ClientResource, SignedInSessionResource } from '@clerk/shared/types';
import { AppState } from 'react-native';

import { MemoryTokenCache } from '../cache/MemoryTokenCache';
import type { TokenCache } from '../cache/types';
import { CLERK_CLIENT_JWT_KEY } from '../constants';
import type { ClerkExpoNativeModule } from '../utils/native-module';
import { waitUntilAppIsActive } from '../utils/runtime';

const CONFIGURE_TIMEOUT_MS = 3_000;
const IDLE_TIMEOUT_MS = 5_000;
const INVALIDATED_EVENT = 'clerkNativeClientInvalidated';

type FetchableClient = ClientResource & { fetch?: (options?: { fetchMaxTries?: number }) => Promise<ClientResource> };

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
};

/** A token cache whose client JWT writes are compare-and-set against the token the request used. */
export type ClientTokenCache = TokenCache & {
  saveClientToken: (token: string, requestToken: string | null) => Promise<void>;
  isDiscardedClient: (clientId: string) => boolean;
};

type SingleFlight = { run: () => Promise<void>; current: () => Promise<void> | null };

type Engine = {
  settled: () => Promise<void>;
  pull: () => Promise<void>;
  refreshFailure: () => { error: unknown } | null;
};

const noop = () => undefined;

let configuration: {
  publishableKey: string;
  proxyUrl: string | null;
  ready: () => Promise<boolean>;
  settled: () => Promise<boolean>;
} | null = null;
let activeEngine: Engine | null = null;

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
    let configured = false;
    let timedOut = false;
    const configuring = (async () => {
      const seed = await readSeedDeviceToken(tokenCache);
      await native
        .setUpdateRequiredViewEnabled?.(updateRequiredViewEnabled)
        .catch(error => warn('Failed to set whether the native SDK shows its update screen.', error));
      await native
        .configureNative(publishableKey, seed, proxyUrl)
        .catch(() => native.configureNative(publishableKey, seed, proxyUrl));
      const latest = timedOut ? ((await tokenCache.getToken(CLERK_CLIENT_JWT_KEY)) ?? null) : seed;
      const didHandOff = !!latest && latest !== seed && (await native.setDeviceToken(latest, seed));
      configured = true;
      if (didHandOff) {
        void native.refreshClient().catch(error => warn('Failed to refresh the native client.', error));
      }
    })().catch(error => {
      warn('Native client sync is disabled because the native Clerk SDK failed to configure.', error);
    });
    const startup = withTimeout(
      configuring,
      CONFIGURE_TIMEOUT_MS,
      () => new Error('Timed out configuring the native Clerk SDK.'),
    ).catch(error => {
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
  let mirroredToken: string | null = null;
  const discardedClientIds = new Set<string>();
  let lastFingerprint: string | undefined;
  let refreshFailure: { error: unknown } | null = null;

  const isDiscarded = (token: string | null) => {
    const clientId = clientIdOf(token);
    return !!clientId && discardedClientIds.has(clientId);
  };

  const mirror = (token: string | null) => {
    if (token && token !== mirroredToken && !isDiscarded(token)) {
      mirroredToken = token;
      void Promise.resolve(fallback().saveToken(CLERK_CLIENT_JWT_KEY, token)).catch(noop);
    }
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
      if (key !== CLERK_CLIENT_JWT_KEY || !(await ready())) {
        return fallback().getToken(key);
      }
      return native.getDeviceToken().catch(error => {
        warn('Failed to read the native device token.', error);
        return fallback().getToken(key);
      });
    },
    saveToken: async (key, token) => {
      if (key !== CLERK_CLIENT_JWT_KEY || !(await ready())) {
        return fallback().saveToken(key, token);
      }
      await tokenCache.saveClientToken(token, await native.getDeviceToken().catch(() => null));
    },
    clearToken: key => fallback().clearToken?.(key),
    isDiscardedClient: clientId => discardedClientIds.has(clientId),
    saveClientToken: async (token, requestToken) => {
      if (isDiscarded(token)) {
        return;
      }
      const isReady = await ready();
      if (isDiscarded(token)) {
        return;
      }
      if (!isReady) {
        return fallback().saveToken(CLERK_CLIENT_JWT_KEY, token);
      }
      if (token === requestToken && token === mirroredToken) {
        return;
      }
      if (token !== requestToken && (await setDeviceToken(token, requestToken))) {
        mirror(token);
        return;
      }
      const current = await native.getDeviceToken().catch(() => null);
      const didReclaim = token !== requestToken && (await reclaimRotatedToken(token, requestToken, current));
      mirror(didReclaim ? token : current);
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
    const cache = fallback();
    await Promise.resolve()
      .then(() =>
        cache.clearToken ? cache.clearToken(CLERK_CLIENT_JWT_KEY) : cache.saveToken(CLERK_CLIENT_JWT_KEY, ''),
      )
      .catch(error => warn('Failed to clear the cached device token.', error));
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
    const refetchClient = async () => {
      const client = clerk.client as FetchableClient | null | undefined;
      if (typeof client?.fetch === 'function') {
        let fetched = await client.fetch({ fetchMaxTries: 1 });
        const sharedClientId = clientIdOf(await native.getDeviceToken().catch(() => null));
        if (sharedClientId && fetched.id && fetched.id !== sharedClientId) {
          fetched = await client.fetch({ fetchMaxTries: 1 });
        }
        clerk.updateClient(fetched);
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
    let needsRepair = false;
    const fromNative = singleFlight(async () => {
      if (await ready()) {
        try {
          await retry(
            async () => {
              if (attached) {
                await refetchClient();
              }
            },
            {
              initialDelay: 300,
              maxDelayBetweenRetries: 2_000,
              shouldRetry: (error, iterations) => attached && iterations <= 2 && !is4xxError(error),
            },
          );
          if (!attached) {
            return;
          }
          await activateDefaultSession();
          needsRepair = false;
        } catch (error) {
          needsRepair = true;
          throw error;
        }
        await reconciling;
      }
    });
    const pullInBackground = () =>
      void fromNative.run().catch(error => warn('Failed to refresh the client from native.', error));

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
        refreshFailure = null;
      } catch (error) {
        lastFingerprint = undefined;
        refreshFailure = { error };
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
    const removeClerkListener = clerk.addListener(
      () => void toNative.run().catch(error => warn('Failed to refresh the native client.', error)),
    );
    const subscription = native.addListener?.(INVALIDATED_EVENT, pullInBackground);
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active' && needsRepair) {
        pullInBackground();
      }
    });

    const engine: Engine = {
      settled: async () => {
        while (toNative.current() || fromNative.current()) {
          await Promise.all([toNative.current()?.catch(noop), fromNative.current()?.catch(noop)]);
        }
      },
      pull: fromNative.run,
      refreshFailure: () => refreshFailure,
    };
    activeEngine = engine;

    return () => {
      attached = false;
      removeClerkListener();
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
      if (activeEngine === engine) {
        activeEngine = null;
      }
    };
  };

  return { tokenCache, attach };
}

/**
 * Resolves once pending JS→native and native→JS syncs have settled. Rejects with the latest native
 * refresh failure until a later refresh succeeds, or with `environment_unavailable` after a timeout.
 */
export async function idle(): Promise<void> {
  const engine = activeEngine;
  if (!engine) {
    return;
  }
  await withTimeout(engine.settled(), IDLE_TIMEOUT_MS, () =>
    Object.assign(new Error('Timed out waiting for the native Clerk client to synchronize.'), {
      code: 'environment_unavailable' as const,
    }),
  );
  const failure = engine.refreshFailure();
  if (failure) {
    throw failure.error;
  }
}

/** Refetches the JS client after a native operation and resolves once it has been applied. */
export function pullFromNative(): Promise<void> {
  return activeEngine?.pull() ?? Promise.resolve();
}
