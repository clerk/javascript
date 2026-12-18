import { waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CLERK_CLIENT_JWT_KEY } from '../../../constants';
import { CONFIGURE_TIMEOUT_MS } from '../../nativeClientSync';
import { FakeClerkServer, type NativeSyncHarness, renderWithNativeSync } from './index';

vi.mock('../../../polyfills', () => ({}));

const appState = vi.hoisted(() => {
  const listeners = new Set<(state: string) => void>();
  return {
    currentState: 'active',
    addEventListener: (_event: string, listener: (state: string) => void) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
    moveTo(state: string) {
      this.currentState = state;
      for (const listener of [...listeners]) {
        listener(state);
      }
    },
  };
});

vi.mock('react-native', () => ({
  AppState: appState,
  NativeModules: { BlobModule: {} },
  Platform: { OS: 'ios', constants: { reactNativeVersion: { major: 0, minor: 81, patch: 0 } } },
}));

vi.mock('../../../app-version/appVersionRequestHooks', () => ({
  createAppVersionRequestHooks: () => ({
    checkOnForeground: () => {},
    beforeRequest: () => {},
    afterResponse: () => {},
  }),
}));

vi.mock('../../../update-required/UpdateRequiredModal', () => ({
  UpdateRequiredModal: () => null,
}));

vi.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 0,
  deleteItemAsync: vi.fn(),
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
}));

vi.mock('../../../utils/runtime', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../utils/runtime')>()),
  isExpoGo: () => false,
  isNative: () => true,
  isWeb: () => false,
}));

vi.mock('@clerk/react/internal', async () => {
  const { LoadingClerkProvider } = await import('./environment');
  return { InternalClerkProvider: LoadingClerkProvider };
});

vi.mock('../../singleton', async () => {
  const { getClerkInstanceForActiveEnvironment } = await import('./environment');
  return { getClerkInstance: getClerkInstanceForActiveEnvironment };
});

vi.mock('../../../specs/NativeClerkModule', async () => {
  const { activeEnvironment } = await import('./environment');
  return {
    get default() {
      return activeEnvironment().nativeModule;
    },
  };
});

let harness: NativeSyncHarness | undefined;

async function start(...args: Parameters<typeof renderWithNativeSync>): Promise<NativeSyncHarness> {
  harness = await renderWithNativeSync(...args);
  return harness;
}

afterEach(() => {
  harness?.unmount();
  harness = undefined;
  appState.currentState = 'active';
  vi.useRealTimers();
});

async function outlastConfigureTimeout(h: NativeSyncHarness): Promise<void> {
  await h.run(() => vi.advanceTimersByTimeAsync(CONFIGURE_TIMEOUT_MS + 500));
}

async function bootOnCachedClientWhileNativeConfigures(cachedUsers: string[]) {
  const { server, ...native } = seedDevice(['user_1']);
  const cached = server.seedClient({ users: cachedUsers });
  const h = await start({
    server,
    nativeDeviceToken: native.token,
    jsDeviceToken: cached.token,
    delayNativeConfigure: true,
    skipInitialLoad: true,
  });
  h.native.restoreClientFromKeychain(server.inspectClient(native.token));
  await outlastConfigureTimeout(h);
  return { h, cached, native };
}

async function whileTimersRun<T>(h: NativeSyncHarness, action: () => T | Promise<T>): Promise<T> {
  return h.run(async () => {
    const running = Promise.resolve(action());
    await vi.advanceTimersByTimeAsync(50);
    return running;
  });
}

function signedInEmissionsSince(h: NativeSyncHarness, emissionIndex: number) {
  return h.js.emissions.slice(emissionIndex).filter(emission => emission.sessionId !== null);
}

async function skipRetryBackoff(h: NativeSyncHarness): Promise<void> {
  await h.run(() => vi.advanceTimersByTimeAsync(10_000));
}

function returnToForeground(h: NativeSyncHarness): Promise<void> {
  return h.run(() => {
    appState.moveTo('background');
    appState.moveTo('active');
  });
}

function signOutAfterNextNativeDeviceTokenRead(h: NativeSyncHarness, microtasks: number) {
  let token = h.native.token;
  let markStarted!: (started: boolean) => void;
  const started = new Promise<boolean>(resolve => {
    markStarted = resolve;
  });
  let armed = true;
  Object.defineProperty(h.native, 'token', {
    configurable: true,
    get() {
      if (armed && h.nativeModuleCalls.at(-1) === 'getDeviceToken') {
        armed = false;
        let delay = Promise.resolve();
        for (let i = 0; i < microtasks; i++) {
          delay = delay.then();
        }
        void delay.then(() => h.js.signOut().catch(() => undefined)).then(() => markStarted(true));
      }
      return token;
    },
    set(value: string | null) {
      token = value;
    },
  });
  return { started };
}

/** Fails the native device token reads numbered in `failing`, counting from 1 at the next read. */
function failNativeReads(h: NativeSyncHarness, failing: number[]) {
  const readsBefore = h.nativeModuleCalls.filter(call => call === 'getDeviceToken').length;
  Object.defineProperty(h.native, 'deviceTokenReadFailures', {
    configurable: true,
    get() {
      const read = h.nativeModuleCalls.filter(call => call === 'getDeviceToken').length - readsBefore;
      return failing.includes(read) ? 1 : 0;
    },
    set() {},
  });
}

function seedDevice(users: string[] = ['user_1'], activeUser?: string) {
  const server = new FakeClerkServer();
  return { server, ...server.seedClient({ users, activeUser }) };
}

function signedOutEmissionsSince(h: NativeSyncHarness, emissionIndex: number) {
  return h.js.emissions.slice(emissionIndex).filter(emission => emission.sessionId === null);
}

/** Both SDKs authenticate with the same device token and agree on the client's sessions. */
async function expectConverged(h: NativeSyncHarness): Promise<void> {
  await waitFor(async () => {
    const jsDeviceToken = await h.jsDeviceToken();
    expect(h.native.token).toBe(jsDeviceToken);
    expect(h.server.clientIdForToken(h.native.token)).toBe(h.js.client?.id || null);
    expect(h.native.sessionIds).toEqual(h.js.client?.signedInSessions.map(session => session.id) ?? []);
    expect(h.native.activeSessionId).toBe(h.js.session?.id ?? null);
  });
}

