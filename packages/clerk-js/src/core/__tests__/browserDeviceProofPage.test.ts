import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEVICE_BINDING_DB_NAME, DEVICE_BINDING_STORE_NAME } from '../browserDeviceKey';
import { loadProofPageKey, runProofPage, signProofPageGet } from '../browserDeviceProofPage';

const FRONTEND_API = 'clerk.example.com';

function createFakeIndexedDB(options?: { hangOpen?: boolean; holdOpen?: (resume: () => void) => boolean }) {
  const databases = new Map<string, Map<string, Map<IDBValidKey, unknown>>>();

  const factory: IDBFactory = {
    open(name: string, version?: number) {
      const request: Record<string, any> = {
        result: undefined,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };
      if (options?.hangOpen) {
        return request as unknown as IDBOpenDBRequest;
      }
      const open = () => {
        const isNew = !databases.has(name);
        if (isNew) {
          databases.set(name, new Map());
        }
        const stores = databases.get(name)!;
        const db: Record<string, any> = {
          name,
          version: version ?? 1,
          objectStoreNames: { contains: (s: string) => stores.has(s) },
          createObjectStore: (s: string) => {
            if (!stores.has(s)) {
              stores.set(s, new Map());
            }
            return {};
          },
          close: vi.fn(),
          onversionchange: null,
          transaction: (storeName: string) => {
            const storeMap = stores.get(storeName);
            const tx: Record<string, any> = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore: () => ({
                get: (key: IDBValidKey) => {
                  const getReq: Record<string, any> = {
                    result: undefined,
                    error: null,
                    onsuccess: null,
                    onerror: null,
                  };
                  queueMicrotask(() => {
                    getReq.result = storeMap?.get(key);
                    getReq.onsuccess?.(new Event('success'));
                    tx.oncomplete?.(new Event('complete'));
                  });
                  return getReq;
                },
                add: (value: unknown, key: IDBValidKey) => {
                  const addReq: Record<string, any> = {
                    result: undefined,
                    error: null,
                    onsuccess: null,
                    onerror: null,
                  };
                  queueMicrotask(() => {
                    if (storeMap?.has(key)) {
                      const err = new DOMException('Key already exists', 'ConstraintError');
                      addReq.error = err;
                      const ev = new Event('error', { cancelable: true });
                      addReq.onerror?.(ev);
                      if (ev.defaultPrevented) {
                        tx.oncomplete?.(new Event('complete'));
                      } else {
                        tx.error = err;
                        tx.onerror?.(ev);
                        tx.onabort?.(new Event('abort'));
                      }
                      return;
                    }
                    storeMap?.set(key, value);
                    addReq.result = key;
                    addReq.onsuccess?.(new Event('success'));
                    tx.oncomplete?.(new Event('complete'));
                  });
                  return addReq;
                },
              }),
            };
            return tx;
          },
        };
        request.result = db;
        if (isNew && request.onupgradeneeded) {
          request.onupgradeneeded(new Event('upgradeneeded'));
        }
        request.onsuccess?.(new Event('success'));
      };
      if (!options?.holdOpen?.(open)) {
        queueMicrotask(open);
      }
      return request as unknown as IDBOpenDBRequest;
    },
    deleteDatabase: vi.fn() as any,
    cmp: vi.fn() as any,
    databases: vi.fn(() => Promise.resolve([])) as any,
  };

  return {
    factory,
    getRecord: (key: string) => databases.get(DEVICE_BINDING_DB_NAME)?.get(DEVICE_BINDING_STORE_NAME)?.get(key),
  };
}

function base64UrlToUint8Array(segment: string): Uint8Array {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (segment.length % 4)) % 4);
  const buf = Buffer.from(padded, 'base64');
  return new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

async function verifyGetProof(proof: string, expectedHtu: string, expectedIat: number) {
  const [hB64, pB64, sB64] = proof.split('.');
  const header = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(hB64)));
  const payload = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(pB64)));
  expect(header.typ).toBe('dpop+jwt');
  expect(header.alg).toBe('ES384');
  expect(header.jwk.kty).toBe('EC');
  expect(header.jwk.crv).toBe('P-384');
  expect('d' in header.jwk).toBe(false);
  expect(payload.htm).toBe('GET');
  expect(payload.htu).toBe(expectedHtu);
  expect(payload.iat).toBe(expectedIat);
  expect(payload.ath).toBeUndefined();
  expect(payload.clerk_sl).toBeUndefined();
  expect(payload.nonce).toBeUndefined();

  const publicKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    header.jwk,
    { name: 'ECDSA', namedCurve: 'P-384' },
    false,
    ['verify'],
  );
  const ok = await globalThis.crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-384' },
    publicKey,
    base64UrlToUint8Array(sB64),
    new TextEncoder().encode(`${hB64}.${pB64}`),
  );
  expect(ok).toBe(true);
  return { header, payload };
}

