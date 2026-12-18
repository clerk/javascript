import type { Clerk } from '@clerk/clerk-js';
import { act, render, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { vi } from 'vitest';

import { CLERK_CLIENT_JWT_KEY, NATIVE_BRIDGE_VERSION } from '../../../constants';
import type { ClerkExpoNativeModule } from '../../../utils/native-module';
import { FakePersistentTokenCache, setActiveEnvironment } from './environment';
import { FakeClerk } from './fakeClerk';
import { FakeNativeClerk } from './fakeNativeClerk';
import { FakeClerkServer } from './fakeServer';
import type { NativeSyncHarness, RenderWithNativeSync } from './harness';

const nativeClientInvalidatedEvent = 'clerkNativeClientInvalidated';

/**
 * The `ClerkExpo` native module contract of the simplified engine: native storage owns the device token,
 * `configure` keeps native's own token and only adopts the seed when it has none, `setDeviceToken` is a
 * compare-and-set, and any change to native's client or token is signalled without a payload.
 */
function createNativeModule(
  native: FakeNativeClerk,
  calls: string[],
  { failConfigure, configureGate }: { failConfigure: boolean; configureGate: Promise<void> | null },
): ClerkExpoNativeModule {
  const listeners = new Set<() => void>();
  native.onChange(() => {
    for (const listener of [...listeners]) {
      listener();
    }
  });

  const notifyIfChanged = async (change: () => Promise<void> | void) => {
    const previousToken = native.token;
    const previousClient = JSON.stringify(native.client);
    await change();
    const changed = {
      client: JSON.stringify(native.client) !== previousClient,
      deviceToken: native.token !== previousToken,
    };
    if (changed.client || changed.deviceToken) {
      native.emitChange(changed, { kind: 'native' });
    }
  };

  return {
    bridgeVersion: NATIVE_BRIDGE_VERSION,
    addListener: (eventName, listener) => {
      calls.push('addListener');
      if (eventName !== nativeClientInvalidatedEvent || !listener) {
        return { remove: () => undefined };
      }
      const invalidated = () => listener();
      listeners.add(invalidated);
      return { remove: () => listeners.delete(invalidated) };
    },
    configure: async (_publishableKey, seedDeviceToken) => {
      calls.push('configure');
      await configureGate;
      if (failConfigure) {
        throw new Error('native configure failed');
      }
      native.token ??= seedDeviceToken;
      native.isConfigured = true;
    },
    getDeviceToken: () => {
      calls.push('getDeviceToken');
      if (native.deviceTokenReadFailures > 0) {
        native.deviceTokenReadFailures -= 1;
        return Promise.reject(new Error('native device token read failed'));
      }
      return Promise.resolve(native.token);
    },
    setDeviceToken: async (token, expected) => {
      calls.push('setDeviceToken');
      if (native.deviceTokenWritesFail || native.token !== expected) {
        return false;
      }
      await notifyIfChanged(() => {
        native.token = token;
      });
      return true;
    },
    refreshClient: async () => {
      calls.push('refreshClient');
      await native.waitForStartup();
      await notifyIfChanged(() => native.refreshClient());
    },
  };
}

async function flushMacrotasks(count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    await new Promise(resolve => setTimeout(resolve, 0));
  }
}

export const renderWithNativeSync: RenderWithNativeSync = async (scenario = {}) => {
  const server = scenario.server ?? new FakeClerkServer();
  const native = new FakeNativeClerk(server, scenario.nativeDeviceToken ?? null);
  const js = new FakeClerk(server);
  const persistentTokenCache =
    scenario.persistentTokenCache || scenario.jsDeviceToken !== undefined
      ? new FakePersistentTokenCache(scenario.jsDeviceToken ? { [CLERK_CLIENT_JWT_KEY]: scenario.jsDeviceToken } : {})
      : null;
  if (persistentTokenCache && scenario.lockedTokenCache) {
    persistentTokenCache.locked = true;
  }
  const releaseNativeStartup = scenario.delayNativeStartup ? native.delayStartup() : () => undefined;
  const nativeModuleCalls: string[] = [];
  let releaseNativeConfigure: () => void = () => {};
  const configureGate = scenario.delayNativeConfigure
    ? new Promise<void>(resolve => {
        releaseNativeConfigure = resolve;
      })
    : null;

  // Fresh engine modules per scenario: the native module is resolved at import time and the native
  // configuration, active engine and Clerk instance are module singletons.
  vi.resetModules();
  const { createClerkInstance } = await import('../../singleton/createClerkInstance');
  setActiveEnvironment({
    getClerkInstance: createClerkInstance(function () {
      return js;
    } as unknown as typeof Clerk) as unknown as (options?: unknown) => FakeClerk,
    nativeModule:
      scenario.nativeModule === 'absent'
        ? null
        : createNativeModule(native, nativeModuleCalls, {
            failConfigure: !!scenario.failNativeConfigure,
            configureGate,
          }),
  });
  const { ClerkProvider } = await import('../../ClerkProvider');

  const provider = (
    <ClerkProvider
      publishableKey='pk_test_native_client_sync_behavior'
      tokenCache={persistentTokenCache ?? undefined}
    />
  );
  const element = scenario.strictMode ? <StrictMode>{provider}</StrictMode> : provider;
  let view = render(element);

  const settle = async () => {
    for (let round = 0; round < 8; round++) {
      await act(async () => {
        await flushMacrotasks(10);
      });
    }
  };

  if (!scenario.skipInitialLoad) {
    await waitFor(() => {
      if (!js.loaded) {
        throw new Error('Clerk has not loaded yet');
      }
    });
    await settle();
  }

  const harness: NativeSyncHarness = {
    server,
    native,
    js,
    persistentTokenCache,
    jsDeviceToken: () => js.currentDeviceToken(),
    nativeModuleCalls,
    run: async action => {
      let result!: Awaited<ReturnType<typeof action>>;
      await act(async () => {
        result = await action();
      });
      return result;
    },
    settle,
    releaseNativeStartup,
    releaseNativeConfigure: () => releaseNativeConfigure(),
    remount: () => {
      view.unmount();
      view = render(element);
    },
    unmount: () => view.unmount(),
  };
  return harness;
};
