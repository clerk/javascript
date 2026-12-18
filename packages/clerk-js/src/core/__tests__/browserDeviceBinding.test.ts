import type { EnvironmentJSON } from '@clerk/shared/types';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { debugLogger } from '@/utils/debug';

import {
  __internal_resetBrowserDeviceBindingStorage,
  applyBrowserDeviceProofAttachment,
  attachBrowserDeviceBinding,
  BrowserDeviceBindingSigner,
  type BrowserDeviceKeyRecord,
  DEVICE_BINDING_DB_NAME,
  DEVICE_BINDING_LOCK_PREFIX,
  DEVICE_BINDING_NONCE_STORAGE_PREFIX,
  DEVICE_BINDING_NONE_QUERY_PARAM,
  DEVICE_BINDING_NONE_VALUE,
  DEVICE_BINDING_QUERY_PARAM,
  DEVICE_BINDING_STORE_NAME,
  isBrowserDeviceBindingRuntime,
} from '../browserDeviceBinding';
import { Clerk } from '../clerk';
import { createFapiClient } from '../fapiClient';
import { Environment } from '../resources/Environment';

const FRONTEND_API = 'clerk.example.com';
const PUBLISHABLE_KEY = 'pk_live_Y2xlcmsuZXhhbXBsZS5jb20k';

type FakeIdbBehavior = {
  failOpen?: Error | 'blocked';
  failRead?: Error;
  failWrite?: Error;
  openDelayMs?: number;
  deferTransaction?: (stage: 'read' | 'commit', resume: () => void) => boolean;
};

function createFakeIndexedDB(behavior: FakeIdbBehavior = {}) {
  const databases = new Map<string, Map<string, Map<IDBValidKey, unknown>>>();
  const openCalls: Array<{ name: string; version?: number }> = [];
  const abortTransaction = vi.fn();

  const schedule = (fn: () => void) => {
    if (behavior.openDelayMs) {
      setTimeout(fn, behavior.openDelayMs);
    } else {
      queueMicrotask(fn);
    }
  };

  const factory: IDBFactory = {
    open(name: string, version?: number) {
      openCalls.push({ name, version });
      const request: Record<string, any> = {
        result: undefined,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };

      schedule(() => {
        if (behavior.failOpen === 'blocked') {
          request.onblocked?.(new Event('blocked'));
          return;
        }
        if (behavior.failOpen instanceof Error) {
          request.error = behavior.failOpen;
          request.onerror?.(new Event('error'));
          return;
        }

        const isNew = !databases.has(name);
        if (isNew) {
          databases.set(name, new Map());
        }
        const stores = databases.get(name)!;

        const db: Record<string, any> = {
          name,
          version: version ?? 1,
          objectStoreNames: {
            contains: (storeName: string) => stores.has(storeName),
          },
          createObjectStore: (storeName: string) => {
            if (!stores.has(storeName)) {
              stores.set(storeName, new Map());
            }
            return {};
          },
          close: vi.fn(),
          onversionchange: null,
          transaction: (storeName: string) => {
            const storeMap = stores.get(storeName);
            let aborted = false;
            const tx: Record<string, any> = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              abort: () => {
                aborted = true;
                abortTransaction();
              },
              objectStore: () => ({
                get: (key: IDBValidKey) => {
                  const getReq: Record<string, any> = {
                    result: undefined,
                    error: null,
                    onsuccess: null,
                    onerror: null,
                  };
                  const read = () => {
                    if (aborted) {
                      return;
                    }
                    if (behavior.failRead) {
                      getReq.error = behavior.failRead;
                      getReq.onerror?.(new Event('error'));
                      return;
                    }
                    getReq.result = storeMap?.get(key);
                    getReq.onsuccess?.(new Event('success'));
                    tx.oncomplete?.(new Event('complete'));
                  };
                  if (!behavior.deferTransaction?.('read', read)) {
                    queueMicrotask(read);
                  }
                  return getReq;
                },
                put: (value: unknown, key: IDBValidKey) => {
                  const putReq: Record<string, any> = {
                    result: key,
                    error: null,
                    onsuccess: null,
                    onerror: null,
                  };
                  queueMicrotask(() => {
                    if (behavior.failWrite) {
                      putReq.error = behavior.failWrite;
                      tx.error = behavior.failWrite;
                      putReq.onerror?.(new Event('error'));
                      tx.onerror?.(new Event('error'));
                      return;
                    }
                    storeMap?.set(key, value);
                    putReq.onsuccess?.(new Event('success'));
                    tx.oncomplete?.(new Event('complete'));
                  });
                  return putReq;
                },
                add: (value: unknown, key: IDBValidKey) => {
                  const addReq: Record<string, any> = {
                    result: undefined,
                    error: null,
                    onsuccess: null,
                    onerror: null,
                  };
                  queueMicrotask(() => {
                    if (behavior.failWrite) {
                      addReq.error = behavior.failWrite;
                      tx.error = behavior.failWrite;
                      const errEvent = new Event('error', { cancelable: true });
                      addReq.onerror?.(errEvent);
                      if (!errEvent.defaultPrevented) {
                        tx.onerror?.(errEvent);
                        tx.onabort?.(new Event('abort'));
                      }
                      return;
                    }
                    if (storeMap?.has(key)) {
                      const constraintError = new DOMException(
                        'Key already exists in the object store.',
                        'ConstraintError',
                      );
                      addReq.error = constraintError;
                      const errEvent = new Event('error', { cancelable: true });
                      addReq.onerror?.(errEvent);
                      if (errEvent.defaultPrevented) {
                        tx.oncomplete?.(new Event('complete'));
                      } else {
                        tx.error = constraintError;
                        tx.onerror?.(errEvent);
                        tx.onabort?.(new Event('abort'));
                      }
                      return;
                    }
                    addReq.result = key;
                    addReq.onsuccess?.(new Event('success'));
                    const commit = () => {
                      if (!aborted) {
                        storeMap?.set(key, value);
                        tx.oncomplete?.(new Event('complete'));
                      }
                    };
                    if (!behavior.deferTransaction?.('commit', commit)) {
                      commit();
                    }
                  });
                  return addReq;
                },
              }),
            };
            return tx;
          },
        };

        request.result = db;
        if (isNew) {
          request.onupgradeneeded?.(new Event('upgradeneeded'));
        }
        request.onsuccess?.(new Event('success'));
      });

      return request as unknown as IDBOpenDBRequest;
    },
    deleteDatabase: vi.fn() as any,
    cmp: vi.fn() as any,
    databases: vi.fn() as any,
  };

  return {
    factory,
    openCalls,
    abortTransaction,
    getRecord(dbName: string, storeName: string, key: IDBValidKey) {
      return databases.get(dbName)?.get(storeName)?.get(key);
    },
    setRecord(dbName: string, storeName: string, key: IDBValidKey, value: unknown) {
      if (!databases.has(dbName)) {
        databases.set(dbName, new Map());
      }
      const db = databases.get(dbName)!;
      if (!db.has(storeName)) {
        db.set(storeName, new Map());
      }
      db.get(storeName)!.set(key, value);
    },
  };
}

