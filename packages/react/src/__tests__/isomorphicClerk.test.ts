import { clerkEvents, createClerkEventBus } from '@clerk/shared/clerkEventBus';
import { loadClerkJSScript, loadClerkUIScript } from '@clerk/shared/loadClerkJsScript';
import type {
  BrowserClerk,
  HandleOAuthCallbackParams,
  Resources,
  SignInResource,
  UnsubscribeCallback,
} from '@clerk/shared/types';
import { createDeferredPromise } from '@clerk/shared/utils';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { IsomorphicClerk } from '../isomorphicClerk';

// Mock the script loading functions to prevent unhandled promise rejections in tests
vi.mock('@clerk/shared/loadClerkJsScript', () => ({
  loadClerkJSScript: vi.fn().mockResolvedValue(null),
  loadClerkUIScript: vi.fn().mockResolvedValue(null),
}));

describe('isomorphicClerk', () => {
  beforeAll(() => {
    vi.useFakeTimers();
  });

  beforeEach(() => {
    // Set up minimal global Clerk objects to prevent errors during initialization
    (global as any).Clerk = {
      load: vi.fn().mockResolvedValue(undefined),
      loaded: false,
    };
    (global as any).__internal_ClerkUICtor = vi.fn();
  });

  afterEach(() => {
    vi.mocked(loadClerkJSScript).mockClear();
    vi.mocked(loadClerkUIScript).mockClear();
    // Clean up globals
    delete (global as any).Clerk;
    delete (global as any).__internal_ClerkUICtor;
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  it('instantiates a IsomorphicClerk instance', () => {
    expect(() => {
      new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
    }).not.toThrow();
  });

  // Regression: composed/subcomponent UserProfile reads moduleManager via
  // `useClerk().__internal_moduleManager`. `useClerk()` returns the
  // IsomorphicClerk wrapper, so its getter must chain through to the loaded
  // clerk-js's own `__internal_moduleManager`. This plain property access is
  // the cross-bundle channel: clerk-js ships standalone from the CDN with its
  // own inlined @clerk/shared, so module-scoped state cannot bridge the two.
  //
  // Without this chain, every dynamic-imported feature (Coinbase Wallet, Base,
  // Stripe, zxcvbn) falls back to a rejecting manager.
  it('exposes the inner clerk-js moduleManager through the __internal_moduleManager getter', () => {
    const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
    const mm = { import: vi.fn(() => Promise.resolve(undefined)) };

    // Before clerk-js loads, the getter is undefined so readers fall back.
    expect(isomorphicClerk.__internal_moduleManager).toBeUndefined();

    const innerClerk: any = {
      addListener: vi.fn(),
      __internal_moduleManager: mm,
    };
    (isomorphicClerk as any).replayInterceptedInvocations(innerClerk);

    expect(isomorphicClerk.__internal_moduleManager).toBe(mm);
  });

  it('exposes the inner clerk-js Protect challenge load timeout', () => {
    const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });

    expect(isomorphicClerk.__internal_protectChallengeLoadTimeoutMs).toBeUndefined();

    const innerClerk: any = {
      addListener: vi.fn(),
      __internal_protectChallengeLoadTimeoutMs: 25_000,
    };
    (isomorphicClerk as any).replayInterceptedInvocations(innerClerk);

    expect(isomorphicClerk.__internal_protectChallengeLoadTimeoutMs).toBe(25_000);
  });

  it('updates props asynchronously after clerkjs has loaded', async () => {
    const propsHistory: any[] = [];
    const dummyClerkJS = {
      __internal_updateProps: (props: any) => propsHistory.push(props),
    };

    const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
    (isomorphicClerk as any).clerkjs = dummyClerkJS as any;

    void isomorphicClerk.__internal_updateProps({ appearance: { theme: 'dark' } });
    void isomorphicClerk.__internal_updateProps({ appearance: { theme: 'light' } });
    void isomorphicClerk.__internal_updateProps({ appearance: { theme: 'purple' } });
    void isomorphicClerk.__internal_updateProps({ appearance: { theme: 'yellow' } });
    void isomorphicClerk.__internal_updateProps({ appearance: { theme: 'red' } });
    void isomorphicClerk.__internal_updateProps({ appearance: { theme: 'blue' } });
    void isomorphicClerk.__internal_updateProps({ appearance: { theme: 'green' } });
    expect(propsHistory).toEqual([]);

    vi.spyOn(isomorphicClerk, 'loaded', 'get').mockReturnValue(true);
    isomorphicClerk.emitLoaded();
    void isomorphicClerk.__internal_updateProps({ appearance: { theme: 'white' } });
    await vi.runAllTimersAsync();

    expect(propsHistory).toEqual([
      { appearance: { theme: 'dark' } },
      { appearance: { theme: 'light' } },
      { appearance: { theme: 'purple' } },
      { appearance: { theme: 'yellow' } },
      { appearance: { theme: 'red' } },
      { appearance: { theme: 'blue' } },
      { appearance: { theme: 'green' } },
      { appearance: { theme: 'white' } },
    ]);
  });

  it('handles multiple resource listeners', async () => {
    const listenerCallHistory: Array<Resources> = [];
    const addedListeners: Map<(payload: Resources) => void, { unsubscribe: UnsubscribeCallback }> = new Map();

    const dummyClerkJS = {
      addListener: (listener: (payload: Resources) => void) => {
        const unsubscribe = () => {
          addedListeners.delete(listener);
        };
        addedListeners.set(listener, { unsubscribe });
        return unsubscribe;
      },
    };

    const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_xxx' });
    (isomorphicClerk as any).clerkjs = dummyClerkJS as any;

    const unsubscribe1 = isomorphicClerk.addListener(payload => listenerCallHistory.push(payload));
    const unsubscribe2 = isomorphicClerk.addListener(payload => listenerCallHistory.push(payload));

    // Unsubscribe one listener before ClerkJS is loaded
    unsubscribe1();

    vi.spyOn(isomorphicClerk, 'loaded', 'get').mockReturnValue(true);
    isomorphicClerk.emitLoaded();
    const unsubscribe3 = isomorphicClerk.addListener(payload => listenerCallHistory.push(payload));

    // Simulate ClerkJS triggering the listeners
    const mockPayload = {
      user: { id: 'user_xxx' },
      session: { id: 'sess_xxx' },
      client: { id: 'client_xxx' },
      organization: undefined,
    } as Resources;
    addedListeners.forEach((_, listener) => listener(mockPayload));

    expect(listenerCallHistory).toEqual([mockPayload, mockPayload]);
    expect(listenerCallHistory.length).toBe(2);

    // Unsubscribe all remaining listeners
    unsubscribe2();
    unsubscribe3();
    listenerCallHistory.length = 0;
    addedListeners.forEach((_, listener) => listener(mockPayload));

    expect(listenerCallHistory).toEqual([]);
    expect(listenerCallHistory.length).toBe(0);
  });

  it('queues __internal_handleResourceCallback until clerk-js has loaded', async () => {
    const signInOrUp = {} as unknown as SignInResource;
    const params: HandleOAuthCallbackParams = { signInUrl: '/sign-in' };
    const customNavigate = vi.fn();
    const handleResourceCallback = vi.fn();
    const clerkjs = {
      addListener: vi.fn(),
      loaded: true,
      __internal_handleResourceCallback: handleResourceCallback,
    } satisfies Pick<BrowserClerk, 'addListener' | 'loaded' | '__internal_handleResourceCallback'>;
    const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });

    await isomorphicClerk.__internal_handleResourceCallback(signInOrUp, params, customNavigate);

    expect(handleResourceCallback).not.toHaveBeenCalled();

    (isomorphicClerk as any).replayInterceptedInvocations(clerkjs);

    expect(handleResourceCallback).toHaveBeenCalledWith(signInOrUp, params, customNavigate);
  });

  // Regression: a call queued before clerk-js loads is replayed by
  // `replayInterceptedInvocations`, whose loop discards whatever its callbacks
  // return. The queued copy therefore has no caller left to reject to -- the
  // original `await` resolved the moment the call was queued -- so without its
  // own rejection handler a failed resume becomes an unhandled rejection in the
  // host app. Asserting that `catch` is attached, rather than waiting for the
  // symptom, keeps the check deterministic under fake timers.
  it('attaches a rejection handler to __internal_resumeAfterProtectCheck when it is queued until clerk-js has loaded', async () => {
    const params = { continuation: 'transfer_to_sign_up' } as const;
    const catchSpy = vi.fn();
    const resumeAfterProtectCheck = vi.fn().mockReturnValue({ catch: catchSpy });
    const clerkjs = {
      addListener: vi.fn(),
      loaded: true,
      __internal_resumeAfterProtectCheck: resumeAfterProtectCheck,
    } as unknown as BrowserClerk;
    const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });

    const customNavigate = vi.fn();

    await isomorphicClerk.__internal_resumeAfterProtectCheck(params, customNavigate);

    expect(resumeAfterProtectCheck).not.toHaveBeenCalled();

    (isomorphicClerk as any).replayInterceptedInvocations(clerkjs);

    expect(resumeAfterProtectCheck).toHaveBeenCalledWith(params, customNavigate);
    expect(catchSpy).toHaveBeenCalledTimes(1);
  });

  it('attaches a rejection handler to __internal_resumeAfterProtectCheck after clerk-js has loaded', async () => {
    const params = { continuation: 'transfer_to_sign_up' } as const;
    const catchSpy = vi.fn();
    const resumeAfterProtectCheck = vi.fn().mockReturnValue({ catch: catchSpy });
    const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });

    (isomorphicClerk as any).clerkjs = {
      loaded: true,
      __internal_resumeAfterProtectCheck: resumeAfterProtectCheck,
    } as unknown as BrowserClerk;

    const customNavigate = vi.fn();

    await isomorphicClerk.__internal_resumeAfterProtectCheck(params, customNavigate);

    // The navigator is the component router's; dropping it falls back to Clerk.navigate,
    // which resolves component-relative destinations against the origin instead.
    expect(resumeAfterProtectCheck).toHaveBeenCalledWith(params, customNavigate);
    expect(catchSpy).toHaveBeenCalledTimes(1);
  });

  // This wrapper is always defined on IsomorphicClerk, so it cannot itself signal whether the
  // loaded runtime supports the call. An older clerk-js has no such method, and calling straight
  // through would throw a TypeError at a host caller instead of doing nothing.
  it('does nothing when the loaded clerk-js predates __internal_resumeAfterProtectCheck', async () => {
    const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });

    (isomorphicClerk as any).clerkjs = { loaded: true } as unknown as BrowserClerk;

    await expect(
      isomorphicClerk.__internal_resumeAfterProtectCheck({ continuation: 'transfer_to_sign_up' }),
    ).resolves.toBeUndefined();
  });

  it('does nothing when clerk-js predates OAuth device verification mounting', () => {
    const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
    const node = document.createElement('div');

    isomorphicClerk.__internal_mountOAuthDeviceVerification(node);

    expect(() =>
      (isomorphicClerk as any).replayInterceptedInvocations({
        addListener: vi.fn(),
        loaded: true,
      } as unknown as BrowserClerk),
    ).not.toThrow();
    expect(() => isomorphicClerk.__internal_mountOAuthDeviceVerification(node)).not.toThrow();
    expect(() => isomorphicClerk.__internal_unmountOAuthDeviceVerification(node)).not.toThrow();
  });

  it('calls __internal_handleResourceCallback immediately after clerk-js has loaded', async () => {
    const signInOrUp = {} as unknown as SignInResource;
    const params: HandleOAuthCallbackParams = { signInUrl: '/sign-in' };
    const customNavigate = vi.fn();
    const handleResourceCallback = vi.fn().mockResolvedValue('done');
    const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });

    (isomorphicClerk as any).clerkjs = {
      loaded: true,
      __internal_handleResourceCallback: handleResourceCallback,
    } satisfies Pick<BrowserClerk, 'loaded' | '__internal_handleResourceCallback'>;

    await expect(isomorphicClerk.__internal_handleResourceCallback(signInOrUp, params, customNavigate)).resolves.toBe(
      'done',
    );
    expect(handleResourceCallback).toHaveBeenCalledWith(signInOrUp, params, customNavigate);
  });

  describe.each(
    (() => {
      const signInOrUp = {} as unknown as SignInResource;
      const params: HandleOAuthCallbackParams = { signInUrl: '/sign-in' };
      const customNavigate = vi.fn();
      const redirectArgs = [params, customNavigate] as const;
      const oneTapArgs = [signInOrUp, params, customNavigate] as const;
      return [
        {
          method: 'handleRedirectCallback' as const,
          args: redirectArgs,
          invoke: (clerk: IsomorphicClerk) => clerk.handleRedirectCallback(...redirectArgs),
        },
        {
          method: 'handleGoogleOneTapCallback' as const,
          args: oneTapArgs,
          invoke: (clerk: IsomorphicClerk) => clerk.handleGoogleOneTapCallback(...oneTapArgs),
        },
      ];
    })(),
  )('$method', ({ method, args, invoke }) => {
    function createLoadedClerk(delegate: Mock) {
      const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
      (isomorphicClerk as any).clerkjs = { loaded: true, addListener: vi.fn(), [method]: delegate };
      return isomorphicClerk;
    }

    function trackSettled(promise: Promise<unknown>) {
      const state = { settled: false };
      promise.then(
        () => (state.settled = true),
        () => (state.settled = true),
      );
      return state;
    }

    it('forwards every argument to clerk-js and resolves with its result after clerk-js has loaded', async () => {
      const delegate = vi.fn().mockResolvedValue('done');
      const isomorphicClerk = createLoadedClerk(delegate);

      await expect(invoke(isomorphicClerk)).resolves.toBe('done');
      expect(delegate).toHaveBeenCalledTimes(1);
      expect(delegate).toHaveBeenCalledWith(...args);
    });

    it('does not settle while clerk-js is still handling the callback', async () => {
      let finish!: (value: unknown) => void;
      const delegate = vi.fn().mockReturnValue(new Promise(resolve => (finish = resolve)));
      const isomorphicClerk = createLoadedClerk(delegate);

      const result = invoke(isomorphicClerk);
      const state = trackSettled(result);
      await vi.advanceTimersByTimeAsync(0);

      expect(state.settled).toBe(false);

      finish('done');

      await expect(result).resolves.toBe('done');
    });

    it('rejects with the error clerk-js rejects with', async () => {
      const error = new Error('callback failed');
      const delegate = vi.fn().mockRejectedValue(error);
      const isomorphicClerk = createLoadedClerk(delegate);

      await expect(invoke(isomorphicClerk)).rejects.toBe(error);
    });

    it('waits for clerk-js to load, then forwards every argument and settles with its result', async () => {
      const delegate = vi.fn().mockResolvedValue('done');
      const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });

      const result = invoke(isomorphicClerk);
      const state = trackSettled(result);
      await vi.advanceTimersByTimeAsync(0);

      expect(delegate).not.toHaveBeenCalled();
      expect(state.settled).toBe(false);

      (isomorphicClerk as any).replayInterceptedInvocations({ loaded: true, addListener: vi.fn(), [method]: delegate });

      await expect(result).resolves.toBe('done');
      expect(delegate).toHaveBeenCalledTimes(1);
      expect(delegate).toHaveBeenCalledWith(...args);
    });
  });

  describe('handleRedirectCallback calls that overlap', () => {
    const firstParams: HandleOAuthCallbackParams = { signInUrl: '/first' };
    const secondParams: HandleOAuthCallbackParams = { signInUrl: '/second' };

    function createClerkJS(delegate: Mock) {
      return { loaded: true, addListener: vi.fn(), handleRedirectCallback: delegate };
    }

    it('makes one clerk-js call for calls made before clerk-js loads and settles them with its result', async () => {
      const delegate = vi.fn().mockResolvedValue('done');
      const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });

      const first = isomorphicClerk.handleRedirectCallback(firstParams);
      const second = isomorphicClerk.handleRedirectCallback(secondParams);

      (isomorphicClerk as any).replayInterceptedInvocations(createClerkJS(delegate));

      await expect(first).resolves.toBe('done');
      await expect(second).resolves.toBe('done');
      expect(delegate).toHaveBeenCalledTimes(1);
      expect(delegate).toHaveBeenCalledWith(firstParams);
    });

    it('makes one clerk-js call for a call made while clerk-js is still handling an earlier one', async () => {
      let finish!: (value: unknown) => void;
      const delegate = vi.fn().mockReturnValue(new Promise(resolve => (finish = resolve)));
      const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
      (isomorphicClerk as any).clerkjs = createClerkJS(delegate);

      const first = isomorphicClerk.handleRedirectCallback(firstParams);
      await vi.advanceTimersByTimeAsync(0);
      const second = isomorphicClerk.handleRedirectCallback(secondParams);
      await vi.advanceTimersByTimeAsync(0);

      finish('done');

      await expect(first).resolves.toBe('done');
      await expect(second).resolves.toBe('done');
      expect(delegate).toHaveBeenCalledTimes(1);
      expect(delegate).toHaveBeenCalledWith(firstParams);
    });

    it('makes a new clerk-js call once the earlier one has finished', async () => {
      const delegate = vi.fn().mockResolvedValue('done');
      const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
      (isomorphicClerk as any).clerkjs = createClerkJS(delegate);

      await expect(isomorphicClerk.handleRedirectCallback(firstParams)).resolves.toBe('done');
      await expect(isomorphicClerk.handleRedirectCallback(secondParams)).resolves.toBe('done');
      expect(delegate).toHaveBeenCalledTimes(2);
      expect(delegate).toHaveBeenLastCalledWith(secondParams);
    });

    it('makes a new clerk-js call once the earlier one has failed', async () => {
      const error = new Error('callback failed');
      const delegate = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce('done');
      const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
      (isomorphicClerk as any).clerkjs = createClerkJS(delegate);

      await expect(isomorphicClerk.handleRedirectCallback(firstParams)).rejects.toBe(error);
      await expect(isomorphicClerk.handleRedirectCallback(secondParams)).resolves.toBe('done');
      expect(delegate).toHaveBeenCalledTimes(2);
      expect(delegate).toHaveBeenLastCalledWith(secondParams);
    });
  });

  describe('a headless Clerk instance whose load failed', () => {
    function createFailingHeadlessClerk({ finishesBeforeLoadRejects = false, throwingListener = false } = {}) {
      const eventBus = createClerkEventBus();
      let status = 'loading';
      eventBus.prioritizedOn(clerkEvents.Status, next => (status = next));
      const clerkjs = {
        get loaded() {
          return status === 'ready' || status === 'degraded';
        },
        get status() {
          return status;
        },
        load: vi.fn(() => {
          eventBus.emit(clerkEvents.Status, 'error');
          if (finishesBeforeLoadRejects) {
            eventBus.emit(clerkEvents.Status, 'ready');
          }
          return Promise.reject(new Error('Unsupported app version'));
        }),
        on: eventBus.on,
        off: eventBus.off,
        addListener: vi.fn(() => {
          if (throwingListener) {
            throw new Error('listener failed');
          }
        }),
        finishLoad: (next: 'ready' | 'degraded' = 'ready') => eventBus.emit(clerkEvents.Status, next),
      };
      const isomorphicClerk = new IsomorphicClerk({
        publishableKey: 'pk_test_XXX',
        Clerk: clerkjs as any,
        experimental: { runtimeEnvironment: 'headless' },
      });
      return { clerkjs, isomorphicClerk };
    }

    it('replays the queued calls once when clerk-js finishes loading the same instance', async () => {
      const { clerkjs, isomorphicClerk } = createFailingHeadlessClerk();
      const statuses: string[] = [];
      isomorphicClerk.on('status', status => statuses.push(status));
      isomorphicClerk.addListener(vi.fn());
      await vi.advanceTimersByTimeAsync(0);

      expect(isomorphicClerk.status).toBe('error');
      expect(clerkjs.addListener).not.toHaveBeenCalled();

      clerkjs.finishLoad();
      await vi.advanceTimersByTimeAsync(0);
      clerkjs.finishLoad();
      await vi.advanceTimersByTimeAsync(0);

      expect(isomorphicClerk.status).toBe('ready');
      expect(isomorphicClerk.loaded).toBe(true);
      expect(clerkjs.addListener).toHaveBeenCalledTimes(1);
      expect(statuses).toContain('ready');
    });

    it('replays the queued calls when clerk-js finished loading before the failure was handled', async () => {
      const { clerkjs, isomorphicClerk } = createFailingHeadlessClerk({ finishesBeforeLoadRejects: true });
      isomorphicClerk.addListener(vi.fn());
      await vi.advanceTimersByTimeAsync(0);

      expect(isomorphicClerk.status).toBe('ready');
      expect(clerkjs.addListener).toHaveBeenCalledTimes(1);
    });

    it('replays once when the replay after a successful load throws', async () => {
      const eventBus = createClerkEventBus();
      let status = 'loading';
      eventBus.prioritizedOn(clerkEvents.Status, next => (status = next));
      const clerkjs = {
        get loaded() {
          return status === 'ready';
        },
        get status() {
          return status;
        },
        load: vi.fn(() => {
          eventBus.emit(clerkEvents.Status, 'ready');
          return Promise.resolve();
        }),
        on: eventBus.on,
        off: eventBus.off,
        addListener: vi.fn(() => {
          throw new Error('listener failed');
        }),
      };
      const isomorphicClerk = new IsomorphicClerk({
        publishableKey: 'pk_test_XXX',
        Clerk: clerkjs as any,
        experimental: { runtimeEnvironment: 'headless' },
      });
      isomorphicClerk.addListener(vi.fn());
      await vi.advanceTimersByTimeAsync(0);

      expect(clerkjs.addListener).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['after the failure was handled', false],
      ['before the failure was handled', true],
    ])('reports an error when the replay throws for a load that finished %s', async (_, finishesBeforeLoadRejects) => {
      const { clerkjs, isomorphicClerk } = createFailingHeadlessClerk({
        finishesBeforeLoadRejects,
        throwingListener: true,
      });
      const statuses: string[] = [];
      isomorphicClerk.on('status', status => statuses.push(status));
      isomorphicClerk.addListener(vi.fn());
      await vi.advanceTimersByTimeAsync(0);

      if (!finishesBeforeLoadRejects) {
        clerkjs.finishLoad();
        await vi.advanceTimersByTimeAsync(0);
      }

      expect(clerkjs.addListener).toHaveBeenCalledTimes(1);
      expect(statuses.at(-1)).toBe('error');
    });

    it('waits while clerk-js is still failing', async () => {
      const { clerkjs, isomorphicClerk } = createFailingHeadlessClerk();
      isomorphicClerk.addListener(vi.fn());
      await vi.advanceTimersByTimeAsync(0);

      clerkjs.finishLoad('error' as 'ready');
      await vi.advanceTimersByTimeAsync(0);

      expect(isomorphicClerk.status).toBe('error');
      expect(clerkjs.addListener).not.toHaveBeenCalled();
    });

    it('lets every other status listener on clerk-js see the finished load', async () => {
      const { clerkjs } = createFailingHeadlessClerk();
      await vi.advanceTimersByTimeAsync(0);
      const laterListener = vi.fn();
      clerkjs.on('status', laterListener);

      clerkjs.finishLoad();

      expect(laterListener).toHaveBeenCalledWith('ready');
    });
  });

  describe('__internal_* URL precedence', () => {
    it('__internal_clerkJSUrl causes script loading even when Clerk prop is provided', async () => {
      const mockClerkCtor = vi.fn().mockImplementation(() => ({
        load: vi.fn().mockResolvedValue(undefined),
        loaded: false,
      }));
      // Make the mock pass the isConstructor check
      mockClerkCtor.prototype = {};

      const clerk = new IsomorphicClerk({
        publishableKey: 'pk_test_XXX',
        Clerk: mockClerkCtor as any,
        __internal_clerkJSUrl: 'https://staging.clerk.com/clerk.js',
      });

      // Trigger loading by accessing the private method
      await (clerk as any).getClerkJsEntryChunk();

      // Should load from URL, not use the bundled constructor
      expect(loadClerkJSScript).toHaveBeenCalled();
      expect(mockClerkCtor).not.toHaveBeenCalled();
    });

    it('__internal_clerkUIUrl causes script loading even when ui.ClerkUI prop is provided', async () => {
      const mockClerkUI = vi.fn();

      const clerk = new IsomorphicClerk({
        publishableKey: 'pk_test_XXX',
        ui: { ClerkUI: mockClerkUI } as any,
        __internal_clerkUIUrl: 'https://staging.clerk.com/clerk-ui.js',
      });

      const result = await (clerk as any).getClerkUIEntryChunk();

      // Should load from URL, not return the bundled ClerkUI
      expect(loadClerkUIScript).toHaveBeenCalled();
      expect(result).not.toBe(mockClerkUI);
    });

    it('Clerk prop is used when no __internal_clerkJSUrl is set', async () => {
      const mockInstance = {
        load: vi.fn().mockResolvedValue(undefined),
        loaded: false,
      };
      const mockClerkCtor = vi.fn().mockImplementation(function () {
        return mockInstance;
      });
      mockClerkCtor.prototype = {};

      const clerk = new IsomorphicClerk({
        publishableKey: 'pk_test_XXX',
        Clerk: mockClerkCtor as any,
      });

      await (clerk as any).getClerkJsEntryChunk();

      // Should use the bundled constructor, not load from URL
      expect(loadClerkJSScript).not.toHaveBeenCalled();
      expect(mockClerkCtor).toHaveBeenCalled();
    });

    it('ui.ClerkUI is used when no __internal_clerkUIUrl is set', async () => {
      const mockClerkUI = vi.fn();

      const clerk = new IsomorphicClerk({
        publishableKey: 'pk_test_XXX',
        ui: { ClerkUI: mockClerkUI } as any,
      });

      const result = await (clerk as any).getClerkUIEntryChunk();

      // Should return the bundled ClerkUI, not load from URL
      expect(loadClerkUIScript).not.toHaveBeenCalled();
      expect(result).toBe(mockClerkUI);
    });
  });

  describe('shouldLoadUi across SDK scenarios', () => {
    // Helper to run getEntryChunks and return what clerk.load was called with
    async function runGetEntryChunks(options: Record<string, any>) {
      const mockLoad = vi.fn().mockResolvedValue(undefined);
      const mockClerkInstance = options.Clerk || {
        load: mockLoad,
        loaded: false,
      };
      if (options.Clerk) {
        options.Clerk.load = mockLoad;
        options.Clerk.loaded = false;
      }

      (global as any).Clerk = mockClerkInstance;

      const clerk = new IsomorphicClerk({
        publishableKey: 'pk_test_XXX',
        ...options,
      });

      await (clerk as any).getEntryChunks();

      return { mockLoad };
    }

    // ─── @clerk/react, @clerk/nextjs, @clerk/react-router, @clerk/tanstack-react-start ───
    // These SDKs: no Clerk prop, no ui prop, standardBrowser omitted (undefined)
    // shouldLoadUi = (undefined !== false && !undefined) || !!undefined = (true && true) || false = true
    // → loads UI from CDN
    it('loads UI from CDN when no Clerk, no ui, standardBrowser omitted (nextjs/react-router/tanstack)', async () => {
      const { mockLoad } = await runGetEntryChunks({});

      expect(loadClerkUIScript).toHaveBeenCalled();
      await expect(mockLoad.mock.calls[0][0].ui.ClerkUI).resolves.toBe((global as any).__internal_ClerkUICtor);
    });

    // ─── @clerk/react with bundled ui prop (e.g. user passes ui={ui} from @clerk/ui) ───
    // These SDKs: no Clerk prop, ui with ClerkUI, standardBrowser omitted
    // shouldLoadUi = (true && true) || true = true
    // → getClerkUIEntryChunk returns the bundled ClerkUI (no CDN)
    it('uses bundled ClerkUI when ui prop is passed without Clerk instance (react with ui prop)', async () => {
      const mockClerkUI = vi.fn();
      const { mockLoad } = await runGetEntryChunks({
        ui: { ClerkUI: mockClerkUI },
      });

      expect(loadClerkUIScript).not.toHaveBeenCalled();
      expect(mockLoad).toHaveBeenCalledWith(
        expect.objectContaining({
          ui: expect.objectContaining({
            ClerkUI: mockClerkUI,
          }),
        }),
      );
    });

    // ─── @clerk/expo (native mode) ───
    // Expo native: Clerk instance, no ui prop, standardBrowser: false
    // shouldLoadUi = (false !== false && ...) || !!undefined = false || false = false
    // → no UI loaded (correct: native apps don't render prebuilt UI)
    it('does not load UI for Expo native (Clerk instance, no ui, standardBrowser: false)', async () => {
      const mockClerkInstance = {} as any;
      const { mockLoad } = await runGetEntryChunks({
        Clerk: mockClerkInstance,
        standardBrowser: false,
      });

      expect(loadClerkUIScript).not.toHaveBeenCalled();
      expect(mockLoad).toHaveBeenCalledWith(
        expect.objectContaining({
          ui: expect.objectContaining({
            ClerkUI: undefined,
          }),
        }),
      );
    });

    // ─── @clerk/expo (web mode) ───
    // Expo web: Clerk is null, no ui prop, standardBrowser: true
    // shouldLoadUi = (true !== false && !null) || false = (true && true) || false = true
    // → loads UI from CDN (correct: web mode uses normal browser flow)
    it('loads UI from CDN for Expo web (Clerk: null, standardBrowser: true)', async () => {
      const { mockLoad } = await runGetEntryChunks({
        Clerk: null,
        standardBrowser: true,
      });

      expect(loadClerkUIScript).toHaveBeenCalled();
      await expect(mockLoad.mock.calls[0][0].ui.ClerkUI).resolves.toBe((global as any).__internal_ClerkUICtor);
    });

    // ─── @clerk/chrome-extension (without syncHost) ───
    // No syncHost: Clerk instance, ui with ClerkUI, standardBrowser: true
    // shouldLoadUi = (true && !instance) || true = false || true = true
    // → uses bundled ClerkUI (no CDN)
    it('uses bundled ClerkUI for chrome-extension without syncHost (standardBrowser: true)', async () => {
      const mockClerkUI = vi.fn();
      const mockClerkInstance = {} as any;
      const { mockLoad } = await runGetEntryChunks({
        Clerk: mockClerkInstance,
        ui: { ClerkUI: mockClerkUI },
        standardBrowser: true,
      });

      expect(loadClerkUIScript).not.toHaveBeenCalled();
      expect(mockLoad).toHaveBeenCalledWith(
        expect.objectContaining({
          ui: expect.objectContaining({
            ClerkUI: mockClerkUI,
          }),
        }),
      );
    });

    // ─── @clerk/chrome-extension (with syncHost) ───
    // With syncHost: Clerk instance, ui with ClerkUI, standardBrowser: false
    // shouldLoadUi = (false !== false && ...) || !!ClerkUI = false || true = true
    // → uses bundled ClerkUI (no CDN)
    it('uses bundled ClerkUI for chrome-extension with syncHost (standardBrowser: false)', async () => {
      const mockClerkUI = vi.fn();
      const mockClerkInstance = {} as any;
      const { mockLoad } = await runGetEntryChunks({
        Clerk: mockClerkInstance,
        ui: { ClerkUI: mockClerkUI },
        standardBrowser: false,
      });

      expect(loadClerkUIScript).not.toHaveBeenCalled();
      expect(mockLoad).toHaveBeenCalledWith(
        expect.objectContaining({
          ui: expect.objectContaining({
            ClerkUI: mockClerkUI,
          }),
        }),
      );
    });

    // ─── Clerk instance provided, no ui prop, standardBrowser: true ───
    // shouldLoadUi = (true && !instance) || false = false || false = false
    // → no UI loaded (correct: Clerk instance without bundled UI, no CDN attempt)
    it('does not load UI when Clerk instance provided without ui prop (standardBrowser: true)', async () => {
      const mockClerkInstance = {} as any;
      const { mockLoad } = await runGetEntryChunks({
        Clerk: mockClerkInstance,
        standardBrowser: true,
      });

      expect(loadClerkUIScript).not.toHaveBeenCalled();
      expect(mockLoad).toHaveBeenCalledWith(
        expect.objectContaining({
          ui: expect.objectContaining({
            ClerkUI: undefined,
          }),
        }),
      );
    });

    // ─── ui prop passed as server marker (no ClerkUI), no Clerk instance ───
    // RSC react-server export may provide ui without ClerkUI initially
    // shouldLoadUi = (true && true) || false = true
    // → getClerkUIEntryChunk is called, but uiProp exists without ClerkUI → returns undefined (skips CDN)
    it('skips CDN when ui prop exists without ClerkUI (server marker object)', async () => {
      const { mockLoad } = await runGetEntryChunks({
        ui: { __brand: '__clerkUI', version: '1.0.0' },
      });

      expect(loadClerkUIScript).not.toHaveBeenCalled();
      expect(mockLoad).toHaveBeenCalledWith(
        expect.objectContaining({
          ui: expect.objectContaining({
            ClerkUI: undefined,
          }),
        }),
      );
    });
  });

  describe('loading clerk-ui alongside clerk-js', () => {
    function stubClerkJs(loaded = false) {
      const clerkjs = {
        loaded,
        status: loaded ? 'ready' : 'loading',
        addListener: vi.fn(),
        buildSignInUrl: vi.fn(() => '/sign-in'),
        session: { getToken: vi.fn().mockResolvedValue('session-token') },
        load: vi.fn((_options: { ui: { ClerkUI?: unknown } }) => {
          clerkjs.loaded = true;
          clerkjs.status = 'ready';
          return Promise.resolve();
        }),
      };
      (global as any).Clerk = clerkjs;
      return clerkjs;
    }

    it('calls clerk.load while the clerk-ui script is still downloading', async () => {
      const clerkjs = stubClerkJs();
      const uiScript = createDeferredPromise();
      vi.mocked(loadClerkUIScript).mockReturnValueOnce(uiScript.promise as Promise<null>);

      new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
      await vi.advanceTimersByTimeAsync(0);

      expect(clerkjs.load).toHaveBeenCalledTimes(1);
      const { ClerkUI } = clerkjs.load.mock.calls[0][0].ui;
      uiScript.resolve(null);
      await expect(ClerkUI).resolves.toBe((global as any).__internal_ClerkUICtor);
    });

    it('replays queued calls as soon as clerk-js loads, while the clerk-ui script is still downloading', async () => {
      const clerkjs = stubClerkJs();
      vi.mocked(loadClerkUIScript).mockReturnValueOnce(new Promise<null>(() => {}));

      const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
      const listener = vi.fn();
      isomorphicClerk.addListener(listener);
      isomorphicClerk.buildSignInUrl();
      await vi.advanceTimersByTimeAsync(0);

      expect(isomorphicClerk.loaded).toBe(true);
      expect(isomorphicClerk.status).toBe('ready');
      expect(clerkjs.addListener.mock.calls[0][0]).toBe(listener);
      expect(clerkjs.buildSignInUrl).toHaveBeenCalledTimes(1);
      await expect(isomorphicClerk.session?.getToken()).resolves.toBe('session-token');
    });

    it('starts the clerk-ui script before the clerk-js script has loaded', async () => {
      stubClerkJs();
      const jsScript = createDeferredPromise();
      vi.mocked(loadClerkJSScript).mockReturnValueOnce(jsScript.promise as Promise<null>);

      new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
      await vi.advanceTimersByTimeAsync(0);

      expect(loadClerkUIScript).toHaveBeenCalledTimes(1);
      jsScript.resolve(null);
      await vi.advanceTimersByTimeAsync(0);
    });

    it('passes no ClerkUI and loads no clerk-ui script when prefetchUI is false', async () => {
      const clerkjs = stubClerkJs();

      new IsomorphicClerk({ publishableKey: 'pk_test_XXX', prefetchUI: false });
      await vi.advanceTimersByTimeAsync(0);

      expect(loadClerkUIScript).not.toHaveBeenCalled();
      expect(clerkjs.load).toHaveBeenCalledTimes(1);
      expect(clerkjs.load.mock.calls[0][0].ui.ClerkUI).toBeUndefined();
    });

    it('passes the bundled ClerkUI itself and loads no clerk-ui script', async () => {
      const clerkjs = stubClerkJs();
      const BundledClerkUI = vi.fn();

      new IsomorphicClerk({ publishableKey: 'pk_test_XXX', ui: { ClerkUI: BundledClerkUI } as any });
      await vi.advanceTimersByTimeAsync(0);

      expect(loadClerkUIScript).not.toHaveBeenCalled();
      expect(clerkjs.load).toHaveBeenCalledTimes(1);
      expect(clerkjs.load.mock.calls[0][0].ui.ClerkUI).toBe(BundledClerkUI);
    });

    it('loads no clerk-ui script when clerk-js has already loaded', async () => {
      const clerkjs = stubClerkJs(true);

      new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
      await vi.advanceTimersByTimeAsync(0);

      expect(loadClerkUIScript).not.toHaveBeenCalled();
      expect(clerkjs.load).not.toHaveBeenCalled();
    });

    describe('when a script or clerk.load fails', () => {
      const unhandledRejections: unknown[] = [];
      const onUnhandledRejection = (reason: unknown) => unhandledRejections.push(reason);

      beforeEach(() => {
        vi.useRealTimers();
        unhandledRejections.length = 0;
        process.on('unhandledRejection', onUnhandledRejection);
        vi.spyOn(console, 'error').mockImplementation(() => {});
      });

      afterEach(() => {
        process.off('unhandledRejection', onUnhandledRejection);
        vi.mocked(console.error).mockRestore();
        vi.useFakeTimers();
      });

      const settle = () => new Promise(resolve => setTimeout(resolve, 0));

      it('keeps the clerk-js status, replays queued calls and logs once when clerk-ui fails while clerk-js is still downloading', async () => {
        const clerkjs = stubClerkJs();
        const jsScript = createDeferredPromise();
        vi.mocked(loadClerkJSScript).mockReturnValueOnce(jsScript.promise as Promise<null>);
        vi.mocked(loadClerkUIScript).mockRejectedValueOnce(new Error('Failed to load Clerk UI'));

        const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
        isomorphicClerk.addListener(vi.fn());
        await settle();
        jsScript.resolve(null);
        await settle();

        expect(isomorphicClerk.status).toBe('ready');
        expect(isomorphicClerk.loaded).toBe(true);
        expect(clerkjs.addListener).toHaveBeenCalledTimes(1);
        expect(console.error).toHaveBeenCalledTimes(1);
        expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Failed to load Clerk UI'));
        expect(unhandledRejections).toEqual([]);
      });

      it('keeps the clerk-js status, replays queued calls and logs once when clerk-ui fails after clerk-js has loaded', async () => {
        const clerkjs = stubClerkJs();
        const uiScript = createDeferredPromise();
        vi.mocked(loadClerkUIScript).mockReturnValueOnce(uiScript.promise as Promise<null>);

        const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
        isomorphicClerk.addListener(vi.fn());
        await settle();
        expect(isomorphicClerk.loaded).toBe(true);
        uiScript.reject(new Error('Failed to load Clerk UI'));
        await settle();

        expect(isomorphicClerk.status).toBe('ready');
        expect(clerkjs.addListener).toHaveBeenCalledTimes(1);
        expect(console.error).toHaveBeenCalledTimes(1);
        expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Failed to load Clerk UI'));
        expect(unhandledRejections).toEqual([]);
      });

      it('reports an error and replays nothing when clerk.load rejects', async () => {
        const clerkjs = stubClerkJs();
        clerkjs.load.mockRejectedValueOnce(new Error('Failed to load Clerk'));

        const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
        isomorphicClerk.addListener(vi.fn());
        await settle();

        expect(isomorphicClerk.status).toBe('error');
        expect(isomorphicClerk.loaded).toBe(false);
        expect(clerkjs.addListener).not.toHaveBeenCalled();
        expect(console.error).toHaveBeenCalledTimes(1);
        expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Failed to load Clerk'));
        expect(unhandledRejections).toEqual([]);
      });

      it('reports an error and leaves no unhandled rejection when clerk-js failed first', async () => {
        stubClerkJs();
        const uiScript = createDeferredPromise();
        uiScript.promise.catch(() => {});
        vi.mocked(loadClerkJSScript).mockRejectedValueOnce(new Error('Failed to load Clerk JS'));
        vi.mocked(loadClerkUIScript).mockReturnValueOnce(uiScript.promise as Promise<null>);

        const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
        await settle();
        uiScript.reject(new Error('Failed to load Clerk UI'));
        await settle();

        expect(isomorphicClerk.status).toBe('error');
        expect(console.error).toHaveBeenCalledTimes(1);
        expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Failed to load Clerk JS'));
        expect(unhandledRejections).toEqual([]);
      });
    });
  });

  describe('__internal_windowNavigate', () => {
    let originalLocation: Location;
    let hrefSetter: Mock<(value: unknown) => void>;
    let warnSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      originalLocation = window.location;
      hrefSetter = vi.fn<(value: unknown) => void>();
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: new Proxy(
          { href: 'https://example.com/' },
          {
            set: (target, prop, value) => {
              if (prop === 'href') {
                hrefSetter(value);
              }
              (target as any)[prop] = value;
              return true;
            },
          },
        ),
      });
      warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
      Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
      warnSpy.mockRestore();
    });

    it('delegates to clerk-js when the navigation chokepoint is available', () => {
      const navigate = vi.fn();
      const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
      (isomorphicClerk as any).clerkjs = { __internal_windowNavigate: navigate };

      isomorphicClerk.__internal_windowNavigate('/sign-in', { useStaticAllowlistOnly: true });

      expect(navigate).toHaveBeenCalledWith('/sign-in', { useStaticAllowlistOnly: true });
      expect(hrefSetter).not.toHaveBeenCalled();
    });

    it('falls back to navigation when clerk-js is older and lacks the chokepoint', () => {
      const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
      // An older clerk-js that does not expose __internal_windowNavigate.
      (isomorphicClerk as any).clerkjs = {};

      isomorphicClerk.__internal_windowNavigate('/sign-in');

      expect(hrefSetter).toHaveBeenCalledWith('https://example.com/sign-in');
      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('fallback honors the customer-supplied allowedRedirectProtocols option', () => {
      const isomorphicClerk = new IsomorphicClerk({
        publishableKey: 'pk_test_XXX',
        allowedRedirectProtocols: ['slack:'],
      });
      (isomorphicClerk as any).clerkjs = {};

      isomorphicClerk.__internal_windowNavigate('slack://channel/123');

      expect(hrefSetter).toHaveBeenCalledWith('slack://channel/123');
      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('fallback fails closed for disallowed protocols', () => {
      const isomorphicClerk = new IsomorphicClerk({ publishableKey: 'pk_test_XXX' });
      (isomorphicClerk as any).clerkjs = {};

      isomorphicClerk.__internal_windowNavigate('javascript:alert(1)');

      expect(hrefSetter).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    it('fallback ignores customer protocols when useStaticAllowlistOnly is set', () => {
      const isomorphicClerk = new IsomorphicClerk({
        publishableKey: 'pk_test_XXX',
        allowedRedirectProtocols: ['slack:'],
      });
      (isomorphicClerk as any).clerkjs = {};

      isomorphicClerk.__internal_windowNavigate('slack://channel/123', { useStaticAllowlistOnly: true });

      expect(hrefSetter).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledTimes(1);
    });
  });
});