describe('browserDeviceProofPage', () => {
  const originalIndexedDB = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  let fakeIdb: ReturnType<typeof createFakeIndexedDB>;

  beforeEach(() => {
    fakeIdb = createFakeIndexedDB();
    Object.defineProperty(globalThis, 'indexedDB', { value: fakeIdb.factory, configurable: true, writable: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (originalIndexedDB) {
      Object.defineProperty(globalThis, 'indexedDB', originalIndexedDB);
    }
    delete (globalThis as { __clerkDeviceBindingProofPage?: unknown }).__clerkDeviceBindingProofPage;
  });

  it('loads existing key without replacement when allowCreate is false and creates only when allowed', async () => {
    expect(await loadProofPageKey(FRONTEND_API)).toBeNull();
    expect(fakeIdb.getRecord(FRONTEND_API)).toBeUndefined();

    const created = await loadProofPageKey(FRONTEND_API, { allowCreate: true, now: () => 1_797_292_800_000 });
    expect(created).not.toBeNull();
    expect(fakeIdb.getRecord(FRONTEND_API)).toBeDefined();

    const loaded = await loadProofPageKey(FRONTEND_API, { allowCreate: false });
    expect(loaded?.publicJwk).toEqual(created?.publicJwk);

    const notReplaced = await loadProofPageKey(FRONTEND_API, { allowCreate: true, now: () => 1_797_292_999_000 });
    expect(notReplaced?.publicJwk).toEqual(created?.publicJwk);
    expect(notReplaced?.createdAt).toBe(1_797_292_800_000);
  });

  it('signs GET proofs using server time plus monotonic performance.now delta', async () => {
    const key = await loadProofPageKey(FRONTEND_API, { allowCreate: true });
    expect(key).not.toBeNull();
    vi.spyOn(globalThis.performance, 'now').mockReturnValue(1_550);

    const proof = await signProofPageGet(
      key!,
      'https://clerk.example.com/v1/client/device_binding/approve?x=a%20b#frag',
      1_797_292_800,
      250,
    );
    await verifyGetProof(proof, 'https://clerk.example.com/v1/client/device_binding/approve', 1_797_292_801);
  });

  it('replaces with __clerk_dpop or __clerk_dpop_none while preserving unrelated query/hash bytes and preventing reload loops', async () => {
    const replaceMissing = vi.fn();
    const missingUrl = await runProofPage({
      frontendApi: FRONTEND_API,
      serverTime: 1_797_292_800,
      allowCreate: false,
      url: 'https://clerk.example.com/v1/oauth_callback?x=a%20b&flag#sec%201',
      replace: replaceMissing,
    });
    expect(missingUrl).toBe('https://clerk.example.com/v1/oauth_callback?x=a%20b&flag&__clerk_dpop_none=1#sec%201');
    expect(replaceMissing).toHaveBeenCalledWith(missingUrl);
    expect(fakeIdb.getRecord(FRONTEND_API)).toBeUndefined();

    const replaceCreated = vi.fn();
    const signedUrl = await runProofPage({
      frontendApi: FRONTEND_API,
      serverTime: 1_797_292_800,
      allowCreate: true,
      url: 'https://clerk.example.com/v1/oauth_callback?x=a%20b&flag#sec%201',
      replace: replaceCreated,
    });
    expect(signedUrl).toBeTruthy();
    expect(signedUrl).toContain('x=a%20b&flag&__clerk_dpop=');
    expect(signedUrl).toMatch(/#sec%201$/);
    const parsedSigned = new URL(signedUrl!);
    const proof = parsedSigned.searchParams.get('__clerk_dpop');
    expect(proof).toBeTruthy();
    await verifyGetProof(proof!, 'https://clerk.example.com/v1/oauth_callback', 1_797_292_800);

    const replaceLoop = vi.fn();
    expect(
      await runProofPage({
        frontendApi: FRONTEND_API,
        serverTime: 1_797_292_800,
        allowCreate: true,
        url: signedUrl!,
        replace: replaceLoop,
      }),
    ).toBeNull();
    expect(
      await runProofPage({
        frontendApi: FRONTEND_API,
        serverTime: 1_797_292_800,
        allowCreate: true,
        url: missingUrl!,
        replace: replaceLoop,
      }),
    ).toBeNull();
    expect(replaceLoop).not.toHaveBeenCalled();

    const hangingIdb = createFakeIndexedDB({ hangOpen: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: hangingIdb.factory, configurable: true, writable: true });
    const replaceTimeout = vi.fn();
    const timedOutUrl = await runProofPage({
      frontendApi: FRONTEND_API,
      serverTime: 1_797_292_800,
      allowCreate: false,
      timeoutMs: 15,
      url: 'https://clerk.example.com/v1/client/handshake?x=a%20b',
      replace: replaceTimeout,
    });
    expect(timedOutUrl).toBe('https://clerk.example.com/v1/client/handshake?x=a%20b&__clerk_dpop_none=1');
    expect(replaceTimeout).toHaveBeenCalledWith(timedOutUrl);
  });

  it('preserves empty query fields and detects encoded markers before reloading', async () => {
    const replace = vi.fn();
    const base = 'https://clerk.example.com/a%5Fb?x=a%20b&&flag&';
    const options = { frontendApi: '', serverTime: 1_797_292_800, replace };
    expect(await runProofPage({ ...options, url: base + '#frag' })).toBe(base + '&__clerk_dpop_none=1#frag');
    for (const marker of ['%5F%5Fclerk_dpop_none=1', '__%63lerk_dpop=proof']) {
      expect(await runProofPage({ ...options, url: base + marker + '#frag' })).toBeNull();
    }
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it('releases first-key setup at the proof page timeout and signs on a later visit', async () => {
    let opens = 0;
    let hold!: (resume: () => void) => void;
    const stalled = new Promise<() => void>(resolve => (hold = resolve));
    fakeIdb = createFakeIndexedDB({
      holdOpen: resume => {
        if (++opens !== 2) {
          return false;
        }
        hold(resume);
        return true;
      },
    });
    Object.defineProperty(globalThis, 'indexedDB', { value: fakeIdb.factory });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    const generate = vi.spyOn(globalThis.crypto.subtle, 'generateKey');
    const url = 'https://clerk.example.com/v1/oauth_callback?keep=1';
    const options = { frontendApi: FRONTEND_API, serverTime: 1_797_292_800, allowCreate: true, url };
    const replace = vi.fn();
    const pending = runProofPage({ ...options, timeoutMs: 25, replace });
    const resume = await stalled;
    await vi.advanceTimersByTimeAsync(25);
    expect(await pending).toBe(url + '&__clerk_dpop_none=1');
    expect(fakeIdb.getRecord(FRONTEND_API)).toBeUndefined();

    const next = await runProofPage({ ...options, replace: vi.fn() });
    const proof = new URL(next!).searchParams.get('__clerk_dpop');
    const { header } = await verifyGetProof(proof!, 'https://clerk.example.com/v1/oauth_callback', 1_797_292_800);
    resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(fakeIdb.getRecord(FRONTEND_API)).toMatchObject({ publicJwk: header.jwk });
  });

  it('executes the self-contained proof-page IIFE artifact without Clerk initialization or external runtime dependencies', async () => {
    const iifePath = path.resolve(__dirname, '../../../dist/browser-device-binding-proof-page.iife.js');
    if (!fs.existsSync(iifePath)) {
      return;
    }
    const source = fs.readFileSync(iifePath, 'utf8');
    expect(source).not.toContain('ClerkAPIResponseError');
    expect(source).not.toContain('fapiClient');
    expect(source).not.toContain('AuthCookieService');
    expect(source).not.toContain('require(');

    vm.runInThisContext(source);
    const api = (globalThis as { __clerkDeviceBindingProofPage?: Record<string, any> }).__clerkDeviceBindingProofPage;
    expect(api).toBeDefined();
    expect(typeof api?.loadProofPageKey).toBe('function');
    expect(typeof api?.signProofPageGet).toBe('function');
    expect(typeof api?.runProofPage).toBe('function');

    const replace = vi.fn();
    const outUrl = await api!.runProofPage({
      frontendApi: FRONTEND_API,
      serverTime: 1_797_292_800,
      allowCreate: true,
      url: 'https://clerk.example.com/v1/client/handshake?keep=1',
      replace,
    });
    expect(replace).toHaveBeenCalledWith(outUrl);
    const proof = new URL(outUrl).searchParams.get('__clerk_dpop');
    expect(proof).toBeTruthy();
    await verifyGetProof(proof!, 'https://clerk.example.com/v1/client/handshake', 1_797_292_800);
  });
});