function createFakeLockManager() {
  const queues = new Map<string, Promise<unknown>>();
  const requestedNames: string[] = [];

  const locks: LockManager = {
    request: (async (name: string, callbackOrOptions: any, maybeCallback?: any) => {
      const cb = typeof callbackOrOptions === 'function' ? callbackOrOptions : maybeCallback;
      requestedNames.push(name);
      const previous = queues.get(name) ?? Promise.resolve();
      let release!: () => void;
      const current = new Promise<void>(resolve => {
        release = resolve;
      });
      const chained = previous.then(() => current);
      queues.set(name, chained);
      await previous;
      try {
        return await cb({ name, mode: 'exclusive' });
      } finally {
        release();
        if (queues.get(name) === chained) {
          queues.delete(name);
        }
      }
    }) as LockManager['request'],
    query: vi.fn() as any,
  };

  return { locks, requestedNames };
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = globalThis.atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeProof(jwt: string) {
  const parts = jwt.split('.');
  expect(parts).toHaveLength(3);
  const header = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(parts[0])));
  const payload = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(parts[1])));
  const signature = base64UrlToUint8Array(parts[2]);
  return {
    header,
    payload,
    signature,
    signingInput: `${parts[0]}.${parts[1]}`,
  };
}

async function verifyProofSignature(jwt: string, publicJwk: JsonWebKey): Promise<boolean> {
  const { signingInput, signature } = decodeProof(jwt);
  const publicKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    publicJwk,
    { name: 'ECDSA', namedCurve: 'P-384' },
    false,
    ['verify'],
  );
  return globalThis.crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-384' },
    publicKey,
    signature as BufferSource,
    new TextEncoder().encode(signingInput),
  );
}

function deepSerializeForLeakCheck(value: unknown, seen = new WeakSet<object>()): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value === null || value === undefined || typeof value !== 'object') {
    return String(value);
  }
  if (value instanceof URL) {
    return value.toString();
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);
  if (value instanceof Error) {
    const parts = [
      value.name,
      value.message,
      value.stack ?? '',
      String(value),
      'cause' in value ? deepSerializeForLeakCheck((value as Error & { cause?: unknown }).cause, seen) : '',
      ...Object.entries(value).map(([k, v]) => `${k}:${deepSerializeForLeakCheck(v, seen)}`),
    ];
    return parts.join(' ');
  }
  if (Array.isArray(value)) {
    return value.map(item => deepSerializeForLeakCheck(item, seen)).join(' ');
  }
  return Object.entries(value)
    .map(([k, v]) => `${k}:${deepSerializeForLeakCheck(v, seen)}`)
    .join(' ');
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    headers: new Headers({ 'content-type': 'application/json' }),
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as unknown as Response;
}