describe('native client sync behavior', () => {
  describe('native-originated changes', () => {
    it('signs JS in with the session a native sign-in created', async () => {
      const h = await start();

      const sessionId = await h.run(() => h.native.signIn('user_1'));

      await waitFor(() => expect(h.js.session?.id).toBe(sessionId));
      await expectConverged(h);
    });

    it('moves JS to the organization native switches to', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      await h.run(() => h.native.setActiveOrganization('org_1'));
      await h.settle();

      expect(h.native.activeOrganizationId).toBe('org_1');
      expect(h.js.session?.lastActiveOrganizationId).toBe('org_1');
      await expectConverged(h);
    });

    it('signs JS in with the session a native sign-in created when the first JS refetch fails', async () => {
      const h = await start();
      vi.useFakeTimers({ shouldAdvanceTime: true });
      h.server.failNextRequests('js', 'GET /client');

      const sessionId = await h.run(() => h.native.signIn('user_1'));
      await skipRetryBackoff(h);

      await waitFor(() => expect(h.js.session?.id).toBe(sessionId));
      await expectConverged(h);
    });

    it('signs JS in when the app returns to the foreground after every JS refetch of a native sign-in failed', async () => {
      const h = await start();
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const jsClientFetchesBefore = h.server.requestCount('js', 'GET /client');
      h.server.failNextRequests('js', 'GET /client', 3);

      const sessionId = await h.run(() => h.native.signIn('user_1'));
      await skipRetryBackoff(h);
      await h.settle();
      expect(h.server.requestCount('js', 'GET /client') - jsClientFetchesBefore).toBe(3);
      expect(h.js.session).toBeNull();

      await returnToForeground(h);

      await waitFor(() => expect(h.js.session?.id).toBe(sessionId));
      await expectConverged(h);
      const jsClientFetchesAfterRepair = h.server.requestCount('js', 'GET /client');
      await returnToForeground(h);
      await h.settle();
      expect(h.server.requestCount('js', 'GET /client')).toBe(jsClientFetchesAfterRepair);
    });

    it('stops retrying the JS refetch of a native sign-in once ClerkProvider unmounts', async () => {
      const h = await start();
      vi.useFakeTimers();
      const jsClientFetchesBefore = h.server.requestCount('js', 'GET /client');
      h.server.failNextRequests('js', 'GET /client');

      const signIn = h.native.signIn('user_1');
      await h.run(() => vi.advanceTimersByTimeAsync(100));
      await signIn;
      expect(h.server.requestCount('js', 'GET /client') - jsClientFetchesBefore).toBe(1);
      h.unmount();
      harness = undefined;
      await vi.advanceTimersByTimeAsync(10_000);

      expect(h.server.requestCount('js', 'GET /client') - jsClientFetchesBefore).toBe(1);
      expect(h.server.requestCount('js', 'POST /client/sessions/:id/touch')).toBe(0);
    });

    it('keeps the device token a native pull rotated when ClerkProvider unmounts before the pull lands', async () => {
      const { server, token, clientId } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      vi.useFakeTimers();
      server.rotateTokenOnNextResponse(token);
      const held = server.holdNextResponse('js', 'GET /client');
      await whileTimersRun(h, () => h.native.emitChange({ client: true, deviceToken: false }, { kind: 'native' }));
      await whileTimersRun(h, () => held.handled);

      h.unmount();
      harness = undefined;
      held.release();
      await vi.advanceTimersByTimeAsync(10_000);

      expect(h.native.token).not.toBe(token);
      expect(server.clientIdForToken(h.native.token)).toBe(clientId);
    });

    it('does not retry a JS refetch of a native sign-in that the server rejected', async () => {
      const h = await start();
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const jsClientFetchesBefore = h.server.requestCount('js', 'GET /client');
      h.server.rejectNextRequest('js', 'GET /client', 429);

      const sessionId = await h.run(() => h.native.signIn('user_1'));
      await skipRetryBackoff(h);
      await h.settle();
      expect(h.server.requestCount('js', 'GET /client') - jsClientFetchesBefore).toBe(1);
      expect(h.js.session).toBeNull();

      await returnToForeground(h);

      await waitFor(() => expect(h.js.session?.id).toBe(sessionId));
      await expectConverged(h);
    });

    it('does not refetch the JS client when activating the session of a native sign-in fails', async () => {
      const h = await start();
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const jsClientFetchesBefore = h.server.requestCount('js', 'GET /client');
      h.server.failNextRequests('js', 'POST /client/sessions/:id/touch');

      const sessionId = await h.run(() => h.native.signIn('user_1'));
      await skipRetryBackoff(h);
      await h.settle();
      expect(h.server.requestCount('js', 'GET /client') - jsClientFetchesBefore).toBe(1);
      expect(h.js.session).toBeNull();

      await returnToForeground(h);

      await waitFor(() => expect(h.js.session?.id).toBe(sessionId));
      await expectConverged(h);
    });

    it('sends no JS client request when the app returns to the foreground after JS followed a native sign-in', async () => {
      const h = await start();
      const sessionId = await h.run(() => h.native.signIn('user_1'));
      await waitFor(() => expect(h.js.session?.id).toBe(sessionId));
      await h.settle();
      const jsClientFetchesBefore = h.server.requestCount('js', 'GET /client');

      await returnToForeground(h);
      await h.settle();

      expect(h.server.requestCount('js', 'GET /client')).toBe(jsClientFetchesBefore);
      expect(h.js.session?.id).toBe(sessionId);
    });

    it('switches the JS active session when native switches sessions, without a signed-out emission', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      expect(h.js.session?.id).toBe(sessionIds.user_1);
      const emissionIndex = h.js.emissions.length;

      await h.run(() => h.native.setActiveSession(sessionIds.user_2));

      await waitFor(() => expect(h.js.session?.id).toBe(sessionIds.user_2));
      await h.settle();
      expect(h.js.session?.id).toBe(sessionIds.user_2);
      expect(signedOutEmissionsSince(h, emissionIndex)).toEqual([]);
      await expectConverged(h);
    });

    it('keeps the remaining session active in JS when native signs out of the active one', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const emissionIndex = h.js.emissions.length;

      await h.run(() => h.native.signOutSession(sessionIds.user_1));

      await waitFor(() => {
        expect(h.js.session?.id).toBe(sessionIds.user_2);
        expect(h.js.client?.signedInSessions.map(session => session.id)).toEqual([sessionIds.user_2]);
      });
      await h.settle();
      expect(signedOutEmissionsSince(h, emissionIndex)).toEqual([]);
      await expectConverged(h);
    });

    it('keeps the remaining session when a JS request is rejected for the removed session before native reports the change', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const emissionIndex = h.js.emissions.length;

      h.native.holdChangeNotifications();
      await h.run(() => h.native.signOutSession(sessionIds.user_1));
      await h.run(() => h.js.getSessionToken());

      await waitFor(() => expect(h.js.session?.id).toBe(sessionIds.user_2));

      await h.run(() => h.native.releaseChangeNotifications());
      await h.settle();
      expect(h.js.session?.id).toBe(sessionIds.user_2);
      expect(signedOutEmissionsSince(h, emissionIndex)).toEqual([]);
      await expectConverged(h);
    });

    it('does not reactivate the session JS signed out of when a native pull sent before the sign-out lands after it', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      vi.useFakeTimers();
      const held = server.holdNextResponse('js', 'GET /client');
      await whileTimersRun(h, () => h.native.emitChange({ client: true, deviceToken: false }, { kind: 'native' }));
      await whileTimersRun(h, () => held.handled);

      await whileTimersRun(h, () => h.js.signOut({ sessionId: sessionIds.user_1 }));
      expect(h.js.session).toBeNull();
      const emissionIndex = h.js.emissions.length;
      held.release();
      await skipRetryBackoff(h);

      expect(h.js.emissions.slice(emissionIndex).filter(emission => emission.sessionId === sessionIds.user_1)).toEqual(
        [],
      );
      expect(h.js.session?.id).not.toBe(sessionIds.user_1);
    });

    it('signs JS in on the native session when the app returns to the foreground after failing to sign out an inactive session', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      vi.useFakeTimers();
      server.failNextRequests('js', 'GET /client', 3);
      await whileTimersRun(h, () => h.native.setActiveSession(sessionIds.user_2));
      await skipRetryBackoff(h);
      expect(h.js.session?.id).toBe(sessionIds.user_1);

      server.failNextRequests('js', 'POST /client/sessions/:id/remove');
      await whileTimersRun(h, () => h.js.signOut({ sessionId: sessionIds.user_2 }).catch(() => undefined));
      expect(h.js.session?.id).toBe(sessionIds.user_1);
      await returnToForeground(h);
      await skipRetryBackoff(h);

      expect(h.js.session?.id).toBe(sessionIds.user_2);
      expect(h.native.activeSessionId).toBe(sessionIds.user_2);
    });

    it('signs JS out when ClerkProvider remounts while JS is fetching a native sign-out', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      expect(h.js.session?.id).toBe(sessionIds.user_1);
      vi.useFakeTimers();
      const held = server.holdNextResponse('js', 'GET /client');
      await whileTimersRun(h, () => h.native.signOut());
      await whileTimersRun(h, () => held.handled);

      await h.run(() => h.remount());
      held.release();
      await skipRetryBackoff(h);

      expect(h.js.session).toBeNull();
      expect(h.js.client?.signedInSessions).toEqual([]);
    });

    it('signs JS out on the next foreground when a pull from before a ClerkProvider remount lands after the new pull failed', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      vi.useFakeTimers();
      const held = server.holdNextResponse('js', 'POST /client/sessions/:id/touch');
      await whileTimersRun(h, () => h.native.setActiveSession(sessionIds.user_2));
      await whileTimersRun(h, () => held.handled);

      await h.run(() => h.remount());
      await skipRetryBackoff(h);
      server.failNextRequests('js', 'GET /client', 3);
      await whileTimersRun(h, () => h.native.signOut());
      await skipRetryBackoff(h);
      held.release();
      await skipRetryBackoff(h);
      await returnToForeground(h);
      await skipRetryBackoff(h);

      expect(h.js.session).toBeNull();
    });

    it('does not reactivate the session JS failed to sign out of when ClerkProvider remounts while JS was fetching a native change', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      vi.useFakeTimers();
      const held = server.holdNextResponse('js', 'GET /client');
      await whileTimersRun(h, () => h.native.emitChange({ client: true, deviceToken: false }, { kind: 'native' }));
      await whileTimersRun(h, () => held.handled);
      server.failNextRequests('js', 'POST /client/sessions/:id/remove');
      h.native.failNextClientRefresh(new Error('The network connection was lost.'));
      await whileTimersRun(h, () => h.js.signOut({ sessionId: sessionIds.user_1 }).catch(() => undefined));
      expect(h.js.session).toBeNull();
      const emissionIndex = h.js.emissions.length;

      await h.run(() => h.remount());
      held.release();
      await skipRetryBackoff(h);

      expect(h.js.emissions.slice(emissionIndex).filter(emission => emission.sessionId === sessionIds.user_1)).toEqual(
        [],
      );
      expect(h.js.session).toBeNull();
    });

    it('signs JS out when native signs out of the only session', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      await h.run(() => h.native.signOut());

      await waitFor(() => expect(h.js.session).toBeNull());
      expect(await h.jsDeviceToken()).toBe(token);
      await expectConverged(h);
    });

    it('follows native onto a new client when native replaces the shared device token', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      await h.run(() => h.native.switchToForeignSessionlessClient());
      await h.settle();

      expect(h.native.token).not.toBe(token);
      expect(h.js.client?.id).toBe(server.clientIdForToken(h.native.token));
      expect(h.js.session).toBeNull();
      await expectConverged(h);
    });

    it('moves JS to the rotated device token when native rotates it', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const emissionIndex = h.js.emissions.length;

      await h.run(() => h.native.rotateDeviceToken());
      expect(h.native.token).not.toBe(token);

      await waitFor(async () => expect(await h.jsDeviceToken()).toBe(h.native.token));
      expect(h.js.session?.id).toBe(sessionIds.user_1);
      expect(signedOutEmissionsSince(h, emissionIndex)).toEqual([]);
      await expectConverged(h);
    });

    it('signs JS out when a JS request is rejected after native removed the only session', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      h.native.holdChangeNotifications();
      await h.run(() => h.native.signOut());
      await h.run(() => h.js.getSessionToken());

      expect(h.js.session).toBeNull();
      expect(h.js.client?.signedInSessions).toEqual([]);
      await h.run(() => h.native.releaseChangeNotifications());
      await expectConverged(h);
    });

    it('refetches the JS client a bounded number of times for a burst of rejected requests', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const jsClientFetchesBefore = server.requestCount('js', 'GET /client');

      h.native.holdChangeNotifications();
      await h.run(() => h.native.signOutSession(sessionIds.user_1));
      await h.run(() => Promise.all(Array.from({ length: 5 }, () => h.js.getSessionToken())));

      expect(h.js.session?.id).toBe(sessionIds.user_2);
      expect(server.requestCount('js', 'GET /client') - jsClientFetchesBefore).toBeLessThanOrEqual(2);
      await h.run(() => h.native.releaseChangeNotifications());
      await expectConverged(h);
    });

    it('settles a native change without an echo loop', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const jsClientFetchesBefore = server.requestCount('js', 'GET /client');
      const nativeRefreshesBefore = h.native.clientRefreshCount;

      await h.run(() => h.native.setActiveSession(sessionIds.user_2));
      await waitFor(() => expect(h.js.session?.id).toBe(sessionIds.user_2));
      await h.settle();

      await expectConverged(h);
      expect(server.requestCount('js', 'GET /client') - jsClientFetchesBefore).toBe(1);
      expect(h.native.clientRefreshCount - nativeRefreshesBefore).toBe(1);
    });
  });

  describe('JS-originated changes', () => {
    it('refreshes native onto the same token and signed-in client after a JS sign-in', async () => {
      const h = await start();

      const sessionId = await h.run(() => h.js.signIn('user_1'));

      await waitFor(() => expect(h.native.activeSessionId).toBe(sessionId));
      await expectConverged(h);
    });

    it('refreshes native to the signed-out client after a JS sign-out', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      await h.run(() => h.js.signOut());

      await waitFor(() => expect(h.native.sessionIds).toEqual([]));
      expect(h.js.session).toBeNull();
      expect(h.native.token).toBe(token);
      await expectConverged(h);
    });

    it('moves native to the rotated device token when a JS response rotates it', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      server.rotateTokenOnNextResponse(token);
      await h.run(() => h.js.updateProfile());
      const rotatedToken = await h.jsDeviceToken();
      expect(rotatedToken).not.toBe(token);

      await waitFor(() => expect(h.native.token).toBe(rotatedToken));
      await expectConverged(h);
    });

    it('coalesces a burst of JS client changes into a bounded number of native refreshes', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const refreshesBefore = h.native.clientRefreshCount;

      await h.run(() => Promise.all(Array.from({ length: 10 }, () => h.js.updateProfile())));
      await h.settle();

      await waitFor(() => expect(h.native.client?.sessions[0]?.profileVersion).toBe(10));
      expect(h.native.clientRefreshCount - refreshesBefore).toBeLessThanOrEqual(3);
      await expectConverged(h);
    });

    it('converges after a failed native refresh', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      h.native.failNextClientRefresh(new Error('native refresh failed'));
      await h.run(() => h.js.setActive({ session: sessionIds.user_2 }));
      await h.settle();

      expect(h.native.activeSessionId).toBe(sessionIds.user_2);
      await expectConverged(h);
    });

    it('moves native to the organization JS switches to', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      const refreshesBefore = h.native.clientRefreshCount;

      await h.run(() => h.js.setActive({ organization: 'org_1' }));
      await h.settle();

      expect(h.js.session?.lastActiveOrganizationId).toBe('org_1');
      expect(h.native.activeOrganizationId).toBe('org_1');
      expect(h.native.clientRefreshCount - refreshesBefore).toBe(1);
      await expectConverged(h);
    });

    it('refreshes native for a profile update but not for session activity that only bumps the session', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const refreshesBefore = h.native.clientRefreshCount;
      const updatedAtBefore = h.js.session?.updatedAt.getTime();

      await h.run(() => Promise.all([h.js.getSessionToken(), h.js.getSessionToken()]));
      await h.settle();

      expect(h.js.session?.updatedAt.getTime()).toBeGreaterThan(updatedAtBefore ?? Infinity);
      expect(h.native.clientRefreshCount - refreshesBefore).toBe(0);

      await h.run(() => h.js.updateProfile());
      await h.settle();

      expect(h.native.clientRefreshCount - refreshesBefore).toBe(1);
      expect(h.native.client?.sessions.find(session => session.id === sessionIds.user_1)?.profileVersion).toBe(1);
      await expectConverged(h);
    });

    it('refreshes native after a JS sign-in that lands while JS refetches a native change', async () => {
      const { server, token } = seedDevice();
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const client = h.js.client;
      if (!client) {
        throw new Error('JS has no client');
      }
      const fetchClient = client.fetch;
      let jsSessionId: string | undefined;
      client.fetch = async options => {
        client.fetch = fetchClient;
        jsSessionId = await h.js.signIn('user_2');
        return fetchClient(options);
      };

      await h.run(() => h.native.signIn('user_1'));
      await h.settle();

      expect(h.js.session?.id).toBe(jsSessionId);
      expect(h.native.activeSessionId).toBe(jsSessionId);
      await expectConverged(h);
    });

    it('settles a JS change without an echo loop', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const jsClientFetchesBefore = server.requestCount('js', 'GET /client');
      const nativeRefreshesBefore = h.native.clientRefreshCount;

      await h.run(() => h.js.setActive({ session: sessionIds.user_2 }));
      await h.settle();

      await expectConverged(h);
      expect(server.requestCount('js', 'GET /client') - jsClientFetchesBefore).toBeLessThanOrEqual(1);
      expect(h.native.clientRefreshCount - nativeRefreshesBefore).toBe(1);
    });
  });

  describe('sign-out that never reaches the server', () => {
    it('keeps a native sign-out that never reached Clerk on the next launch', async () => {
      const server = new FakeClerkServer();
      const previousLaunch = await start({ server, persistentTokenCache: true });
      const sessionId = await previousLaunch.run(() => previousLaunch.native.signIn('user_1'));
      await waitFor(() => expect(previousLaunch.js.session?.id).toBe(sessionId));
      await previousLaunch.settle();

      vi.useFakeTimers();
      server.failNextRequests('js', 'GET /client', 3);
      await whileTimersRun(previousLaunch, () => previousLaunch.native.signOutOnDevice());
      await skipRetryBackoff(previousLaunch);
      const cachedToken = previousLaunch.persistentTokenCache?.read(CLERK_CLIENT_JWT_KEY) ?? null;
      previousLaunch.unmount();
      vi.useRealTimers();

      const h = await start({
        server,
        nativeDeviceToken: null,
        jsDeviceToken: cachedToken,
        persistentTokenCache: true,
      });
      await h.settle();

      expect(h.native.token).toBeNull();
      expect(h.js.session).toBeNull();
    });

    it('lets another user sign in on a single-session instance', async () => {
      const { server, token } = seedDevice(['user_1']);
      server.singleSessionMode = true;
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      server.failNextRequests('js', 'DELETE /client/sessions');
      await expect(h.run(() => h.js.signOut())).rejects.toThrow('Network request failed');
      await h.settle();
      expect(h.js.session).toBeNull();

      const sessionId = await h.run(() => h.js.signIn('user_2'));

      expect(h.js.session?.id).toBe(sessionId);
      expect(h.js.client?.signedInSessions.map(session => session.id)).toEqual([sessionId]);
      await expectConverged(h);
    });

    it('lets another user sign in when clerk-js signs out locally instead of throwing', async () => {
      const { server, token } = seedDevice(['user_1']);
      server.singleSessionMode = true;
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      h.js.rethrowOfflineNetworkErrors = true;

      server.failNextRequests('js', 'DELETE /client/sessions');
      await h.run(() => h.js.signOut());
      await h.settle();
      expect(h.js.session).toBeNull();

      const sessionId = await h.run(() => h.js.signIn('user_2'));

      expect(h.js.session?.id).toBe(sessionId);
      await expectConverged(h);
    });

    it('keeps JS signed out when native reports a change afterwards', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      server.failNextRequests('js', 'DELETE /client/sessions');
      await expect(h.run(() => h.js.signOut())).rejects.toThrow('Network request failed');
      await h.settle();
      expect(h.js.session).toBeNull();

      await h.run(() => h.native.emitChange({ client: true, deviceToken: false }, { kind: 'native' }));
      await h.settle();

      expect(h.js.session).toBeNull();
      await expectConverged(h);
    });

    it('keeps the old device token out of the app token cache when an earlier request lands afterwards', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const held = server.holdNextResponse('js', 'PATCH /me');
      const update = h.run(() => h.js.updateProfile());
      await held.handled;

      server.failNextRequests('js', 'DELETE /client/sessions');
      await expect(h.run(() => h.js.signOut())).rejects.toThrow('Network request failed');
      await h.settle();
      held.release();
      await update;
      await h.settle();

      expect(h.native.token).toBeNull();
      expect(h.persistentTokenCache?.read(CLERK_CLIENT_JWT_KEY)).toBeNull();
    });

    it('keeps JS signed out when a client fetch sent before the sign-out lands afterwards', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const held = server.holdNextResponse('js', 'GET /client');
      await h.run(() => h.native.emitChange({ client: true, deviceToken: false }, { kind: 'native' }));
      await held.handled;

      server.failNextRequests('js', 'DELETE /client/sessions');
      await expect(h.run(() => h.js.signOut())).rejects.toThrow('Network request failed');
      const emissionIndex = h.js.emissions.length;
      held.release();
      await h.settle();

      expect(h.js.emissions.slice(emissionIndex).filter(emission => emission.signedInSessionIds.length)).toEqual([]);
      expect(h.js.session).toBeNull();
      expect(h.native.token).toBeNull();
    });

    it('keeps a client fetched for a native change off the JS client when it lands after a sign-out of another client', async () => {
      vi.useFakeTimers();
      const { h, cached, native } = await bootOnCachedClientWhileNativeConfigures(['user_2']);
      await whileTimersRun(h, () => h.releaseNativeConfigure());
      await skipRetryBackoff(h);
      const held = h.server.holdNextResponse('js', 'GET /client');
      await whileTimersRun(h, () => h.native.emitChange({ client: true, deviceToken: false }, { kind: 'native' }));
      await whileTimersRun(h, () => held.handled);

      h.server.failNextRequests('js', 'DELETE /client/sessions');
      await whileTimersRun(h, () => h.js.signOut().catch(() => undefined));
      expect(h.js.session).toBeNull();
      held.release();
      await skipRetryBackoff(h);

      expect(h.js.client?.id).toBe(cached.clientId);
      expect(h.js.client?.signedInSessions.map(session => session.id)).not.toContain(native.sessionIds.user_1);
    });

    it('keeps the next sign-in when a client fetch sent before the sign-out lands afterwards', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      const held = server.holdNextResponse('js', 'GET /client');
      await h.run(() => h.native.emitChange({ client: true, deviceToken: false }, { kind: 'native' }));
      await held.handled;

      server.failNextRequests('js', 'DELETE /client/sessions');
      await expect(h.run(() => h.js.signOut())).rejects.toThrow('Network request failed');
      const sessionId = await h.run(() => h.js.signIn('user_2'));
      const emissionIndex = h.js.emissions.length;
      held.release();
      await h.settle();

      expect(signedOutEmissionsSince(h, emissionIndex)).toEqual([]);
      expect(h.js.session?.id).toBe(sessionId);
      await expectConverged(h);
    });

    it('keeps the next sign-in when an earlier request rotates the signed-out token afterwards', async () => {
      const { server, token } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });
      server.rotateTokenOnNextResponse(token);
      const held = server.holdNextResponse('js', 'PATCH /me');
      const update = h.run(() => h.js.updateProfile());
      await held.handled;

      server.failNextRequests('js', 'DELETE /client/sessions');
      await expect(h.run(() => h.js.signOut())).rejects.toThrow('Network request failed');
      await h.settle();
      const sessionId = await h.run(() => h.js.signIn('user_2'));
      const signedInClientId = server.clientIdForToken(h.native.token);

      held.release();
      await update;
      await h.settle();

      expect(h.js.session?.id).toBe(sessionId);
      expect(server.clientIdForToken(h.native.token)).toBe(signedInClientId);
      await expectConverged(h);
    });

    it('keeps the device token and the other sessions when signing out of one of several', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1', 'user_2'], 'user_1');
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      server.failNextRequests('js', 'POST /client/sessions/:id/remove');
      await expect(h.run(() => h.js.signOut({ sessionId: sessionIds.user_1 }))).rejects.toThrow(
        'Network request failed',
      );
      await h.settle();

      expect(h.js.session).toBeNull();
      expect(await h.jsDeviceToken()).toBe(token);
      expect(server.inspectClient(token)?.sessions.map(session => session.id)).toEqual([
        sessionIds.user_1,
        sessionIds.user_2,
      ]);
    });
  });

  describe('startup', () => {
    it('signs JS in from the native device token when the default in-memory JS cache is empty', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1']);

      const h = await start({ server, nativeDeviceToken: token });

      await waitFor(() => expect(h.js.session?.id).toBe(sessionIds.user_1));
      expect(await h.jsDeviceToken()).toBe(token);
      await expectConverged(h);
    });

    it('moves native onto the JS device token when native has none', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1']);

      const h = await start({ server, jsDeviceToken: token });

      expect(h.js.session?.id).toBe(sessionIds.user_1);
      await waitFor(() => expect(h.native.token).toBe(token));
      await waitFor(() => expect(h.native.activeSessionId).toBe(sessionIds.user_1));
      await expectConverged(h);
    });

    it('configures native once when ClerkProvider mounts under StrictMode', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1']);

      const h = await start({ server, jsDeviceToken: token, strictMode: true });

      expect(h.nativeModuleCalls.filter(call => call === 'configure')).toHaveLength(1);
      expect(h.js.session?.id).toBe(sessionIds.user_1);
      await expectConverged(h);
    });

    it('keeps JS working on its own token cache with sync disabled when native fails to configure', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token, failNativeConfigure: true });

      expect(h.js.session?.id).toBe(sessionIds.user_1);
      server.rotateTokenOnNextResponse(token);
      await h.run(() => h.js.updateProfile());
      await h.settle();

      const rotatedToken = h.persistentTokenCache?.read(CLERK_CLIENT_JWT_KEY) ?? null;
      expect(rotatedToken).not.toBe(token);
      expect(await h.jsDeviceToken()).toBe(rotatedToken);
      expect(h.native.token).toBe(token);
      expect(h.nativeModuleCalls.filter(call => call !== 'configure' && call !== 'addListener')).toEqual([]);
    });

    it('waits for the app to open before falling back to the app token cache after a background launch with a locked keychain', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1']);
      const stale = server.seedClient();
      appState.currentState = 'background';
      vi.useFakeTimers();
      const h = await start({
        server,
        nativeDeviceToken: token,
        jsDeviceToken: stale.token,
        lockedTokenCache: true,
        skipInitialLoad: true,
      });

      h.persistentTokenCache!.locked = false;
      await outlastConfigureTimeout(h);
      await h.run(() => appState.moveTo('active'));
      await skipRetryBackoff(h);

      expect(server.requests.filter(request => request.caller === 'js' && request.token === stale.token)).toEqual([]);
      expect(h.js.session?.id).toBe(sessionIds.user_1);
    });

    it('keeps JS on the shared client while reads of the native device token fail', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token, skipInitialLoad: true });
      failNativeReads(h, [1, 2, 3, 4, 5, 6, 7, 8]);
      await h.settle();

      expect(h.persistentTokenCache?.read(CLERK_CLIENT_JWT_KEY)).toBe(token);
      expect(h.js.session?.id).toBe(sessionIds.user_1);
    });

    it('mirrors the shared device token into the app token cache', async () => {
      const server = new FakeClerkServer();
      const stale = server.seedClient();
      const signedIn = server.seedClient({ users: ['user_1'] });

      const h = await start({ server, jsDeviceToken: stale.token, nativeDeviceToken: signedIn.token });
      server.rotateTokenOnNextResponse(signedIn.token);
      await h.run(() => h.js.updateProfile());

      await waitFor(() => expect(h.persistentTokenCache?.read(CLERK_CLIENT_JWT_KEY)).toBe(h.native.token));
      expect(h.native.token).not.toBe(signedIn.token);
    });

    it('signs JS in on the native client when native finishes configuring after JS booted without a device token', async () => {
      vi.useFakeTimers();
      const { server, token, clientId, sessionIds } = seedDevice(['user_1']);
      server.singleSessionMode = true;
      server.createClientForMissingToken = true;
      const h = await start({
        server,
        nativeDeviceToken: token,
        persistentTokenCache: true,
        delayNativeConfigure: true,
        skipInitialLoad: true,
      });
      h.native.restoreClientFromKeychain(server.inspectClient(token));

      await outlastConfigureTimeout(h);
      expect(h.js.client?.id).not.toBe(clientId);
      await h.run(() => h.releaseNativeConfigure());
      await skipRetryBackoff(h);

      expect(h.js.client?.id).toBe(clientId);
      expect(h.js.session?.id).toBe(sessionIds.user_1);
      expect(await h.run(() => h.jsDeviceToken())).toBe(h.native.token);
    });

    it('keeps JS signed out after a sign-out made while native was still configuring', async () => {
      vi.useFakeTimers();
      const { server, token } = seedDevice(['user_1']);
      server.singleSessionMode = true;
      const cached = server.seedClient({ users: ['user_2'] });
      const h = await start({
        server,
        nativeDeviceToken: token,
        jsDeviceToken: cached.token,
        delayNativeConfigure: true,
        skipInitialLoad: true,
      });
      h.native.restoreClientFromKeychain(server.inspectClient(token));

      await outlastConfigureTimeout(h);
      expect(h.js.session?.id).toBe(cached.sessionIds.user_2);
      await h.run(async () => {
        const signingOut = h.js.signOut();
        await vi.advanceTimersByTimeAsync(CONFIGURE_TIMEOUT_MS + 500);
        await signingOut;
      });
      expect(h.js.session).toBeNull();
      await h.run(() => h.releaseNativeConfigure());
      await skipRetryBackoff(h);

      expect(h.js.client?.id).toBe(cached.clientId);
      expect(h.js.session).toBeNull();
    });

    it('boots JS on the native client during a slow native configure after JS followed a native sign-in on the previous launch', async () => {
      const server = new FakeClerkServer();
      server.omitUnrotatedTokenOnReadAndTouch = true;
      const previousLaunch = await start({ server, persistentTokenCache: true });
      const sessionId = await previousLaunch.run(() => previousLaunch.native.signIn('user_1'));
      await waitFor(() => expect(previousLaunch.js.session?.id).toBe(sessionId));
      await previousLaunch.settle();
      const nativeToken = previousLaunch.native.token;
      const cachedToken = previousLaunch.persistentTokenCache?.read(CLERK_CLIENT_JWT_KEY) ?? null;
      previousLaunch.unmount();

      vi.useFakeTimers();
      server.createClientForMissingToken = true;
      const h = await start({
        server,
        nativeDeviceToken: nativeToken,
        jsDeviceToken: cachedToken,
        delayNativeConfigure: true,
        skipInitialLoad: true,
      });
      await outlastConfigureTimeout(h);

      expect(h.js.client?.id).toBe(server.clientIdForToken(nativeToken));
      expect(h.js.session?.id).toBe(sessionId);
    });

    it('signs JS in on the native client when JS booted on the app token cache because reading the native device token failed', async () => {
      const { server, token, clientId, sessionIds } = seedDevice(['user_1']);
      const foreign = server.seedClient();
      const h = await start({
        server,
        nativeDeviceToken: token,
        jsDeviceToken: foreign.token,
        delayNativeConfigure: true,
        skipInitialLoad: true,
      });
      h.native.restoreClientFromKeychain(server.inspectClient(token));
      h.native.deviceTokenReadFailures = 1;

      await h.run(() => h.releaseNativeConfigure());
      await h.settle();

      expect(h.js.client?.id).toBe(clientId);
      expect(h.js.session?.id).toBe(sessionIds.user_1);
    });

    it('keeps a JS sign-in made while native holds a signed-out client and is still configuring', async () => {
      vi.useFakeTimers();
      const server = new FakeClerkServer();
      const nativeSignedOut = server.seedClient({ users: [] });
      const h = await start({
        server,
        nativeDeviceToken: nativeSignedOut.token,
        persistentTokenCache: true,
        delayNativeConfigure: true,
        skipInitialLoad: true,
      });
      h.native.restoreClientFromKeychain(server.inspectClient(nativeSignedOut.token));
      await outlastConfigureTimeout(h);

      const sessionId = await whileTimersRun(h, () => h.js.signIn('user_2'));
      const signedInClientId = h.js.client?.id;
      expect(h.js.session?.id).toBe(sessionId);
      await whileTimersRun(h, () => h.releaseNativeConfigure());
      await skipRetryBackoff(h);

      expect(h.js.client?.id).toBe(signedInClientId);
      expect(h.js.session?.id).toBe(sessionId);
    });

    it('keeps the JS user signed in on the app token cache client when native finishes configuring on another user', async () => {
      vi.useFakeTimers();
      const { h, cached } = await bootOnCachedClientWhileNativeConfigures(['user_2']);

      await whileTimersRun(h, () => h.releaseNativeConfigure());
      await skipRetryBackoff(h);
      await returnToForeground(h);
      await skipRetryBackoff(h);

      expect(h.js.client?.id).toBe(cached.clientId);
      expect(h.js.session?.id).toBe(cached.sessionIds.user_2);
    });

    it('signs JS in on the native session when switching to it fails after a JS request found the cached session gone', async () => {
      vi.useFakeTimers();
      const { h, native } = await bootOnCachedClientWhileNativeConfigures(['user_2']);
      h.server.failNextRequests('js', 'POST /client/sessions/:id/touch');
      await whileTimersRun(h, () => h.releaseNativeConfigure());
      await skipRetryBackoff(h);

      await whileTimersRun(h, () => h.js.getSessionToken());
      await skipRetryBackoff(h);
      await returnToForeground(h);
      await skipRetryBackoff(h);

      expect(h.js.client?.id).toBe(native.clientId);
      expect(h.js.session?.id).toBe(native.sessionIds.user_1);
    });

    it('signs JS in on the native client, at the latest after a foreground, when native reads fail during the pull onto it', async () => {
      vi.useFakeTimers();
      const { h, native } = await bootOnCachedClientWhileNativeConfigures([]);
      failNativeReads(h, [2, 4]);
      await whileTimersRun(h, () => h.releaseNativeConfigure());
      await skipRetryBackoff(h);

      await returnToForeground(h);
      await skipRetryBackoff(h);

      expect(h.js.client?.id).toBe(native.clientId);
      expect(h.js.session?.id).toBe(native.sessionIds.user_1);
    });

    it('signs JS in on the native client when the app returns to the foreground after convergence failed to read the native device token', async () => {
      vi.useFakeTimers();
      const { h, native } = await bootOnCachedClientWhileNativeConfigures([]);
      h.native.deviceTokenReadFailures = 1;
      await whileTimersRun(h, () => h.releaseNativeConfigure());
      await skipRetryBackoff(h);
      expect(h.js.session).toBeNull();

      await returnToForeground(h);
      await skipRetryBackoff(h);

      expect(h.js.client?.id).toBe(native.clientId);
      expect(h.js.session?.id).toBe(native.sessionIds.user_1);
    });

    it('refetches the JS client a bounded number of times when native holds a retired token it cannot replace', async () => {
      const { server, token, clientId } = seedDevice(['user_1']);
      server.createClientForMissingToken = true;
      server.rotateTokenOnNextResponse(token);
      await server.getClient('native', token);
      vi.useFakeTimers();
      const h = await start({
        server,
        nativeDeviceToken: token,
        persistentTokenCache: true,
        delayNativeConfigure: true,
        delayNativeStartup: true,
        skipInitialLoad: true,
      });
      h.native.deviceTokenWritesFail = true;

      await outlastConfigureTimeout(h);
      const jsClientFetchesBefore = server.requestCount('js', 'GET /client');
      await h.run(async () => {
        h.releaseNativeConfigure();
        for (let timer = 0; timer < 200; timer++) {
          await vi.advanceTimersToNextTimerAsync();
        }
      });

      expect(h.server.clientIdForToken(h.native.token)).toBeNull();
      expect(h.js.client?.id).not.toBe(clientId);
      expect(server.requestCount('js', 'GET /client') - jsClientFetchesBefore).toBe(2);
    });

    it('keeps JS signed out when it signs out while the pull onto the native client waits to retry', async () => {
      vi.useFakeTimers();
      const { h } = await bootOnCachedClientWhileNativeConfigures([]);
      const jsClientFetchesBefore = h.server.requestCount('js', 'GET /client');
      h.server.failNextRequests('js', 'GET /client');
      await whileTimersRun(h, () => h.releaseNativeConfigure());
      expect(h.server.requestCount('js', 'GET /client') - jsClientFetchesBefore).toBe(1);

      h.server.failNextRequests('js', 'DELETE /client/sessions');
      await whileTimersRun(h, () => h.js.signOut().catch(() => undefined));
      expect(h.js.session).toBeNull();
      const emissionIndex = h.js.emissions.length;
      await skipRetryBackoff(h);

      expect(signedInEmissionsSince(h, emissionIndex)).toEqual([]);
      expect(h.js.session).toBeNull();
    });

    it('keeps JS signed out when the app returns to the foreground after a sign-out that followed a failed pull onto the native client', async () => {
      vi.useFakeTimers();
      const { h } = await bootOnCachedClientWhileNativeConfigures([]);
      h.server.failNextRequests('js', 'GET /client', 3);
      await whileTimersRun(h, () => h.releaseNativeConfigure());
      await skipRetryBackoff(h);
      expect(h.js.session).toBeNull();

      h.server.failNextRequests('js', 'DELETE /client/sessions');
      await whileTimersRun(h, () => h.js.signOut().catch(() => undefined));
      expect(h.js.session).toBeNull();
      const emissionIndex = h.js.emissions.length;
      await returnToForeground(h);
      await skipRetryBackoff(h);

      expect(signedInEmissionsSince(h, emissionIndex)).toEqual([]);
      expect(h.js.session).toBeNull();
    });

    it('follows a native sign-in made after JS signed out during the pull onto the native client', async () => {
      vi.useFakeTimers();
      const { h } = await bootOnCachedClientWhileNativeConfigures([]);
      h.server.failNextRequests('js', 'GET /client');
      await whileTimersRun(h, () => h.releaseNativeConfigure());
      h.server.failNextRequests('js', 'DELETE /client/sessions');
      await whileTimersRun(h, () => h.js.signOut().catch(() => undefined));
      await skipRetryBackoff(h);
      expect(h.js.session).toBeNull();

      const sessionId = await whileTimersRun(h, () => h.native.signIn('user_3'));
      await skipRetryBackoff(h);

      expect(h.js.session?.id).toBe(sessionId);
    });

    it.each([0, 1, 2, 3, 4, 5, 6, 7])(
      'keeps JS signed out when it signs out %i microtasks after convergence reads the native device token',
      async microtasks => {
        vi.useFakeTimers();
        const { h } = await bootOnCachedClientWhileNativeConfigures([]);
        h.server.failNextRequests('js', 'DELETE /client/sessions');
        const signingOut = signOutAfterNextNativeDeviceTokenRead(h, microtasks);

        await whileTimersRun(h, () => h.releaseNativeConfigure());
        expect(await whileTimersRun(h, () => signingOut.started)).toBe(true);
        await skipRetryBackoff(h);

        expect(h.js.session).toBeNull();
      },
    );

    it('keeps JS signed out when it signs out while activating the session of the native client it converged onto', async () => {
      vi.useFakeTimers();
      const { h } = await bootOnCachedClientWhileNativeConfigures([]);
      const held = h.server.holdNextResponse('js', 'POST /client/sessions/:id/touch');
      await whileTimersRun(h, () => h.releaseNativeConfigure());
      await whileTimersRun(h, () => held.handled);

      await whileTimersRun(h, () => h.js.signOut());
      expect(h.js.session).toBeNull();
      held.release();
      await skipRetryBackoff(h);

      expect(h.server.inspectClient(h.native.token)?.sessions).toEqual([]);
      expect(h.js.session).toBeNull();
    });

    it('keeps the JS client without sessions when the pull onto the native client lands after signing out of every session', async () => {
      vi.useFakeTimers();
      const { h } = await bootOnCachedClientWhileNativeConfigures([]);
      const held = h.server.holdNextResponse('js', 'GET /client');
      await whileTimersRun(h, () => h.releaseNativeConfigure());
      await whileTimersRun(h, () => held.handled);
      await whileTimersRun(h, () => h.js.signOut());
      const emissionIndex = h.js.emissions.length;

      held.release();
      await h.run(() => vi.advanceTimersByTimeAsync(0));

      expect(h.js.client?.signedInSessions).toEqual([]);
      await skipRetryBackoff(h);
      expect(signedInEmissionsSince(h, emissionIndex)).toEqual([]);
      expect(h.js.session).toBeNull();
    });

    it('delivers a JS sign-in that happens while native is still starting up', async () => {
      const h = await start({ delayNativeStartup: true });

      const sessionId = await h.run(() => h.js.signIn('user_1'));
      await h.run(() => h.releaseNativeStartup());

      await waitFor(() => expect(h.native.activeSessionId).toBe(sessionId));
      await expectConverged(h);
    });
  });

  describe('without native client sync', () => {
    it('makes no native calls and persists the JS device token in the token cache when the native module is absent', async () => {
      const h = await start({ persistentTokenCache: true, nativeModule: 'absent' });

      const sessionId = await h.run(() => h.js.signIn('user_1'));
      await h.settle();

      expect(h.js.session?.id).toBe(sessionId);
      const cachedToken = h.persistentTokenCache?.read(CLERK_CLIENT_JWT_KEY) ?? null;
      expect(h.server.clientIdForToken(cachedToken)).toBe(h.js.client?.id);
      expect(h.nativeModuleCalls).toEqual([]);
      expect(h.native.token).toBeNull();
    });
  });

  describe('shared device token', () => {
    it('keeps the native signed-in session when JS starts with a stale device token', async () => {
      const server = new FakeClerkServer();
      const stale = server.seedClient();
      const signedIn = server.seedClient({ users: ['user_1'] });

      const h = await start({ server, jsDeviceToken: stale.token, nativeDeviceToken: signedIn.token });

      await waitFor(() => expect(h.js.session?.id).toBe(signedIn.sessionIds.user_1));
      await expectConverged(h);
    });

    it('converges on one device token when JS and native rotate it at the same time', async () => {
      const { server, token, sessionIds } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      server.rotateTokenOnNextResponse(token);
      await h.run(() => Promise.all([h.native.rotateDeviceToken(), h.js.updateProfile()]));
      await h.settle();

      expect(await h.jsDeviceToken()).not.toBe(token);
      expect(h.js.session?.id).toBe(sessionIds.user_1);
      await expectConverged(h);
    });

    it('keeps a JS sign-in on its client when a stale-token native refresh lands a new client first', async () => {
      const { server, token, clientId } = seedDevice([]);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      server.rotateTokenOnNextResponse(token);
      const signInResponse = server.holdNextResponse('js', 'POST /client/sign_ins');
      const signingIn = h.js.signIn('user_1');
      await signInResponse.handled;
      await h.run(() => h.native.refresh());
      await h.settle();
      expect(server.clientIdForToken(h.native.token)).not.toBe(clientId);

      signInResponse.release();
      const sessionId = await h.run(() => signingIn);
      await h.settle();

      expect(h.js.client?.id).toBe(clientId);
      expect(h.js.session?.id).toBe(sessionId);
      expect(h.native.activeSessionId).toBe(sessionId);
      await expectConverged(h);
    });

    it("keeps JS signed in when a pull answers for a client that is no longer the shared token's client", async () => {
      const { server, token, clientId } = seedDevice([]);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      server.rotateTokenOnNextResponse(token);
      const signInResponse = server.holdNextResponse('js', 'POST /client/sign_ins');
      const signingIn = h.js.signIn('user_1');
      await signInResponse.handled;
      const pullResponse = server.holdNextResponse('js', 'GET /client');
      await h.run(() => h.native.refresh());
      await pullResponse.handled;
      signInResponse.release();
      const sessionId = await h.run(() => signingIn);
      expect(h.js.session?.id).toBe(sessionId);
      const emissionIndex = h.js.emissions.length;

      pullResponse.release();
      await h.settle();

      expect(signedOutEmissionsSince(h, emissionIndex)).toEqual([]);
      expect(h.js.client?.id).toBe(clientId);
      expect(h.js.session?.id).toBe(sessionId);
      const sharedToken = await h.jsDeviceToken();
      expect(h.native.token).toBe(sharedToken);
      expect(server.clientIdForToken(sharedToken)).toBe(clientId);
      await expectConverged(h);
    });

    it('keeps the session when native signs out with the pre-rotation token while a JS response rotates it', async () => {
      const { server, token, clientId, sessionIds } = seedDevice(['user_1']);
      const h = await start({ server, jsDeviceToken: token, nativeDeviceToken: token });

      server.rotateTokenOnNextResponse(token);
      const profileResponse = server.holdNextResponse('js', 'PATCH /me');
      const updating = h.js.updateProfile();
      await profileResponse.handled;
      await h.run(() => h.native.signOut());
      await h.settle();
      expect(server.clientIdForToken(h.native.token)).not.toBe(clientId);

      profileResponse.release();
      await h.run(() => updating);
      await h.settle();

      const sharedToken = await h.jsDeviceToken();
      expect(h.native.token).toBe(sharedToken);
      expect(server.clientIdForToken(sharedToken)).toBe(clientId);
      expect(server.inspectClient(sharedToken)?.sessions.map(session => session.id)).toEqual([sessionIds.user_1]);
      expect(h.js.client?.id).toBe(clientId);
      expect(h.js.session?.id).toBe(sessionIds.user_1);
      await expectConverged(h);
    });
  });
});