describe('browserDeviceBinding', () => {
  const originalFetch = globalThis.fetch;
  const originalIndexedDBDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const originalLocksDescriptor = Object.getOwnPropertyDescriptor(globalThis.navigator, 'locks');
  const originalCryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  let fakeIdb: ReturnType<typeof createFakeIndexedDB>;
  let fakeLocks: ReturnType<typeof createFakeLockManager>;

  const installFakeIdb = (behavior?: FakeIdbBehavior) => {
    fakeIdb = createFakeIndexedDB(behavior);
    Object.defineProperty(globalThis, 'indexedDB', {
      configurable: true,
      writable: true,
      value: fakeIdb.factory,
    });
    return fakeIdb;
  };

  const installFakeLocks = () => {
    fakeLocks = createFakeLockManager();
    Object.defineProperty(globalThis.navigator, 'locks', {
      configurable: true,
      writable: true,
      value: fakeLocks.locks,
    });
    return fakeLocks;
  };

  beforeEach(() => {
    __internal_resetBrowserDeviceBindingStorage();
    globalThis.localStorage?.clear();
    installFakeIdb();
    installFakeLocks();
    globalThis.fetch = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse({ ok: true })));
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
    if (originalIndexedDBDescriptor) {
      Object.defineProperty(globalThis, 'indexedDB', originalIndexedDBDescriptor);
    } else {
      delete (globalThis as Record<string, unknown>).indexedDB;
    }
    if (originalLocksDescriptor) {
      Object.defineProperty(globalThis.navigator, 'locks', originalLocksDescriptor);
    } else {
      delete (globalThis.navigator as unknown as Record<string, unknown>).locks;
    }
    if (originalCryptoDescriptor) {
      Object.defineProperty(globalThis, 'crypto', originalCryptoDescriptor);
    }
    if (originalLocalStorageDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorageDescriptor);
    }
    vi.restoreAllMocks();
  });

  describe('key generation, IndexedDB storage, and cross-tab locking', () => {
    describe.each(['Web Locks', 'fallback'])('first-key deadline with %s', lock => {
      beforeEach(() => {
        if (lock === 'fallback') {
          Object.defineProperty(globalThis.navigator, 'locks', { value: undefined });
        }
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      });

      it.each(['read', 'commit'] as const)('aborts a stalled %s transaction before releasing the lock', async stage => {
        let hold!: (resume: () => void) => void;
        const stalled = new Promise<() => void>(resolve => (hold = resolve));
        let reads = 0;
        let holding = true;
        installFakeIdb({
          deferTransaction: (step, resume) => {
            if (holding && step === stage && (step === 'commit' || ++reads === 2)) {
              holding = false;
              hold(resume);
              return true;
            }
            return false;
          },
        });
        let nowMs = 1;
        const signer = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => nowMs });
        const pending = signer.ensureKey();
        const resume = await stalled;
        await vi.advanceTimersByTimeAsync(5_000);

        expect(await pending).toEqual({ status: 'cannot_prove', reason: 'storage_unavailable' });
        expect(fakeIdb.abortTransaction).toHaveBeenCalledTimes(1);
        resume();
        const stored = () => fakeIdb.getRecord(DEVICE_BINDING_DB_NAME, DEVICE_BINDING_STORE_NAME, FRONTEND_API);
        expect(stored()).toBeUndefined();

        const second = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => 2 });
        const winner = await second.ensureKey();
        expect(winner).toMatchObject({ status: 'ready', key: { createdAt: 2 } });
        nowMs += 5_000;
        expect(await signer.ensureKey()).toEqual(winner);
        expect(stored()).toMatchObject({ createdAt: 2 });
      });

      it('discards key generation that completes after the next signer wins', async () => {
        const subtle = globalThis.crypto.subtle;
        const lateKey = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-384' }, false, ['sign', 'verify']);
        let finish!: () => void;
        let markStarted!: () => void;
        const started = new Promise<void>(resolve => (markStarted = resolve));
        vi.spyOn(subtle, 'generateKey').mockImplementationOnce(
          () =>
            new Promise(resolve => {
              finish = () => resolve(lateKey);
              markStarted();
            }),
        );
        const exportKey = vi.spyOn(subtle, 'exportKey');
        let nowMs = 1;
        const first = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => nowMs });
        const pending = first.ensureKey();
        await started;
        await vi.advanceTimersByTimeAsync(5_000);
        expect(await pending).toMatchObject({ status: 'cannot_prove' });

        const second = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => 2 });
        const winner = await second.ensureKey();
        expect(winner).toMatchObject({ status: 'ready', key: { createdAt: 2 } });
        finish();
        await vi.advanceTimersByTimeAsync(0);
        expect(exportKey).toHaveBeenCalledTimes(1);
        nowMs += 5_000;
        expect(await first.ensureKey()).toEqual(winner);
        expect(fakeIdb.getRecord(DEVICE_BINDING_DB_NAME, DEVICE_BINDING_STORE_NAME, FRONTEND_API)).toMatchObject({
          createdAt: 2,
        });
      });
    });

    it.each([false, true])(
      'ignores a timed-out read that returns after a newer key (existing only: %s)',
      async existingOnly => {
        const delayed: FakeIdbBehavior = {};
        const previous = installFakeIdb(delayed);
        const first = await new BrowserDeviceBindingSigner(FRONTEND_API).ensureKey();
        const restored = installFakeIdb();
        const second = await new BrowserDeviceBindingSigner(FRONTEND_API).ensureKey();
        expect(first).toMatchObject({ status: 'ready' });
        expect(second).toMatchObject({ status: 'ready' });
        expect(second).not.toEqual(first);
        const generateKey = vi.spyOn(globalThis.crypto.subtle, 'generateKey');
        delayed.openDelayMs = 6_000;
        Object.defineProperty(globalThis, 'indexedDB', { value: previous.factory });
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        let nowMs = 1_000;
        const signer = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => nowMs });

        const existing = existingOnly ? signer.loadExistingKey() : null;
        const pending = signer.ensureKey(existingOnly);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(await pending).toEqual({ status: 'cannot_prove', reason: 'storage_unavailable' });
        expect(await existing).toBeNull();

        Object.defineProperty(globalThis, 'indexedDB', { value: restored.factory });
        nowMs += 5_000;
        expect(await signer.ensureKey(existingOnly)).toEqual(second);
        await vi.advanceTimersByTimeAsync(1_000);
        expect(signer.state).toEqual(second);
        expect(generateKey).not.toHaveBeenCalled();
      },
    );

    it('applies bounded backoff after storage_unavailable so hung IndexedDB does not stall sequential requests', async () => {
      const hung: FakeIdbBehavior = { openDelayMs: 60_000 };
      const hungIdb = installFakeIdb(hung);
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      let nowMs = 10_000;
      const openSpy = vi.spyOn(hungIdb.factory, 'open');
      const signer = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => nowMs });

      const first = signer.ensureKey();
      await vi.advanceTimersByTimeAsync(5_000);
      expect(await first).toEqual({ status: 'cannot_prove', reason: 'storage_unavailable' });
      const opensAfterFirst = openSpy.mock.calls.length;

      nowMs += 1_000;
      expect(await signer.ensureKey()).toEqual({ status: 'cannot_prove', reason: 'storage_unavailable' });
      expect(openSpy.mock.calls.length).toBe(opensAfterFirst);

      nowMs += 4_000;
      const restored = installFakeIdb();
      expect(restored).toBeDefined();
      const recovered = await signer.ensureKey();
      expect(recovered.status).toBe('ready');
    });

    it('honors storage backoff in ensureKey while state is still uninitialized after loadExistingKey times out', async () => {
      const hung: FakeIdbBehavior = { openDelayMs: 60_000 };
      const hungIdb = installFakeIdb(hung);
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      let nowMs = 20_000;
      const openSpy = vi.spyOn(hungIdb.factory, 'open');
      const signer = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => nowMs });

      const pendingExisting = signer.loadExistingKey();
      await vi.advanceTimersByTimeAsync(5_000);
      expect(await pendingExisting).toBeNull();
      expect(signer.state).toEqual({ status: 'uninitialized' });
      const opensAfterExisting = openSpy.mock.calls.length;

      nowMs += 1_000;
      expect(await signer.ensureKey(false)).toEqual({ status: 'cannot_prove', reason: 'storage_unavailable' });
      expect(openSpy.mock.calls.length).toBe(opensAfterExisting);

      nowMs += 4_000;
      installFakeIdb();
      expect((await signer.ensureKey(false)).status).toBe('ready');
    });

    it('applies exponential storage backoff after key_storage_failed so persistent write errors are not retried on every request', async () => {
      const failingIdb = installFakeIdb({ failWrite: new DOMException('Quota exceeded', 'QuotaExceededError') });
      let nowMs = 30_000;
      const openSpy = vi.spyOn(failingIdb.factory, 'open');
      const signer = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => nowMs });

      expect(await signer.ensureKey()).toEqual({ status: 'cannot_prove', reason: 'key_storage_failed' });
      const opensAfterFirst = openSpy.mock.calls.length;

      // Within 5s cooldown: returns cached key_storage_failed without touching IndexedDB again
      nowMs += 4_999;
      expect(await signer.ensureKey()).toEqual({ status: 'cannot_prove', reason: 'key_storage_failed' });
      expect(openSpy.mock.calls.length).toBe(opensAfterFirst);

      // After 5s cooldown: retries once, fails again, and backs off to 10s
      nowMs += 1;
      expect(await signer.ensureKey()).toEqual({ status: 'cannot_prove', reason: 'key_storage_failed' });
      const opensAfterSecond = openSpy.mock.calls.length;
      expect(opensAfterSecond).toBeGreaterThan(opensAfterFirst);

      nowMs += 9_999;
      expect(await signer.ensureKey()).toEqual({ status: 'cannot_prove', reason: 'key_storage_failed' });
      expect(openSpy.mock.calls.length).toBe(opensAfterSecond);

      // After 10s cooldown with storage healthy: recovers and resets backoff
      nowMs += 1;
      installFakeIdb();
      expect((await signer.ensureKey()).status).toBe('ready');
    });

    it('generates a non-extractable P-384 key and stores it under the shared R15 names and lock', async () => {
      const fixedNow = 1_797_292_800_123;
      const signer = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => fixedNow });

      expect(signer.state).toEqual({ status: 'uninitialized' });
      const settled = await signer.ensureKey();

      expect(settled.status).toBe('ready');
      if (settled.status !== 'ready') {
        throw new Error('expected ready');
      }

      expect(settled.key.privateKey.extractable).toBe(false);
      expect(settled.key.privateKey.algorithm).toMatchObject({ name: 'ECDSA', namedCurve: 'P-384' });
      expect(settled.key.privateKey.usages).toEqual(['sign']);
      expect(Object.keys(settled.key.publicJwk).sort()).toEqual(['crv', 'kty', 'x', 'y']);
      expect(settled.key.publicJwk.kty).toBe('EC');
      expect(settled.key.publicJwk.crv).toBe('P-384');
      expect(base64UrlToUint8Array(settled.key.publicJwk.x)).toHaveLength(48);
      expect(base64UrlToUint8Array(settled.key.publicJwk.y)).toHaveLength(48);
      expect(settled.key.createdAt).toBe(fixedNow);

      expect(fakeLocks.requestedNames).toEqual([`${DEVICE_BINDING_LOCK_PREFIX}${FRONTEND_API}`]);
      const stored = fakeIdb.getRecord(
        DEVICE_BINDING_DB_NAME,
        DEVICE_BINDING_STORE_NAME,
        FRONTEND_API,
      ) as BrowserDeviceKeyRecord;
      expect(stored).toEqual(settled.key);
    });

    it('creates exactly one key when two signers start concurrently under the named lock', async () => {
      installFakeIdb({ openDelayMs: 5 });
      const generateKeySpy = vi.spyOn(globalThis.crypto.subtle, 'generateKey');

      const signerA = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => 1_797_292_800_000 });
      const signerB = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => 1_797_292_801_000 });

      const [stateA, stateB] = await Promise.all([signerA.ensureKey(), signerB.ensureKey()]);

      expect(stateA.status).toBe('ready');
      expect(stateB.status).toBe('ready');
      if (stateA.status !== 'ready' || stateB.status !== 'ready') {
        throw new Error('expected ready');
      }

      expect(generateKeySpy).toHaveBeenCalledTimes(1);
      expect(stateA.key.publicJwk).toEqual(stateB.key.publicJwk);
      expect(stateA.key.createdAt).toBe(stateB.key.createdAt);
      expect(fakeLocks.requestedNames).toEqual([
        `${DEVICE_BINDING_LOCK_PREFIX}${FRONTEND_API}`,
        `${DEVICE_BINDING_LOCK_PREFIX}${FRONTEND_API}`,
      ]);
    });

    it('creates one key when two signers race without navigator.locks', async () => {
      Object.defineProperty(globalThis.navigator, 'locks', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      installFakeIdb({ openDelayMs: 5 });
      const generateKeySpy = vi.spyOn(globalThis.crypto.subtle, 'generateKey');

      const signerA = new BrowserDeviceBindingSigner(FRONTEND_API);
      const signerB = new BrowserDeviceBindingSigner(FRONTEND_API);
      const [stateA, stateB] = await Promise.all([signerA.ensureKey(), signerB.ensureKey()]);

      expect(stateA.status).toBe('ready');
      expect(stateB.status).toBe('ready');
      if (stateA.status !== 'ready' || stateB.status !== 'ready') {
        throw new Error('expected ready');
      }
      expect(generateKeySpy).toHaveBeenCalledTimes(1);
      expect(stateA.key.publicJwk).toEqual(stateB.key.publicJwk);
    });

    it('converges to one key across two independent module instances racing without navigator.locks', async () => {
      Object.defineProperty(globalThis.navigator, 'locks', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      installFakeIdb({ openDelayMs: 5 });

      vi.resetModules();
      const tabAModule = await import('../browserDeviceBinding');
      vi.resetModules();
      const tabBModule = await import('../browserDeviceBinding');

      const signerA = new tabAModule.BrowserDeviceBindingSigner(FRONTEND_API, { now: () => 1_797_292_800_000 });
      const signerB = new tabBModule.BrowserDeviceBindingSigner(FRONTEND_API, { now: () => 1_797_292_801_000 });
      const [stateA, stateB] = await Promise.all([signerA.ensureKey(), signerB.ensureKey()]);

      expect(stateA.status).toBe('ready');
      expect(stateB.status).toBe('ready');
      if (stateA.status !== 'ready' || stateB.status !== 'ready') {
        throw new Error('expected ready');
      }

      const stored = fakeIdb.getRecord(
        DEVICE_BINDING_DB_NAME,
        DEVICE_BINDING_STORE_NAME,
        FRONTEND_API,
      ) as BrowserDeviceKeyRecord;
      expect(stateA.key.publicJwk).toEqual(stateB.key.publicJwk);
      expect(stateA.key.createdAt).toBe(stateB.key.createdAt);
      expect(stateA.key.publicJwk).toEqual(stored.publicJwk);
      expect(stateA.key.createdAt).toBe(stored.createdAt);
    });

    it('converges to one key across two independent module instances when navigator.locks rejects', async () => {
      Object.defineProperty(globalThis.navigator, 'locks', {
        configurable: true,
        writable: true,
        value: {
          request: vi.fn().mockRejectedValue(new DOMException('Opaque origin', 'SecurityError')),
          query: vi.fn(),
        },
      });
      installFakeIdb({ openDelayMs: 5 });

      vi.resetModules();
      const tabAModule = await import('../browserDeviceBinding');
      vi.resetModules();
      const tabBModule = await import('../browserDeviceBinding');

      const signerA = new tabAModule.BrowserDeviceBindingSigner(FRONTEND_API, { now: () => 1_797_292_800_000 });
      const signerB = new tabBModule.BrowserDeviceBindingSigner(FRONTEND_API, { now: () => 1_797_292_802_000 });
      const [stateA, stateB] = await Promise.all([signerA.ensureKey(), signerB.ensureKey()]);

      expect(stateA.status).toBe('ready');
      expect(stateB.status).toBe('ready');
      if (stateA.status !== 'ready' || stateB.status !== 'ready') {
        throw new Error('expected ready');
      }

      const stored = fakeIdb.getRecord(
        DEVICE_BINDING_DB_NAME,
        DEVICE_BINDING_STORE_NAME,
        FRONTEND_API,
      ) as BrowserDeviceKeyRecord;
      expect(stateA.key.publicJwk).toEqual(stateB.key.publicJwk);
      expect(stateA.key.createdAt).toBe(stateB.key.createdAt);
      expect(stateA.key.publicJwk).toEqual(stored.publicJwk);
    });
  });

  describe('proof format, verification, and carrier', () => {
    it('produces a valid ES384 proof with exact header and claims and verifies against the stored public key', async () => {
      const fixedNow = 1_797_292_800_999;
      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        now: () => fixedNow,
      });

      await client.request({
        path: '/client/sessions/sess_1/tokens',
        method: 'POST',
        search: { extra: '1' },
      });

      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      const fetchedUrl = (globalThis.fetch as Mock).mock.calls[0][0] as URL;
      const proof = fetchedUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM);
      expect(proof).toBeTruthy();
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();

      const stored = fakeIdb.getRecord(
        DEVICE_BINDING_DB_NAME,
        DEVICE_BINDING_STORE_NAME,
        FRONTEND_API,
      ) as BrowserDeviceKeyRecord;

      const { header, payload, signature } = decodeProof(proof!);
      expect(header).toEqual({
        typ: 'dpop+jwt',
        alg: 'ES384',
        jwk: stored.publicJwk,
      });
      expect(signature).toHaveLength(96);
      expect(Object.keys(payload).sort()).toEqual(['htm', 'htu', 'iat', 'jti']);
      expect(payload.htm).toBe('POST');
      expect(payload.htu).toBe('https://clerk.example.com/v1/client/sessions/sess_1/tokens');
      expect(payload.iat).toBe(1_797_292_800);
      expect(typeof payload.jti).toBe('string');
      expect(payload.jti.length).toBeGreaterThan(0);
      expect('nonce' in payload).toBe(false);
      expect('ath' in payload).toBe(false);
      expect('clerk_sl' in payload).toBe(false);

      const verified = await verifyProofSignature(proof!, stored.publicJwk);
      expect(verified).toBe(true);
    });

    it('uses wire method POST for PATCH and DELETE requests and preserves proxy path in htu', async () => {
      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        proxyUrl: 'https://app.example.com/__clerk',
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      await client.request({ path: '/me', method: 'PATCH' });
      await client.request({ path: '/me/passkeys/pk_1', method: 'DELETE' });

      const patchUrl = (globalThis.fetch as Mock).mock.calls[0][0] as URL;
      const deleteUrl = (globalThis.fetch as Mock).mock.calls[1][0] as URL;

      const patchDecoded = decodeProof(patchUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!);
      const deleteDecoded = decodeProof(deleteUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!);

      expect(patchUrl.searchParams.get('_method')).toBe('PATCH');
      expect(patchDecoded.payload.htm).toBe('POST');
      expect(patchDecoded.payload.htu).toBe('https://app.example.com/__clerk/v1/me');

      expect(deleteUrl.searchParams.get('_method')).toBe('DELETE');
      expect(deleteDecoded.payload.htm).toBe('POST');
      expect(deleteDecoded.payload.htu).toBe('https://app.example.com/__clerk/v1/me/passkeys/pk_1');
    });

    it('signs every FAPI route with a fresh jti and iat on retries and refetches', async () => {
      let nowMs = 1_797_292_800_000;
      let calls = 0;
      globalThis.fetch = vi.fn().mockImplementation(() => {
        calls++;
        if (calls === 1) {
          nowMs += 1_000;
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        return Promise.resolve(jsonResponse({ ok: true }));
      });

      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        now: () => nowMs,
      });

      await client.request({ path: '/environment', method: 'GET' });
      nowMs += 2_000;
      await client.request({ path: '/client', method: 'GET' });
      nowMs += 2_000;
      await client.request({ path: '/client/sign_ins', method: 'POST' });

      expect(globalThis.fetch).toHaveBeenCalledTimes(4);
      const proofs = (globalThis.fetch as Mock).mock.calls.map(call =>
        (call[0] as URL).searchParams.get(DEVICE_BINDING_QUERY_PARAM),
      );
      expect(proofs.every(Boolean)).toBe(true);

      const decoded = proofs.map(p => decodeProof(p!));
      const jtis = new Set(decoded.map(d => d.payload.jti));
      expect(jtis.size).toBe(4);
      expect(decoded[0].payload.iat).toBe(1_797_292_800);
      expect(decoded[1].payload.iat).toBe(1_797_292_801);
      expect(decoded[2].payload.htu).toBe('https://clerk.example.com/v1/client');
      expect(decoded[3].payload.htu).toBe('https://clerk.example.com/v1/client/sign_ins');
    });

    it('generates a fresh proof on an onFetchResponse refetch', async () => {
      let nowMs = 1_797_292_900_000;
      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        now: () => nowMs,
      });
      client.onFetchResponse(({ attempt }) => {
        nowMs += 3_000;
        return attempt === 0;
      });

      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });

      expect(globalThis.fetch).toHaveBeenCalledTimes(2);
      const first = decodeProof(
        ((globalThis.fetch as Mock).mock.calls[0][0] as URL).searchParams.get(DEVICE_BINDING_QUERY_PARAM)!,
      );
      const second = decodeProof(
        ((globalThis.fetch as Mock).mock.calls[1][0] as URL).searchParams.get(DEVICE_BINDING_QUERY_PARAM)!,
      );
      expect(second.payload.jti).not.toBe(first.payload.jti);
      expect(second.payload.iat).toBe(first.payload.iat + 3);
    });

    it('never leaks the proof into request.url, thrown errors, console messages, or telemetry', async () => {
      const telemetryRecord = vi.fn();
      const telemetryRecordLog = vi.fn();
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const consoleInfoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
      const consoleDebugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});

      vi.resetModules();
      const debugUtil = await import('@/utils/debug');
      const debugModule = await import('@/core/modules/debug');
      const { Clerk: IsolatedClerk } = await import('../clerk');
      const { Environment: IsolatedEnvironment } = await import('../resources/Environment');

      const telemetryCollector = { record: telemetryRecord, recordLog: telemetryRecordLog } as any;
      debugUtil.initDebugLogger({
        enabled: true,
        logLevel: 'error',
        telemetryCollector,
      });
      await debugModule.getDebugLogger({ logLevel: 'error', telemetryCollector });

      const debugErrorSpy = vi.spyOn(debugUtil.debugLogger, 'error');
      const debugWarnSpy = vi.spyOn(debugUtil.debugLogger, 'warn');
      const debugInfoSpy = vi.spyOn(debugUtil.debugLogger, 'info');
      const debugDebugSpy = vi.spyOn(debugUtil.debugLogger, 'debug');

      try {
        const clerk = new IsolatedClerk(PUBLISHABLE_KEY);
        clerk.telemetry = telemetryCollector;
        clerk.updateEnvironment(new IsolatedEnvironment({ web_device_binding: 'observe' } as EnvironmentJSON));
        const client = clerk.getFapiClient();

        let requestUrlBefore = '';
        let requestUrlAfter = '';
        client.onBeforeRequest(req => {
          requestUrlBefore = req.url?.toString() ?? '';
        });
        client.onAfterResponse(req => {
          requestUrlAfter = req.url?.toString() ?? '';
        });

        await client.request({ path: '/client', method: 'GET' });
        const firstProof = ((globalThis.fetch as Mock).mock.calls[0][0] as URL).searchParams.get(
          DEVICE_BINDING_QUERY_PARAM,
        )!;
        expect(firstProof).toBeTruthy();
        expect(requestUrlBefore).not.toContain(DEVICE_BINDING_QUERY_PARAM);
        expect(requestUrlBefore).not.toContain(firstProof);
        expect(requestUrlAfter).not.toContain(DEVICE_BINDING_QUERY_PARAM);
        expect(requestUrlAfter).not.toContain(firstProof);

        globalThis.fetch = vi.fn().mockImplementation((fetchUrl: URL) => {
          const inner = new TypeError(`Inner failure for ${fetchUrl.toString()}`);
          const err = new TypeError(`Failed to fetch ${fetchUrl.toString()}`, { cause: inner }) as TypeError & {
            url?: URL;
            rawUrl?: string;
          };
          Object.defineProperty(err, 'cause', { value: inner, enumerable: true });
          Object.assign(err, { originalError: inner });
          err.url = fetchUrl;
          err.rawUrl = fetchUrl.toString();
          return Promise.reject(err);
        });

        let caughtError: unknown;
        try {
          await client.request({ path: '/client/sign_ins', method: 'POST' });
        } catch (err) {
          caughtError = err;
        }
        // Flush async debug transport delivery to console and telemetry.
        await new Promise(resolve => setTimeout(resolve, 0));

        const failedProof = ((globalThis.fetch as Mock).mock.calls[0][0] as URL).searchParams.get(
          DEVICE_BINDING_QUERY_PARAM,
        )!;
        expect(failedProof).toBeTruthy();

        const serializedCaught = deepSerializeForLeakCheck(caughtError);
        expect(serializedCaught).toContain('Network error');
        expect(serializedCaught).toContain('Failed to fetch');
        expect(serializedCaught).not.toContain(DEVICE_BINDING_QUERY_PARAM);
        expect(serializedCaught).not.toContain(failedProof);

        expect(debugErrorSpy).toHaveBeenCalled();
        const allDebugArgs = deepSerializeForLeakCheck([
          ...debugErrorSpy.mock.calls,
          ...debugWarnSpy.mock.calls,
          ...debugInfoSpy.mock.calls,
          ...debugDebugSpy.mock.calls,
        ]);
        expect(allDebugArgs).not.toContain(DEVICE_BINDING_QUERY_PARAM);
        expect(allDebugArgs).not.toContain(firstProof);
        expect(allDebugArgs).not.toContain(failedProof);

        expect(consoleErrorSpy).toHaveBeenCalled();
        const allConsoleArgs = deepSerializeForLeakCheck([
          ...consoleErrorSpy.mock.calls,
          ...consoleWarnSpy.mock.calls,
          ...consoleLogSpy.mock.calls,
          ...consoleInfoSpy.mock.calls,
          ...consoleDebugSpy.mock.calls,
        ]);
        expect(allConsoleArgs).not.toContain(DEVICE_BINDING_QUERY_PARAM);
        expect(allConsoleArgs).not.toContain(firstProof);
        expect(allConsoleArgs).not.toContain(failedProof);

        expect(telemetryRecordLog).toHaveBeenCalled();
        const allTelemetry = deepSerializeForLeakCheck([
          ...telemetryRecord.mock.calls,
          ...telemetryRecordLog.mock.calls,
        ]);
        expect(allTelemetry).not.toContain(DEVICE_BINDING_QUERY_PARAM);
        expect(allTelemetry).not.toContain(firstProof);
        expect(allTelemetry).not.toContain(failedProof);
      } finally {
        debugModule.__internal_resetDebugLogger();
      }
    });

    it('leaves unsigned network errors untouched without reading extra properties', async () => {
      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, { frontendApi: FRONTEND_API, isEnabled: () => false });
      const error = new TypeError('connection lost');
      const get = vi.fn(() => {
        throw new Error('unexpected property read');
      });
      Object.defineProperty(error, 'details', { enumerable: true, get });
      const log = vi.spyOn(debugLogger, 'error').mockImplementation(() => {});
      globalThis.fetch = vi.fn().mockRejectedValue(error);

      await expect(client.request({ path: '/client/sign_ins', method: 'POST' })).rejects.toThrow(/connection lost/);
      expect(get).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledWith('network error', expect.objectContaining({ error }), 'fapiClient');
    });

    it('preserves unrelated onBeforeFetch hook errors while redacting URL-bearing fetch errors', async () => {
      const debugErrorSpy = vi.spyOn(debugLogger, 'error');
      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      const hookError = new Error('custom hook failure');
      client.onBeforeFetch(() => Promise.reject(hookError));

      await expect(client.request({ path: '/client/sign_ins', method: 'POST' })).rejects.toThrow(
        /Network error.*custom hook failure/,
      );
      expect(debugErrorSpy).toHaveBeenCalledWith(
        'network error',
        expect.objectContaining({ error: hookError }),
        'fapiClient',
      );
    });

    it('keeps the request header set identical with the signer on and off', async () => {
      const offClient = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      const onClient = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(onClient, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      const requests = [
        { path: '/client', method: 'GET' as const },
        { path: '/client/sessions/sess_1/tokens', method: 'POST' as const, body: { organizationId: 'org_1' } as any },
        {
          path: '/me',
          method: 'PATCH' as const,
          body: { firstName: 'Ada' } as any,
          headers: { 'x-existing': 'kept' },
        },
      ];

      for (const req of requests) {
        (globalThis.fetch as Mock).mockClear();
        await offClient.request(req);
        const offHeaders = [...((globalThis.fetch as Mock).mock.calls[0][1].headers as Headers).entries()].sort();

        (globalThis.fetch as Mock).mockClear();
        await onClient.request(req);
        const onUrl = (globalThis.fetch as Mock).mock.calls[0][0] as URL;
        const onHeaders = [...((globalThis.fetch as Mock).mock.calls[0][1].headers as Headers).entries()].sort();

        expect(onUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeTruthy();
        expect(onHeaders).toEqual(offHeaders);
      }
    });
  });

  describe('nonce storage and signing', () => {
    const NONCE_1 = 'AQAAAABrI8AA9x7kP3mN8vQ2rT5wX9yB1cD4eF6gH8jK0lM2nP4qR6s';
    const NONCE_2 = 'AQAAAABrI9BB1y8lQ4nO9wR3sU6xY0zC2dE5fG7hI9kL1mN3oQ5rS7t';
    const STORAGE_KEY = `${DEVICE_BINDING_NONCE_STORAGE_PREFIX}${FRONTEND_API}`;

    it('reads device_binding_nonce from 200 responses, stores it in localStorage under R1 key, and signs it into the next proof', async () => {
      let step = 0;
      globalThis.fetch = vi.fn().mockImplementation(() => {
        step++;
        if (step === 1) {
          return Promise.resolve(jsonResponse({ object: 'token', jwt: 'tok_1', device_binding_nonce: NONCE_1 }));
        }
        if (step === 2) {
          return Promise.resolve(jsonResponse({ object: 'token', jwt: 'tok_2', device_binding_nonce: NONCE_2 }));
        }
        return Promise.resolve(jsonResponse({ object: 'token', jwt: 'tok_3' }));
      });

      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });
      const firstProof = ((globalThis.fetch as Mock).mock.calls[0][0] as URL).searchParams.get(
        DEVICE_BINDING_QUERY_PARAM,
      )!;
      expect('nonce' in decodeProof(firstProof).payload).toBe(false);
      expect(globalThis.localStorage.getItem(STORAGE_KEY)).toBe(NONCE_1);

      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });
      const secondProof = ((globalThis.fetch as Mock).mock.calls[1][0] as URL).searchParams.get(
        DEVICE_BINDING_QUERY_PARAM,
      )!;
      expect(decodeProof(secondProof).payload.nonce).toBe(NONCE_1);
      expect(globalThis.localStorage.getItem(STORAGE_KEY)).toBe(NONCE_2);

      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });
      const thirdProof = ((globalThis.fetch as Mock).mock.calls[2][0] as URL).searchParams.get(
        DEVICE_BINDING_QUERY_PARAM,
      )!;
      expect(decodeProof(thirdProof).payload.nonce).toBe(NONCE_2);
    });

    it('falls back to memory when localStorage throws', async () => {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });

      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ object: 'token', jwt: 'tok_1', device_binding_nonce: NONCE_1 }))
        .mockResolvedValueOnce(jsonResponse({ object: 'token', jwt: 'tok_2' }));

      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });
      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });

      const secondProof = ((globalThis.fetch as Mock).mock.calls[1][0] as URL).searchParams.get(
        DEVICE_BINDING_QUERY_PARAM,
      )!;
      expect(decodeProof(secondProof).payload.nonce).toBe(NONCE_1);
    });

    it('prefers the newer in-memory nonce when localStorage stays readable with a stale value after a quota error', async () => {
      const NONCE_3 = 'AQAAAABrI0CC2z9mR5oP0xS4tV7yZ1aD3eF6gH8iJ0kL2mN4pR6sT8u';
      const originalSetItem = Storage.prototype.setItem;
      let rejectWrites = false;
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
        this: Storage,
        key: string,
        value: string,
      ) {
        if (rejectWrites) {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return originalSetItem.call(this, key, value);
      });

      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ object: 'token', jwt: 'tok_1', device_binding_nonce: NONCE_1 }))
        .mockResolvedValueOnce(jsonResponse({ object: 'token', jwt: 'tok_2', device_binding_nonce: NONCE_2 }))
        .mockResolvedValueOnce(jsonResponse({ object: 'token', jwt: 'tok_3' }))
        .mockResolvedValueOnce(jsonResponse({ object: 'token', jwt: 'tok_4' }));

      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });
      expect(globalThis.localStorage.getItem(STORAGE_KEY)).toBe(NONCE_1);

      rejectWrites = true;
      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });
      expect(globalThis.localStorage.getItem(STORAGE_KEY)).toBe(NONCE_1);

      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });
      const thirdProof = ((globalThis.fetch as Mock).mock.calls[2][0] as URL).searchParams.get(
        DEVICE_BINDING_QUERY_PARAM,
      )!;
      expect(decodeProof(thirdProof).payload.nonce).toBe(NONCE_2);

      // Another tab updating localStorage to a newer value supersedes the in-memory fallback.
      rejectWrites = false;
      globalThis.localStorage.setItem(STORAGE_KEY, NONCE_3);
      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });
      const fourthProof = ((globalThis.fetch as Mock).mock.calls[3][0] as URL).searchParams.get(
        DEVICE_BINDING_QUERY_PARAM,
      )!;
      expect(decodeProof(fourthProof).payload.nonce).toBe(NONCE_3);
      setItemSpy.mockRestore();
    });

    it('falls back to memory when localStorage is absent', async () => {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        writable: true,
        value: undefined,
      });

      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ object: 'token', jwt: 'tok_1', device_binding_nonce: NONCE_1 }))
        .mockResolvedValueOnce(jsonResponse({ object: 'token', jwt: 'tok_2' }));

      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });
      await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });

      const secondProof = ((globalThis.fetch as Mock).mock.calls[1][0] as URL).searchParams.get(
        DEVICE_BINDING_QUERY_PARAM,
      )!;
      expect(decodeProof(secondProof).payload.nonce).toBe(NONCE_1);
    });

    it('stores meta.nonce on 401 device_binding_nonce_required and retries once with a fresh proof', async () => {
      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({ errors: [{ code: 'device_binding_nonce_required', meta: { nonce: NONCE_1 } }] }, 401),
        )
        .mockResolvedValueOnce(jsonResponse({ object: 'token', jwt: 'tok_2' }));

      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      const response = await client.request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });
      expect(response.status).toBe(200);
      expect(globalThis.localStorage.getItem(STORAGE_KEY)).toBe(NONCE_1);
      expect(globalThis.fetch).toHaveBeenCalledTimes(2);

      const firstProof = ((globalThis.fetch as Mock).mock.calls[0][0] as URL).searchParams.get(
        DEVICE_BINDING_QUERY_PARAM,
      )!;
      const secondProof = ((globalThis.fetch as Mock).mock.calls[1][0] as URL).searchParams.get(
        DEVICE_BINDING_QUERY_PARAM,
      )!;
      expect('nonce' in decodeProof(firstProof).payload).toBe(false);
      expect(decodeProof(secondProof).payload.nonce).toBe(NONCE_1);
      expect(decodeProof(secondProof).payload.jti).not.toBe(decodeProof(firstProof).payload.jti);
    });
  });

  describe('cannot prove fallback', () => {
    it('sends __clerk_dpop_none=1 and no proof when WebCrypto is unavailable', async () => {
      Object.defineProperty(globalThis, 'crypto', {
        configurable: true,
        writable: true,
        value: {},
      });

      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      const signer = attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      await client.request({ path: '/client', method: 'GET' });

      const fetchedUrl = (globalThis.fetch as Mock).mock.calls[0][0] as URL;
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBe(DEVICE_BINDING_NONE_VALUE);
      expect(signer.state).toEqual({ status: 'cannot_prove', reason: 'crypto_unavailable' });
    });

    it('sends __clerk_dpop_none=1 and never throws when IndexedDB is unavailable or fails', async () => {
      Object.defineProperty(globalThis, 'indexedDB', {
        configurable: true,
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });

      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      const signer = attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      await expect(client.request({ path: '/client', method: 'GET' })).resolves.toBeDefined();

      const fetchedUrl = (globalThis.fetch as Mock).mock.calls[0][0] as URL;
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBe(DEVICE_BINDING_NONE_VALUE);
      expect(signer.state).toEqual({ status: 'cannot_prove', reason: 'storage_unavailable' });
    });

    it('sends __clerk_dpop_none=1 when key persistence or signing fails', async () => {
      installFakeIdb({ failWrite: new Error('quota exceeded') });

      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      const signer = attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      await client.request({ path: '/client', method: 'GET' });
      const fetchedUrl = (globalThis.fetch as Mock).mock.calls[0][0] as URL;
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBe(DEVICE_BINDING_NONE_VALUE);
      expect(signer.state).toEqual({ status: 'cannot_prove', reason: 'key_storage_failed' });

      installFakeIdb();
      const signSpy = vi.spyOn(globalThis.crypto.subtle, 'sign').mockRejectedValueOnce(new Error('sign failed'));
      const client2 = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      const signer2 = attachBrowserDeviceBinding(client2, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });

      await client2.request({ path: '/client', method: 'GET' });
      expect(signSpy).toHaveBeenCalledTimes(1);
      const fetchedUrl2 = (globalThis.fetch as Mock).mock.calls[1][0] as URL;
      expect(fetchedUrl2.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
      expect(fetchedUrl2.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBe(DEVICE_BINDING_NONE_VALUE);
      expect(signer2.state).toEqual({ status: 'cannot_prove', reason: 'sign_failed' });
    });

    it('never writes both __clerk_dpop and __clerk_dpop_none onto a URL', () => {
      const url = new URL('https://clerk.example.com/v1/client?__clerk_dpop_none=1');
      applyBrowserDeviceProofAttachment(url, { kind: 'proof', proof: 'a.b.c' });
      expect(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBe('a.b.c');
      expect(url.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();

      applyBrowserDeviceProofAttachment(url, { kind: 'cannot_prove', reason: 'sign_failed' });
      expect(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
      expect(url.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBe(DEVICE_BINDING_NONE_VALUE);
    });
  });

  describe('off switches and Expo coexistence via Clerk', () => {
    it('stays completely off with zero IndexedDB or localStorage access when web_device_binding is omitted or off', async () => {
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
      const generateKeySpy = vi.spyOn(globalThis.crypto.subtle, 'generateKey');

      const clerk = new Clerk(PUBLISHABLE_KEY);
      clerk.updateEnvironment(new Environment({} as EnvironmentJSON));
      await clerk.getFapiClient().request({ path: '/client', method: 'GET' });

      clerk.updateEnvironment(new Environment({ web_device_binding: 'off' } as EnvironmentJSON));
      await clerk.getFapiClient().request({
        path: '/client/sessions/sess_1/tokens',
        method: 'POST',
      });

      expect(fakeIdb.openCalls).toHaveLength(0);
      expect(generateKeySpy).not.toHaveBeenCalled();
      expect(getItemSpy).not.toHaveBeenCalled();
      expect(setItemSpy).not.toHaveBeenCalled();
      for (const call of (globalThis.fetch as Mock).mock.calls) {
        const url = call[0] as URL;
        expect(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
        expect(url.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();
      }
    });

    it('turns on for observe and enforce in a browser and turns off again if environment switches back to off', async () => {
      const clerk = new Clerk(PUBLISHABLE_KEY);
      clerk.updateEnvironment(new Environment({ web_device_binding: 'observe' } as EnvironmentJSON));
      await clerk.getFapiClient().request({ path: '/client', method: 'GET' });

      const observeUrl = (globalThis.fetch as Mock).mock.calls[0][0] as URL;
      expect(observeUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeTruthy();

      clerk.updateEnvironment(new Environment({ web_device_binding: 'enforce' } as EnvironmentJSON));
      await clerk.getFapiClient().request({ path: '/me/passkeys', method: 'POST' });

      const enforceUrl = (globalThis.fetch as Mock).mock.calls[1][0] as URL;
      expect(enforceUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeTruthy();

      clerk.updateEnvironment(new Environment({ web_device_binding: 'off' } as EnvironmentJSON));
      await clerk.getFapiClient().request({ path: '/client', method: 'GET' });

      const offUrl = (globalThis.fetch as Mock).mock.calls[2][0] as URL;
      expect(offUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
      expect(offUrl.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();
    });

    it('stays completely off in React Native runtime', async () => {
      const spyDocument = vi.spyOn(globalThis, 'document', 'get').mockReturnValue(undefined as any);
      const spyProduct = vi.spyOn(globalThis.navigator, 'product', 'get').mockReturnValue('ReactNative');
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

      try {
        expect(isBrowserDeviceBindingRuntime()).toBe(false);

        const clerk = new Clerk(PUBLISHABLE_KEY);
        clerk.updateEnvironment(new Environment({ web_device_binding: 'enforce' } as EnvironmentJSON));
        await clerk.getFapiClient().request({ path: '/client', method: 'GET' });

        const url = (globalThis.fetch as Mock).mock.calls[0][0] as URL;
        expect(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
        expect(url.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();
        expect(fakeIdb.openCalls).toHaveLength(0);
        expect(getItemSpy).not.toHaveBeenCalled();
        expect(setItemSpy).not.toHaveBeenCalled();
      } finally {
        spyDocument.mockRestore();
        spyProduct.mockRestore();
      }
    });

    it('stays completely off when window is undefined', async () => {
      const spyWindow = vi.spyOn(globalThis, 'window', 'get').mockReturnValue(undefined as any);
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

      try {
        expect(isBrowserDeviceBindingRuntime()).toBe(false);

        const spyDocument = vi.spyOn(globalThis, 'document', 'get').mockReturnValue(undefined as any);
        try {
          const clerk = new Clerk(PUBLISHABLE_KEY);
          clerk.updateEnvironment(new Environment({ web_device_binding: 'enforce' } as EnvironmentJSON));
          await clerk.getFapiClient().request({ path: '/client', method: 'GET' });
        } finally {
          spyDocument.mockRestore();
        }

        const url = (globalThis.fetch as Mock).mock.calls[0][0] as URL;
        expect(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
        expect(url.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();
        expect(fakeIdb.openCalls).toHaveLength(0);
        expect(getItemSpy).not.toHaveBeenCalled();
        expect(setItemSpy).not.toHaveBeenCalled();
      } finally {
        spyWindow.mockRestore();
      }
    });

    it('stays completely off in Expo non-standardBrowser mode', async () => {
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

      globalThis.fetch = vi.fn().mockImplementation((url: URL) => {
        if (url.pathname.endsWith('/environment')) {
          return Promise.resolve(jsonResponse({ object: 'environment', web_device_binding: 'enforce' }));
        }
        return Promise.resolve(jsonResponse({ response: { object: 'client', id: 'client_1', sessions: [] } }));
      });

      const clerk = new Clerk(PUBLISHABLE_KEY);
      await clerk.load({ standardBrowser: false });
      await clerk.getFapiClient().request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });

      expect(fakeIdb.openCalls).toHaveLength(0);
      expect(getItemSpy).not.toHaveBeenCalled();
      expect(setItemSpy).not.toHaveBeenCalled();
      for (const call of (globalThis.fetch as Mock).mock.calls) {
        const url = call[0] as URL;
        expect(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
        expect(url.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();
      }
    });

    it('imports browserDeviceBinding and Clerk cleanly when TextEncoder is absent', async () => {
      const originalTextEncoderDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'TextEncoder');
      delete (globalThis as Record<string, unknown>).TextEncoder;

      try {
        vi.resetModules();
        const bindingModule = await import('../browserDeviceBinding');
        const clerkModule = await import('../clerk');

        const clerk = new clerkModule.Clerk(PUBLISHABLE_KEY);
        clerk.__internal_onBeforeFetch(({ headers }) => {
          headers.set('DPoP', 'expo-native-proof-no-textencoder');
        });
        clerk.updateEnvironment(new Environment({ web_device_binding: 'enforce' } as EnvironmentJSON));

        await clerk.getFapiClient().request({ path: '/client', method: 'GET' });
        const [fetchedUrl, fetchInit] = (globalThis.fetch as Mock).mock.calls[0] as [URL, RequestInit];
        expect((fetchInit.headers as Headers).get('dpop')).toBe('expo-native-proof-no-textencoder');
        expect(fetchedUrl.searchParams.get(bindingModule.DEVICE_BINDING_QUERY_PARAM)).toBeNull();
        expect(fakeIdb.openCalls).toHaveLength(0);
      } finally {
        if (originalTextEncoderDescriptor) {
          Object.defineProperty(globalThis, 'TextEncoder', originalTextEncoderDescriptor);
        }
      }
    });

    it('still signs every browser fetch when non-native __internal_onBeforeFetch hooks are registered before or after environment loads', async () => {
      const clerkBefore = new Clerk(PUBLISHABLE_KEY);
      const hookOrderBefore: string[] = [];
      clerkBefore.__internal_onBeforeFetch(({ url }) => {
        hookOrderBefore.push('external');
        expect(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
        url.searchParams.set('trace', 'before');
      });
      clerkBefore.updateEnvironment(new Environment({ web_device_binding: 'enforce' } as EnvironmentJSON));

      await clerkBefore.getFapiClient().request({ path: '/client', method: 'GET' });
      const firstUrl = (globalThis.fetch as Mock).mock.calls[0][0] as URL;
      expect(hookOrderBefore).toEqual(['external']);
      expect(firstUrl.searchParams.get('trace')).toBe('before');
      expect(firstUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeTruthy();
      expect(firstUrl.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();

      const clerkAfter = new Clerk(PUBLISHABLE_KEY);
      clerkAfter.updateEnvironment(new Environment({ web_device_binding: 'enforce' } as EnvironmentJSON));
      clerkAfter.__internal_onBeforeFetch(({ url }) => {
        expect(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
        url.searchParams.set('trace', 'after');
      });

      await clerkAfter.getFapiClient().request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });
      const secondUrl = (globalThis.fetch as Mock).mock.calls[1][0] as URL;
      expect(secondUrl.searchParams.get('trace')).toBe('after');
      expect(secondUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeTruthy();
      expect(secondUrl.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();
    });

    it('keeps Expo DPoP header hooks working with no __clerk_dpop parameter or storage access', async () => {
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
      globalThis.fetch = vi
        .fn()
        .mockResolvedValue(jsonResponse({ object: 'token', jwt: 'tok_1', device_binding_nonce: 'nonce_native_1' }));

      const clerk = new Clerk(PUBLISHABLE_KEY);
      clerk.__internal_onBeforeFetch(({ headers, attempt }) => {
        headers.set('DPoP', `expo-native-proof-${attempt}`);
      });
      clerk.__internal_onFetchResponse(() => false);
      clerk.updateEnvironment(new Environment({ web_device_binding: 'enforce' } as EnvironmentJSON));

      await clerk.getFapiClient().request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });

      const [fetchedUrl, fetchInit] = (globalThis.fetch as Mock).mock.calls[0] as [URL, RequestInit];
      expect((fetchInit.headers as Headers).get('dpop')).toBe('expo-native-proof-0');
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();
      expect(fakeIdb.openCalls).toHaveLength(0);
      expect(getItemSpy).not.toHaveBeenCalled();
      expect(setItemSpy).not.toHaveBeenCalled();
    });

    it('stays off when Expo hooks are registered even after environment enables web_device_binding', async () => {
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
      globalThis.fetch = vi
        .fn()
        .mockResolvedValue(jsonResponse({ object: 'token', jwt: 'tok_1', device_binding_nonce: 'nonce_native_2' }));

      const clerk = new Clerk(PUBLISHABLE_KEY);
      clerk.updateEnvironment(new Environment({ web_device_binding: 'enforce' } as EnvironmentJSON));
      clerk.__internal_onBeforeFetch(({ headers, attempt }) => {
        headers.set('DPoP', `expo-late-proof-${attempt}`);
      });

      await clerk.getFapiClient().request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });

      const [fetchedUrl, fetchInit] = (globalThis.fetch as Mock).mock.calls[0] as [URL, RequestInit];
      expect((fetchInit.headers as Headers).get('dpop')).toBe('expo-late-proof-0');
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();
      expect(fakeIdb.openCalls).toHaveLength(0);
      expect(getItemSpy).not.toHaveBeenCalled();
      expect(setItemSpy).not.toHaveBeenCalled();
    });

    it('skips browser signing and storage when _is_native=1 is set on a request', async () => {
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');
      const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
      globalThis.fetch = vi
        .fn()
        .mockResolvedValue(jsonResponse({ object: 'token', jwt: 'tok_1', device_binding_nonce: 'nonce_native_3' }));

      const clerk = new Clerk(PUBLISHABLE_KEY);
      clerk.updateEnvironment(new Environment({ web_device_binding: 'enforce' } as EnvironmentJSON));
      clerk.__internal_onBeforeRequest(req => {
        req.url?.searchParams.append('_is_native', '1');
      });

      await clerk.getFapiClient().request({ path: '/client/sessions/sess_1/tokens', method: 'POST' });

      const fetchedUrl = (globalThis.fetch as Mock).mock.calls[0][0] as URL;
      expect(fetchedUrl.searchParams.get('_is_native')).toBe('1');
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();
      expect(fakeIdb.openCalls).toHaveLength(0);
      expect(getItemSpy).not.toHaveBeenCalled();
      expect(setItemSpy).not.toHaveBeenCalled();
    });

    it('also skips browser signing if a DPoP header is added directly on FapiClient before or after attach', async () => {
      const client = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      attachBrowserDeviceBinding(client, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
      });
      client.onBeforeFetch(({ headers, attempt }) => {
        headers.set('DPoP', `expo-proof-${attempt}`);
      });

      await client.request({ path: '/client', method: 'GET' });

      const [fetchedUrl, fetchInit] = (globalThis.fetch as Mock).mock.calls[0] as [URL, RequestInit];
      expect((fetchInit.headers as Headers).get('dpop')).toBe('expo-proof-0');
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_QUERY_PARAM)).toBeNull();
      expect(fetchedUrl.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBeNull();
      expect(fakeIdb.openCalls).toHaveLength(0);
    });
  });
});
