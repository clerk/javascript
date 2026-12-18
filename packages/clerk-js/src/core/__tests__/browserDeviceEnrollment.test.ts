import { createHash } from 'node:crypto';

import { logger } from '@clerk/shared/logger';
import type { ClientJSON, ClientResource, EnvironmentJSON } from '@clerk/shared/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { debugLogger } from '@/utils/debug';

import {
  __internal_resetBrowserDeviceBindingStorage,
  attachBrowserDeviceBinding,
  BrowserDeviceBindingSigner,
  DEVICE_BINDING_DB_NAME,
  DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX,
  DEVICE_BINDING_QUERY_PARAM,
  DEVICE_BINDING_STORE_NAME,
} from '../browserDeviceBinding';
import {
  computeBrowserDeviceKeyJkt,
  createBrowserDeviceEnrollmentController,
  DEVICE_BINDING_APPROVE_PATH,
  DEVICE_BINDING_DISCOVER_PATH,
  DEVICE_BINDING_KEYS_PATH,
  discoverBrowserDeviceBinding,
} from '../browserDeviceEnrollment';
import { Clerk } from '../clerk';
import { createFapiClient } from '../fapiClient';
import { Client } from '../resources/Client';
import { Environment } from '../resources/Environment';

declare const jsdom: { reconfigure: (options: { url: string }) => void };

const FRONTEND_API = 'clerk.example.com';
const PUBLISHABLE_KEY = 'pk_live_Y2xlcmsuZXhhbXBsZS5jb20k';
const APPROVE_ANSWER = {
  object: 'device_binding_discovery',
  action: 'approve',
  approve_url: `https://${FRONTEND_API}/v1${DEVICE_BINDING_APPROVE_PATH}`,
};

function createFakeIndexedDB() {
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
      queueMicrotask(() => {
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

function createFakeStorage(options: { failGet?: boolean; failSet?: boolean } = {}): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => {
      if (options.failGet) {
        throw new DOMException('Blocked', 'SecurityError');
      }
      return map.get(key) ?? null;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      if (options.failSet) {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      map.set(key, value);
    },
  };
}

function setWindowUrl(href: string, state: unknown = { appKey: 'keep' }) {
  const parsed = new URL(href);
  jsdom.reconfigure({ url: parsed.origin });
  const locationObj = {
    href: parsed.href,
    origin: parsed.origin,
    protocol: parsed.protocol,
    host: parsed.host,
    hostname: parsed.hostname,
    port: parsed.port,
    pathname: parsed.pathname,
    search: parsed.search,
    hash: parsed.hash,
  };
  let currentState = state;
  const replaceState = vi.fn((nextState: unknown, _title: string, nextUrl?: string | URL | null) => {
    currentState = nextState;
    if (nextUrl) {
      const updated = new URL(String(nextUrl), locationObj.origin);
      locationObj.href = updated.href;
      locationObj.pathname = updated.pathname;
      locationObj.search = updated.search;
      locationObj.hash = updated.hash;
    }
  });
  const pushState = vi.fn();

  Object.defineProperty(window, 'location', { value: locationObj, configurable: true, writable: true });
  Object.defineProperty(window, 'history', {
    value: {
      get state() {
        return currentState;
      },
      replaceState,
      pushState,
    },
    configurable: true,
    writable: true,
  });

  return { locationObj, replaceState, pushState, getState: () => currentState };
}

function base64UrlToUint8Array(segment: string): Uint8Array {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (segment.length % 4)) % 4);
  const buf = Buffer.from(padded, 'base64');
  return new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

function decodeBase64UrlJson<T = Record<string, any>>(segment: string): T {
  return JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(segment))) as T;
}

async function verifyEs384Proof(proof: string, expectedMethod: 'GET' | 'POST', expectedHtu: string) {
  const parts = proof.split('.');
  expect(parts).toHaveLength(3);
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ typ: string; alg: string; jwk: JsonWebKey }>(headerB64);
  const payload = decodeBase64UrlJson<{
    jti: string;
    htm: string;
    htu: string;
    iat: number;
    ath?: string;
    clerk_sl?: string;
  }>(payloadB64);
  expect(header.typ).toBe('dpop+jwt');
  expect(header.alg).toBe('ES384');
  expect(header.jwk.kty).toBe('EC');
  expect(header.jwk.crv).toBe('P-384');
  expect('d' in header.jwk).toBe(false);
  expect(payload.htm).toBe(expectedMethod);
  expect(payload.htu).toBe(expectedHtu);
  expect(payload.ath).toBeUndefined();
  expect(payload.clerk_sl).toBeUndefined();

  const publicKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    header.jwk,
    { name: 'ECDSA', namedCurve: 'P-384' },
    false,
    ['verify'],
  );
  const sigBytes = base64UrlToUint8Array(sigB64);
  const verified = await globalThis.crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-384' },
    publicKey,
    sigBytes as BufferSource,
    new TextEncoder().encode(`${headerB64}.${payloadB64}`),
  );
  expect(verified).toBe(true);

  const canonical = JSON.stringify({ crv: header.jwk.crv, kty: header.jwk.kty, x: header.jwk.x, y: header.jwk.y });
  const jkt = createHash('sha256').update(canonical).digest('base64url');
  return { header, payload, jkt };
}

function makeClient(options: {
  id?: string;
  deviceBinding?: { key: 'enrolled' | 'unknown' | 'none'; frontend_api_key: boolean } | null;
  signedIn?: boolean;
}): ClientResource {
  const sessions =
    options.signedIn === false
      ? []
      : [{ id: 'sess_active_1', status: 'active' } as unknown as ClientResource['signedInSessions'][number]];
  return {
    id: options.id ?? 'client_1',
    deviceBinding: options.deviceBinding ?? null,
    sessions,
    signedInSessions: sessions,
  } as unknown as ClientResource;
}

function toUrl(input: RequestInfo | URL): URL {
  if (input instanceof URL) {
    return new URL(input.href);
  }
  return new URL(typeof input === 'string' ? input : input.url);
}

function makeJsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    headers: new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' }),
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as unknown as Response;
}

async function flushMicrotasks(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    await new Promise(resolve => setTimeout(resolve, 0));
  }
}

describe('browserDeviceEnrollment (BR-JS-3)', () => {
  const originalFetch = globalThis.fetch;
  const originalIndexedDB = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const originalSessionStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const originalLocation = Object.getOwnPropertyDescriptor(window, 'location');
  const originalHistory = Object.getOwnPropertyDescriptor(window, 'history');
  const originalReferrer = Object.getOwnPropertyDescriptor(Document.prototype, 'referrer');
  const originalTop = Object.getOwnPropertyDescriptor(window, 'top');

  const setDocumentReferrer = (referrer: string) => {
    Object.defineProperty(document, 'referrer', { value: referrer, configurable: true });
  };

  let fakeIdb: ReturnType<typeof createFakeIndexedDB>;
  let fakeSessionStorage: Storage;
  let fakeLocalStorage: Storage;

  beforeEach(() => {
    __internal_resetBrowserDeviceBindingStorage();
    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    fakeIdb = createFakeIndexedDB();
    fakeSessionStorage = createFakeStorage();
    fakeLocalStorage = createFakeStorage();
    Object.defineProperty(globalThis, 'indexedDB', { value: fakeIdb.factory, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: fakeSessionStorage,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: fakeLocalStorage,
      configurable: true,
      writable: true,
    });
    document.cookie = '__clerk_key_relink=; max-age=0';
    setDocumentReferrer('');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
    if (originalIndexedDB) {
      Object.defineProperty(globalThis, 'indexedDB', originalIndexedDB);
    }
    if (originalSessionStorage) {
      Object.defineProperty(globalThis, 'sessionStorage', originalSessionStorage);
    }
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    }
    if (originalLocation) {
      Object.defineProperty(window, 'location', originalLocation);
    }
    if (originalHistory) {
      Object.defineProperty(window, 'history', originalHistory);
    }
    if (originalReferrer) {
      Object.defineProperty(document, 'referrer', originalReferrer);
    }
    if (originalTop) {
      Object.defineProperty(window, 'top', originalTop);
    }
    document.cookie = '__clerk_key_relink=; max-age=0';
  });

  it('computes RFC 7638 SHA-256 base64url jkt matching canonical JSON order', async () => {
    const signer = new BrowserDeviceBindingSigner(FRONTEND_API);
    const settled = await signer.ensureKey();
    expect(settled.status).toBe('ready');
    if (settled.status !== 'ready') {
      return;
    }

    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const expected = createHash('sha256')
      .update(
        JSON.stringify({
          crv: 'P-384',
          kty: 'EC',
          x: settled.key.publicJwk.x,
          y: settled.key.publicJwk.y,
        }),
      )
      .digest('base64url');
    expect(jkt).toBe(expected);
    expect(jkt).toHaveLength(43);
  });

  it('performs zero navigation, zero discovery, zero history mutation, and zero iframe/popup after enrolled fetch sign-in even when frontend_api_key is false and relink cookie is present', async () => {
    const nav = setWindowUrl('https://app.example.com/workspace?filter=open#draft', { formDraft: 'hello' });
    document.cookie = '__clerk_key_relink=1';
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const createElementSpy = vi.spyOn(document, 'createElement');
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const clerk = new Clerk(PUBLISHABLE_KEY, {
      allowedRedirectOrigins: ['https://app.example.com', 'https://admin.example.com'],
    });
    const navigateSpy = vi.spyOn(clerk, '__internal_windowNavigate');

    await clerk.__internal_setEnvironment({
      web_device_binding: 'enforce',
    } as unknown as EnvironmentJSON);

    const enrolledClient = Client.getOrCreateInstance({
      object: 'client',
      id: 'client_enrolled_1',
      sessions: [
        {
          object: 'session',
          id: 'sess_1',
          status: 'active',
          expire_at: Date.now() + 60_000,
          abandon_at: Date.now() + 60_000,
          created_at: Date.now(),
          updated_at: Date.now(),
          last_active_at: Date.now(),
        },
      ],
      sign_in: null,
      sign_up: null,
      last_active_session_id: 'sess_1',
      last_authentication_strategy: 'password',
      cookie_expires_at: Date.now() + 86_400_000,
      device_binding: { key: 'enrolled', frontend_api_key: false },
      created_at: Date.now(),
      updated_at: Date.now(),
    } as unknown as ClientJSON);

    clerk.updateClient(enrolledClient);
    await flushMicrotasks();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(nav.replaceState).not.toHaveBeenCalled();
    expect(nav.pushState).not.toHaveBeenCalled();
    expect(nav.locationObj.href).toBe('https://app.example.com/workspace?filter=open#draft');
    expect(nav.getState()).toEqual({ formDraft: 'hello' });
    expect(openSpy).not.toHaveBeenCalled();
    expect(createElementSpy.mock.calls.some(([tag]) => String(tag).toLowerCase() === 'iframe')).toBe(false);
    expect(fakeSessionStorage.length).toBe(0);
  });

  it('does nothing for device_binding.key=none, unbound clients, or signed-out bound clients, and clears stale state on new unbound identity HTTP 200', async () => {
    setWindowUrl('https://admin.example.com/app');
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const navigate = vi.fn();
    const signer = attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate,
    });
    await signer.ensureKey();

    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'stale_state_1234567890',
        origin: 'https://admin.example.com',
        jkt: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        returnUrl: 'https://admin.example.com/app',
        clientId: 'client_old',
        phase: 'awaiting_sponsor',
        sponsorAttempted: true,
        approvalAttempted: false,
        createdAt: 1000,
        expiresAt: 121000,
      }),
    );

    const controller = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate,
    });

    await controller.onClientUpdate(
      makeClient({ id: 'client_old', deviceBinding: { key: 'none', frontend_api_key: false } }),
    );
    await controller.onClientUpdate(
      makeClient({ id: 'client_old', deviceBinding: { key: 'unknown', frontend_api_key: false }, signedIn: false }),
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();

    await controller.onClientUpdate(makeClient({ id: 'client_new_unbound', deviceBinding: null, signedIn: false }));
    expect(fakeSessionStorage.getItem(storageKey)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('executes direct B -> A -> B -> POST /keys app-to-app sponsorship with real ES384 proofs, exact referrer origin, replace navigation, and original URL/state restoration', async () => {
    const idbA = createFakeIndexedDB();
    const idbB = createFakeIndexedDB();
    const tabStorageB = createFakeStorage();
    let nowMs = 1_797_292_800_000;

    Object.defineProperty(globalThis, 'indexedDB', { value: idbA.factory, configurable: true, writable: true });
    const seedSignerA = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => nowMs });
    const settledA = await seedSignerA.ensureKey();
    expect(settledA.status).toBe('ready');
    if (settledA.status !== 'ready') {
      return;
    }
    const jktA = await computeBrowserDeviceKeyJkt(settledA.key.publicJwk);
    expect(idbA.getRecord(DEVICE_BINDING_DB_NAME, DEVICE_BINDING_STORE_NAME, FRONTEND_API)).toBeDefined();

    Object.defineProperty(globalThis, 'indexedDB', { value: idbB.factory, configurable: true, writable: true });
    const seedSignerB = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => nowMs });
    const settledB = await seedSignerB.ensureKey();
    expect(settledB.status).toBe('ready');
    if (settledB.status !== 'ready') {
      return;
    }
    const jktB = await computeBrowserDeviceKeyJkt(settledB.key.publicJwk);
    expect(jktB).not.toBe(jktA);

    const syntheticTicket = 'ticket_256bit_synthetic_value_0123456789abcdef';
    const syntheticCode = '4f8a2c91-0e3b-4d7a-9b1f-2c5e8a3d6f01';
    let capturedState = '';
    const seenRequests: Array<{ url: URL; init: RequestInit }> = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = toUrl(input);
      seenRequests.push({ url, init });
      const headers = new Headers(init.headers);
      expect(headers.has('authorization')).toBe(false);
      expect(headers.has('dpop')).toBe(false);
      expect(headers.get('content-type')).toBe('application/x-www-form-urlencoded');
      expect(init.credentials).toBe('include');
      expect(init.redirect).toBe('manual');
      expect(init.cache).toBe('no-store');

      const proof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM);
      expect(proof).toBeTruthy();
      const verified = await verifyEs384Proof(proof!, 'POST', `${url.origin}${url.pathname}`);
      const bodyParams = new URLSearchParams(typeof init.body === 'string' ? init.body : '');

      if (url.pathname === `/v1${DEVICE_BINDING_DISCOVER_PATH}`) {
        if (verified.jkt === jktB && [...bodyParams.keys()].length === 0) {
          return makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'sponsor',
            sponsor_origin: 'https://app.example.com',
          });
        }
        if (verified.jkt === jktB && bodyParams.has('__clerk_key_state')) {
          expect([...bodyParams.keys()].sort()).toEqual(['__clerk_key_state', 'return_path']);
          expect(bodyParams.get('return_path')).toBe('/settings');
          capturedState = bodyParams.get('__clerk_key_state')!;
          expect(capturedState.length).toBeGreaterThanOrEqual(22);
          return makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'sponsor',
            sponsor_origin: 'https://app.example.com',
            ticket: syntheticTicket,
          });
        }
        if (verified.jkt === jktA && bodyParams.get('ticket') === syntheticTicket) {
          expect([...bodyParams.keys()]).toEqual(['ticket']);
          return makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'return',
            redirect_url: `https://admin.example.com/#__clerk_key_state=${encodeURIComponent(capturedState)}&__clerk_key_code=${encodeURIComponent(syntheticCode)}`,
          });
        }
      }

      if (url.pathname === `/v1${DEVICE_BINDING_KEYS_PATH}`) {
        expect(verified.jkt).toBe(jktB);
        expect([...bodyParams.keys()]).toEqual(['code']);
        expect(bodyParams.get('code')).toBe(syntheticCode);
        return makeJsonResponse({
          object: 'device_binding_key',
          jkt: jktB,
          origin: 'https://admin.example.com',
          enrolled: true,
        });
      }

      return makeJsonResponse({ errors: [{ code: 'unexpected' }] }, 400);
    }) as unknown as typeof fetch;

    Object.defineProperty(globalThis, 'indexedDB', { value: idbB.factory, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: tabStorageB, configurable: true, writable: true });
    setWindowUrl('https://admin.example.com/settings?tab=billing&x=a%20b&flag#sec%201', { route: 'settings' });

    const navB1 = vi.fn();
    const fapiB1 = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signerB1 = attachBrowserDeviceBinding(fapiB1, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
    });
    const controllerB1 = createBrowserDeviceEnrollmentController(fapiB1, signerB1, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: navB1,
    });

    await controllerB1.onClientUpdate(
      makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    expect(navB1).toHaveBeenCalledTimes(1);
    const sponsorNavUrl = navB1.mock.calls[0][0] as URL;
    expect(sponsorNavUrl.href).toBe(`https://app.example.com/#__clerk_key_ticket=${syntheticTicket}`);
    expect(sponsorNavUrl.href).not.toContain('settings');

    Object.defineProperty(globalThis, 'indexedDB', { value: idbA.factory, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: createFakeStorage(),
      configurable: true,
      writable: true,
    });
    const locA = setWindowUrl(`${sponsorNavUrl.href}`, { appAState: true });
    // Even with a stripped referrer (e.g. Referrer-Policy: no-referrer), ticket exchange succeeds
    // because FAPI binds requesting_origin server-side in the ticket payload.
    setDocumentReferrer('');
    const navA = vi.fn();
    const fapiA = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const signerA = attachBrowserDeviceBinding(fapiA, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
    });
    const controllerA = createBrowserDeviceEnrollmentController(fapiA, signerA, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: navA,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'enrolled', frontend_api_key: false } }),
    });

    await controllerA.start();
    expect(locA.locationObj.href).toBe('https://app.example.com/');
    expect(locA.getState()).toEqual({ appAState: true });
    expect(navA).toHaveBeenCalledTimes(1);
    const returnNavUrl = navA.mock.calls[0][0] as URL;
    expect(navA.mock.calls[0][1]).toEqual({ replace: true });
    expect(returnNavUrl.origin).toBe('https://admin.example.com');
    expect(returnNavUrl.pathname).toBe('/');
    expect(returnNavUrl.search).toBe('');
    expect(returnNavUrl.hash).toBe(
      `#__clerk_key_state=${encodeURIComponent(capturedState)}&__clerk_key_code=${encodeURIComponent(syntheticCode)}`,
    );

    nowMs += 5_000;
    Object.defineProperty(globalThis, 'indexedDB', { value: idbB.factory, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: tabStorageB, configurable: true, writable: true });
    const locB2 = setWindowUrl(returnNavUrl.href, null);
    const onEnrolled = vi.fn();
    const navB2 = vi.fn();
    const fapiB2 = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signerB2 = attachBrowserDeviceBinding(fapiB2, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
    });
    const controllerB2 = createBrowserDeviceEnrollmentController(fapiB2, signerB2, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: navB2,
      onEnrolled,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    });

    await controllerB2.start();
    expect(onEnrolled).toHaveBeenCalledTimes(1);
    expect(navB2).toHaveBeenCalledTimes(1);
    expect((navB2.mock.calls[0][0] as URL).href).toBe(
      'https://admin.example.com/settings?tab=billing&x=a%20b&flag#sec%201',
    );
    expect(navB2.mock.calls[0][1]).toEqual({ replace: true });
    expect(signerB2.handoffNavigating).toBe(true);
    expect(locB2.locationObj.href).toBe('https://admin.example.com/');
    expect(seenRequests).toHaveLength(4);
    expect(seenRequests.some(r => r.url.pathname.includes('/link') || r.url.pathname.includes('/approve'))).toBe(false);
  });

  it('uses direct /approve without sponsorship when discovery returns action=approve (and supports proxyUrl)', async () => {
    const proxyUrl = 'https://app.example.com/__clerk';
    setWindowUrl('https://admin.example.com/dashboard?view=all#top', { keep: 'yes' });
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      proxyUrl,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signer = attachBrowserDeviceBinding(fapiClient, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const settled = await signer.ensureKey();
    expect(settled.status).toBe('ready');
    if (settled.status !== 'ready') {
      return;
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      expect(url.origin).toBe('https://app.example.com');
      expect(url.pathname).toBe(`/__clerk/v1${DEVICE_BINDING_DISCOVER_PATH}`);
      await verifyEs384Proof(
        url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!,
        'POST',
        `https://app.example.com/__clerk/v1${DEVICE_BINDING_DISCOVER_PATH}`,
      );
      return makeJsonResponse({
        ...APPROVE_ANSWER,
        approve_url: `${proxyUrl}/v1${DEVICE_BINDING_APPROVE_PATH}`,
      });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const navigate = vi.fn();
    const controller = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate,
    });

    await controller.onClientUpdate(
      makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    const approveUrl = navigate.mock.calls[0][0] as URL;
    expect(approveUrl.origin).toBe('https://app.example.com');
    expect(approveUrl.pathname).toBe(`/__clerk/v1${DEVICE_BINDING_APPROVE_PATH}`);
    expect(approveUrl.searchParams.get('jkt')).toBe(jkt);
    expect(approveUrl.searchParams.get('redirect_url')).toBe('https://admin.example.com/dashboard');
    expect(approveUrl.searchParams.get('__clerk_key_state')).toBeTruthy();
  });

  it('provides reusable signed discovery helper for BR-JS-4 no-SID recovery without navigating or generating a substitute key', async () => {
    const loc = setWindowUrl('https://app.example.com/inbox?page=2#unread');
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const signer = attachBrowserDeviceBinding(fapiClient, { frontendApi: FRONTEND_API, isEnabled: () => true });

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = toUrl(input);
      expect(url.pathname).toBe(`/v1${DEVICE_BINDING_DISCOVER_PATH}`);
      expect(init.body).toBe('');
      expect(init.credentials).toBe('include');
      expect(init.redirect).toBe('manual');
      expect(init.cache).toBe('no-store');
      await verifyEs384Proof(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!, 'POST', `${url.origin}${url.pathname}`);
      return makeJsonResponse({
        object: 'device_binding_discovery',
        action: 'resume',
        session_id: 'sess_recovered_42',
      });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const missing = await discoverBrowserDeviceBinding(fapiClient, signer, {
      requireExistingKey: true,
      isEnabled: () => true,
    });
    expect(missing).toEqual({ ok: false, result: { action: 'unavailable' } });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fakeIdb.getRecord(DEVICE_BINDING_DB_NAME, DEVICE_BINDING_STORE_NAME, FRONTEND_API)).toBeUndefined();

    await signer.ensureKey();
    const res = await discoverBrowserDeviceBinding(fapiClient, signer, {
      requireExistingKey: true,
      isEnabled: () => true,
    });
    expect(res).toEqual({
      ok: true,
      status: 200,
      result: { action: 'resume', sessionId: 'sess_recovered_42' },
    });
    expect(loc.replaceState).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(
      makeJsonResponse({
        ...APPROVE_ANSWER,
        session_id: 'should_not_leak',
      }),
    );
    const mixed = await discoverBrowserDeviceBinding(fapiClient, signer, { requireExistingKey: true });
    expect(mixed.result).toEqual({ action: 'unavailable' });

    fetchMock.mockResolvedValueOnce(
      makeJsonResponse({ errors: [{ code: 'service_unavailable', message: 'down' }] }, 503),
    );
    const outage = await discoverBrowserDeviceBinding(fapiClient, signer, { requireExistingKey: true });
    expect(outage).toEqual({
      ok: false,
      status: 503,
      errorCode: 'service_unavailable',
      result: { action: 'unavailable' },
    });
  });

  it('handles 303 unproven approval return and relink marker by stripping params, restoring URL/state, and stopping without loops or reset', async () => {
    const nowMs = 1_797_292_800_000;
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signer = attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
    });
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);

    const stateToken = 'state_token_128bit_minimum_length_abc';
    fakeSessionStorage.setItem(
      `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`,
      JSON.stringify({
        state: stateToken,
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/settings?keep=1#frag',
        clientId: 'client_1',
        phase: 'awaiting_approval',
        sponsorAttempted: true,
        approvalAttempted: true,
        createdAt: nowMs - 5_000,
        expiresAt: nowMs + 60_000,
      }),
    );

    document.cookie = '__clerk_key_relink=1';
    const loc = setWindowUrl(
      `https://admin.example.com/settings?keep=1&__clerk_key_error=unproven&__clerk_key_state=${stateToken}#frag`,
      { tabCtx: 7 },
    );
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const navigate = vi.fn();

    const controller = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    });

    await controller.start();
    expect(loc.locationObj.href).toBe('https://admin.example.com/settings?keep=1#frag');
    expect(loc.getState()).toEqual({ tabCtx: 7 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();

    await controller.onClientUpdate(
      makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('strips the ticket synchronously and bootstraps a sponsor page without a substitute key', async () => {
    const loc = setWindowUrl('https://app.example.com/home?keep=1#__clerk_key_ticket=sync_ticket_123&part=2', { s: 1 });
    const fetchMock = vi.fn(() => Promise.resolve(makeJsonResponse({ response: {} })));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const navigate = vi.fn();
    const signer = attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate,
    });

    expect(loc.locationObj.href).toBe('https://app.example.com/home?keep=1#part=2');
    expect(loc.getState()).toEqual({ s: 1 });

    expect(await signer.loadExistingKey()).toBeNull();
    await fapiClient.request({ method: 'GET', path: '/client' });
    expect(await signer.loadExistingKey()).toBeNull();
    expect(fakeIdb.getRecord(DEVICE_BINDING_DB_NAME, DEVICE_BINDING_STORE_NAME, FRONTEND_API)).toBeUndefined();

    await flushMicrotasks();
    expect(navigate).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('handles duplicate tab 403 device_binding_enrollment_invalid and key-loss unavailable discovery without loops or reset', async () => {
    const nowMs = 1_797_292_800_000;
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signer = attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
    });
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    const navigate = vi.fn();

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'dup_tab_state_1234567890',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/tab2?x=1',
        clientId: 'client_dup_tab',
        phase: 'awaiting_approval',
        sponsorAttempted: false,
        approvalAttempted: true,
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    const locTab2 = setWindowUrl(
      'https://admin.example.com/tab2?__clerk_key_code=already_consumed_code&__clerk_key_state=dup_tab_state_1234567890',
    );
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        makeJsonResponse(
          { errors: [{ code: 'device_binding_enrollment_invalid', message: 'Code already used' }] },
          403,
        ),
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const cTab2 = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => makeClient({ id: 'client_dup_tab', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    });
    await cTab2.start();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('failed');
    expect(locTab2.locationObj.href).toBe('https://admin.example.com/tab2');
    expect(navigate).toHaveBeenCalledTimes(1);
    expect((navigate.mock.calls[0][0] as URL).href).toBe('https://admin.example.com/tab2?x=1');
    expect(navigate.mock.calls[0][1]).toEqual({ replace: true });
    navigate.mockClear();

    fakeSessionStorage.clear();
    setWindowUrl('https://app.example.com/dashboard');
    fetchMock.mockResolvedValueOnce(makeJsonResponse({ object: 'device_binding_discovery', action: 'unavailable' }));
    const cKeyLoss = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
    });
    await cKeyLoss.onClientUpdate(
      makeClient({ id: 'client_key_loss', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    await cKeyLoss.onClientUpdate(
      makeClient({ id: 'client_key_loss', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('rejects invalid sponsor_origin and link redirect_url targets and never redirects to a URL in the fragment', async () => {
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signer = attachBrowserDeviceBinding(fapiClient, { frontendApi: FRONTEND_API, isEnabled: () => true });
    await signer.ensureKey();

    const badSponsors = [
      'http://app.example.com',
      'javascript:alert(1)',
      'https://localhost',
      'https://127.0.0.1',
      'https://[::1]',
      'https://app.example.com.',
      'https://admin.example.com',
      'https://user:pass@app.example.com',
      'https://app.example.com:8443',
      'https://app.example.com/path',
    ];

    for (const sponsorOrigin of badSponsors) {
      fakeSessionStorage.clear();
      setWindowUrl('https://admin.example.com/page');
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(
          makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'sponsor',
            sponsor_origin: sponsorOrigin,
            ticket: 'valid_ticket_123',
          }),
        ),
      ) as unknown as typeof fetch;
      const navigate = vi.fn();
      const controller = createBrowserDeviceEnrollmentController(fapiClient, signer, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        navigate,
      });
      await controller.onClientUpdate(
        makeClient({ id: `client_${sponsorOrigin}`, deviceBinding: { key: 'unknown', frontend_api_key: false } }),
      );
      expect(navigate).not.toHaveBeenCalled();
    }

    // FAPI enforces the registrable-site boundary server-side so sibling/parent origins under
    // deeper FAPI hostnames (e.g. clerk.app.example.com sponsoring admin.example.com or example.com) succeed.
    for (const allowedSponsor of ['https://admin.example.com', 'https://example.com']) {
      fakeSessionStorage.clear();
      setWindowUrl('https://portal.example.com/page');
      const deepFapi = createFapiClient({
        frontendApi: 'clerk.app.example.com',
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      const deepSigner = attachBrowserDeviceBinding(deepFapi, {
        frontendApi: 'clerk.app.example.com',
        isEnabled: () => true,
      });
      await deepSigner.ensureKey();
      let call = 0;
      globalThis.fetch = vi.fn(() => {
        call += 1;
        return Promise.resolve(
          makeJsonResponse(
            call === 1
              ? { object: 'device_binding_discovery', action: 'sponsor', sponsor_origin: allowedSponsor }
              : {
                  object: 'device_binding_discovery',
                  action: 'sponsor',
                  sponsor_origin: allowedSponsor,
                  ticket: 'valid_ticket_deep',
                },
          ),
        );
      }) as unknown as typeof fetch;
      const navigate = vi.fn();
      const controller = createBrowserDeviceEnrollmentController(deepFapi, deepSigner, {
        frontendApi: 'clerk.app.example.com',
        isEnabled: () => true,
        navigate,
      });
      await controller.onClientUpdate(
        makeClient({ id: `client_deep_${allowedSponsor}`, deviceBinding: { key: 'unknown', frontend_api_key: false } }),
      );
      expect(navigate).toHaveBeenCalledTimes(1);
      expect((navigate.mock.calls[0][0] as URL).href).toBe(`${allowedSponsor}/#__clerk_key_ticket=valid_ticket_deep`);
    }

    const badReturnRedirects = [
      'http://admin.example.com/#__clerk_key_state=abc&__clerk_key_code=def',
      'javascript:alert(1)',
      'https://localhost/#__clerk_key_state=abc&__clerk_key_code=def',
      'https://127.0.0.1/#__clerk_key_state=abc&__clerk_key_code=def',
      'https://admin.example.com./#__clerk_key_state=abc&__clerk_key_code=def',
      'https://app.example.com/#__clerk_key_state=abc&__clerk_key_code=def',
      'https://admin.example.com//nested#__clerk_key_state=abc&__clerk_key_code=def',
      'https://admin.example.com/a%2fb#__clerk_key_state=abc&__clerk_key_code=def',
      'https://admin.example.com/?q=1#__clerk_key_state=abc&__clerk_key_code=def',
      'https://admin.example.com/nested?q=1#__clerk_key_state=abc&__clerk_key_code=def',
      'https://admin.example.com/#__clerk_key_state=abc',
      'https://admin.example.com/#__clerk_key_code=def',
      'https://admin.example.com/#__clerk_key_code=def&__clerk_key_error=err',
      'https://admin.example.com/#__clerk_key_state=abc&__clerk_key_code=def&extra=1',
      'https://admin.example.com/#__clerk_key_state=abc&__clerk_key_state=xyz',
      'https://admin.example.com/?__clerk_key_state=abc&__clerk_key_code=def',
      `https://${FRONTEND_API}/v1/client/device_binding/complete?__clerk_key_state=abc&__clerk_key_code=def&extra=1`,
      `https://${FRONTEND_API}/v1/client/device_binding/complete?__clerk_key_state=abc&__clerk_key_code=def#frag`,
      `https://${FRONTEND_API}/v1/client/device_binding/complete?__clerk_key_state=abc`,
    ];

    setDocumentReferrer('');
    for (const redirectUrl of badReturnRedirects) {
      setWindowUrl('https://app.example.com/#__clerk_key_ticket=valid_ticket_123&redirect_url=https://evil.com/');
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(
          makeJsonResponse({ object: 'device_binding_discovery', action: 'return', redirect_url: redirectUrl }),
        ),
      ) as unknown as typeof fetch;
      const navigate = vi.fn();
      const controller = createBrowserDeviceEnrollmentController(fapiClient, signer, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        navigate,
        getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'enrolled', frontend_api_key: false } }),
      });
      await controller.start();
      expect(navigate).not.toHaveBeenCalled();
    }

    setWindowUrl('https://app.example.com/#__clerk_key_ticket=valid_ticket_123');
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(
        makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'link',
          redirect_url: 'https://admin.example.com/#__clerk_key_state=abc&__clerk_key_code=def',
        }),
      ),
    ) as unknown as typeof fetch;
    const navLegacyLink = vi.fn();
    const cLegacyLink = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navLegacyLink,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'enrolled', frontend_api_key: false } }),
    });
    await cLegacyLink.start();
    expect(navLegacyLink).not.toHaveBeenCalled();

    // Empty or cross-origin document.referrer does not block ticket exchange; FAPI validates the ticket.
    setDocumentReferrer('');
    setWindowUrl('https://app.example.com/#__clerk_key_ticket=valid_ticket_123');
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(
        makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'return',
          redirect_url: 'https://admin.example.com/#__clerk_key_state=abc&__clerk_key_code=def',
        }),
      ),
    ) as unknown as typeof fetch;
    const navNoRef = vi.fn();
    const cNoRef = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navNoRef,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'enrolled', frontend_api_key: false } }),
    });
    await cNoRef.start();
    expect(navNoRef).toHaveBeenCalledTimes(1);
    expect(signer.handoffNavigating).toBe(true);
    signer.handoffNavigating = false;
    expect((navNoRef.mock.calls[0][0] as URL).href).toBe(
      'https://admin.example.com/#__clerk_key_state=abc&__clerk_key_code=def',
    );

    // On-demand OAuth FAPI-key enrollment returns a hosted or proxied /v1/client/device_binding/complete URL
    // (including cross-surface when OAuth started on hosted FAPI and the app talks to a proxy FAPI).
    for (const fapiCompleteUrl of [
      `https://${FRONTEND_API}/v1/client/device_binding/complete?__clerk_key_state=st_fapi_123&__clerk_key_code=code_fapi_456`,
      'https://api.example.com/__clerk/v1/client/device_binding/complete?__clerk_key_state=st_proxy_123&__clerk_key_code=code_proxy_456',
      'https://app.example.com/__clerk/v1/client/device_binding/complete?__clerk_key_state=st_same_123&__clerk_key_code=code_same_456',
    ]) {
      setDocumentReferrer('');
      setWindowUrl('https://app.example.com/#__clerk_key_ticket=fapi_enroll_ticket_123');
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(
          makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'return',
            redirect_url: fapiCompleteUrl,
          }),
        ),
      ) as unknown as typeof fetch;
      const navFapiComplete = vi.fn();
      const cFapiComplete = createBrowserDeviceEnrollmentController(fapiClient, signer, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        navigate: navFapiComplete,
        getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'enrolled', frontend_api_key: false } }),
      });
      await cFapiComplete.start();
      expect(navFapiComplete).toHaveBeenCalledTimes(1);
      expect(signer.handoffNavigating).toBe(true);
      signer.handoffNavigating = false;
      expect((navFapiComplete.mock.calls[0][0] as URL).href).toBe(fapiCompleteUrl);
    }

    setDocumentReferrer('https://admin.example.com/settings');
    Object.defineProperty(window, 'top', { value: {}, configurable: true });
    setWindowUrl('https://app.example.com/#__clerk_key_ticket=valid_ticket_123');
    const fetchFramed = vi.fn();
    globalThis.fetch = fetchFramed as unknown as typeof fetch;
    const navFramed = vi.fn();
    const cFramed = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navFramed,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'enrolled', frontend_api_key: false } }),
    });
    await cFramed.start();
    expect(fetchFramed).not.toHaveBeenCalled();
    expect(navFramed).not.toHaveBeenCalled();
    if (originalTop) {
      Object.defineProperty(window, 'top', originalTop);
    }
  });

  it('stops cleanly on interrupted trips, expired deadlines, state mismatch, duplicate delivery, storage failure, missing key, and capacity limit', async () => {
    const nowMs = 1_797_292_800_000;
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signer = attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
    });
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    const navigate = vi.fn();
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const validStored = JSON.stringify({
      state: 'legit_state_token_123456',
      origin: 'https://admin.example.com',
      jkt,
      returnUrl: 'https://admin.example.com/home',
      clientId: 'client_1',
      phase: 'awaiting_approval',
      sponsorAttempted: false,
      approvalAttempted: true,
      createdAt: nowMs - 1_000,
      expiresAt: nowMs + 60_000,
    });
    fakeSessionStorage.setItem(storageKey, validStored);
    const mismatchLoc = setWindowUrl(
      'https://admin.example.com/home?keep=yes&__clerk_key_code=evil_code&__clerk_key_state=wrong_state#stay',
      { untampered: true },
    );
    const cMismatch = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    });
    await cMismatch.start();
    expect(mismatchLoc.locationObj.href).toBe('https://admin.example.com/home?keep=yes#stay');
    expect(mismatchLoc.getState()).toEqual({ untampered: true });
    expect(fakeSessionStorage.getItem(storageKey)).toBe(validStored);
    expect(fetchMock).not.toHaveBeenCalled();

    await cMismatch.onClientUpdate(
      makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    expect(fakeSessionStorage.getItem(storageKey)).toBe(validStored);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();

    setWindowUrl('https://admin.example.com/home');
    const cInterrupted = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
    });
    await cInterrupted.onClientUpdate(
      makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('failed');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'expired_state_token_12345',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/home',
        phase: 'awaiting_approval',
        sponsorAttempted: false,
        approvalAttempted: true,
        createdAt: nowMs - 200_000,
        expiresAt: nowMs - 1,
      }),
    );
    setWindowUrl('https://admin.example.com/home?__clerk_key_code=code_1&__clerk_key_state=expired_state_token_12345');
    const cExpired = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    });
    await cExpired.start();
    expect(fetchMock).not.toHaveBeenCalled();

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'dup_state_token_12345678',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/home',
        phase: 'completed',
        sponsorAttempted: false,
        approvalAttempted: true,
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    setWindowUrl('https://admin.example.com/home?__clerk_key_code=code_dup&__clerk_key_state=dup_state_token_12345678');
    const cDup = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    });
    await cDup.start();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('completed');

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'cap_state_token_12345678',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/home?ok=1',
        phase: 'awaiting_approval',
        sponsorAttempted: false,
        approvalAttempted: true,
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    const capLoc = setWindowUrl(
      'https://admin.example.com/home?__clerk_key_code=code_cap&__clerk_key_state=cap_state_token_12345678',
    );
    fetchMock.mockResolvedValueOnce(
      makeJsonResponse({ errors: [{ code: 'device_binding_key_limit', message: 'Key limit reached' }] }, 400),
    );
    const cCap = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    });
    await cCap.start();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('failed');
    expect(capLoc.locationObj.href).toBe('https://admin.example.com/home');
    expect(navigate).toHaveBeenCalledTimes(1);
    expect((navigate.mock.calls[0][0] as URL).href).toBe('https://admin.example.com/home?ok=1');
    expect(navigate.mock.calls[0][1]).toEqual({ replace: true });
    navigate.mockClear();

    Object.defineProperty(globalThis, 'sessionStorage', {
      value: createFakeStorage({ failSet: true }),
      configurable: true,
      writable: true,
    });
    setWindowUrl('https://admin.example.com/home');
    fetchMock.mockResolvedValueOnce(makeJsonResponse(APPROVE_ANSWER));
    const cStorageFail = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
    });
    await cStorageFail.onClientUpdate(
      makeClient({ id: 'client_storage_fail', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    );
    expect(navigate).not.toHaveBeenCalled();

    const emptyIdbA = createFakeIndexedDB();
    Object.defineProperty(globalThis, 'indexedDB', { value: emptyIdbA.factory, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: createFakeStorage(),
      configurable: true,
      writable: true,
    });
    setDocumentReferrer('https://admin.example.com/settings');
    const missingKeyLoc = setWindowUrl(
      'https://app.example.com/?stay=1#__clerk_key_ticket=ticket_missing_key&frag=keep',
    );
    const fetchMissing = vi.fn();
    globalThis.fetch = fetchMissing as unknown as typeof fetch;
    const fapiMissing = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const signerMissing = attachBrowserDeviceBinding(fapiMissing, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const cMissing = createBrowserDeviceEnrollmentController(fapiMissing, signerMissing, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'enrolled', frontend_api_key: false } }),
    });
    await cMissing.start();
    expect(missingKeyLoc.locationObj.href).toBe('https://app.example.com/?stay=1#frag=keep');
    expect(emptyIdbA.getRecord(DEVICE_BINDING_DB_NAME, DEVICE_BINDING_STORE_NAME, FRONTEND_API)).toBeUndefined();
    expect(fetchMissing).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('redacts ticket, state, code, error, and proof from fetch errors and logs', async () => {
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signer = attachBrowserDeviceBinding(fapiClient, { frontendApi: FRONTEND_API, isEnabled: () => true });
    await signer.ensureKey();

    const errorSpy = vi.spyOn(debugLogger, 'error').mockImplementation(() => {});
    const secretTicket = 'super_secret_ticket_987654321';
    const secretState = 'super_secret_state_123456789';
    let capturedProof = '';

    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      capturedProof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM) ?? '';
      return Promise.reject(
        new TypeError(
          `network down url=${url.href}&__clerk_key_state=${secretState}&__clerk_key_error=unproven ticket=${secretTicket}`,
        ),
      );
    }) as unknown as typeof fetch;

    const res = await discoverBrowserDeviceBinding(fapiClient, signer, {
      ticket: secretTicket,
      requestingOrigin: 'https://admin.example.com',
      requireExistingKey: true,
    });
    expect(res).toEqual({ ok: false, result: { action: 'unavailable' } });
    expect(capturedProof.length).toBeGreaterThan(20);

    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(logged).not.toContain(capturedProof);
    expect(logged).not.toContain(secretTicket);
    expect(logged).not.toContain(secretState);
    expect(logged).not.toContain('unproven');

    errorSpy.mockClear();
    const secretCode = 'super_secret_approval_code_456789';
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    fakeSessionStorage.setItem(
      `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`,
      JSON.stringify({
        state: secretState,
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/page',
        phase: 'awaiting_approval',
        sponsorAttempted: false,
        approvalAttempted: true,
        createdAt: Date.now() - 1_000,
        expiresAt: Date.now() + 60_000,
      }),
    );
    setWindowUrl(`https://admin.example.com/page?__clerk_key_code=${secretCode}&__clerk_key_state=${secretState}`);
    let keysProof = '';
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      keysProof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM) ?? '';
      return Promise.reject(new TypeError(`keys fetch failed url=${url.href} code=${secretCode}`));
    }) as unknown as typeof fetch;

    const controller = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: vi.fn(),
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    });
    await controller.start();
    const keysLogged = JSON.stringify(errorSpy.mock.calls);
    expect(keysProof.length).toBeGreaterThan(20);
    expect(keysLogged).not.toContain(keysProof);
    expect(keysLogged).not.toContain(secretCode);
    expect(keysLogged).not.toContain(secretState);
  });

  it('rejects replaced key mid-trip and cross-origin tampered returnUrl in sessionStorage', async () => {
    const nowMs = 1_797_292_800_000;
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signer = attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
    });
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    const navigate = vi.fn();
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'replaced_key_state_123456',
        origin: 'https://admin.example.com',
        jkt: 'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz',
        returnUrl: 'https://admin.example.com/app',
        phase: 'awaiting_sponsor',
        sponsorAttempted: true,
        approvalAttempted: false,
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    setWindowUrl('https://admin.example.com/#__clerk_key_state=replaced_key_state_123456&__clerk_key_code=code_123');
    const c1 = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    });
    await c1.start();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect((navigate.mock.calls[0][0] as URL).href).toBe('https://admin.example.com/app');
    expect(navigate.mock.calls[0][1]).toEqual({ replace: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('failed');
    navigate.mockClear();

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'tampered_return_state_1234',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://evil.com/steal',
        phase: 'awaiting_sponsor',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    const tamperedLoc = setWindowUrl(
      'https://admin.example.com/#__clerk_key_state=tampered_return_state_1234&__clerk_key_error=unproven',
    );
    const c2 = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    });
    await c2.start();
    expect(navigate).not.toHaveBeenCalled();
    expect(tamperedLoc.locationObj.origin).toBe('https://admin.example.com');
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('failed');

    signer.handoffNavigating = false;
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'double_slash_return_state_1',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com//evil.com/steal',
        phase: 'awaiting_sponsor',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    const doubleSlashLoc = setWindowUrl(
      'https://admin.example.com/#__clerk_key_state=double_slash_return_state_1&__clerk_key_error=unproven',
    );
    const c3 = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    });
    await c3.start();
    expect(navigate).not.toHaveBeenCalled();
    expect(signer.handoffNavigating).toBe(false);
    expect(doubleSlashLoc.locationObj.href).toBe('https://admin.example.com/');
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('failed');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('preserves disabled, standardBrowser=false, and native paths with zero URL mutation, storage touch, or enrollment calls', async () => {
    const disabledLoc = setWindowUrl(
      'https://admin.example.com/?__clerk_key_state=abc&__clerk_key_code=def#__clerk_key_ticket=ghi',
    );
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const clerkOff = new Clerk(PUBLISHABLE_KEY);
    await clerkOff.__internal_setEnvironment({ web_device_binding: 'off' } as unknown as EnvironmentJSON);
    clerkOff.updateClient(
      Client.getOrCreateInstance({
        object: 'client',
        id: 'client_off',
        sessions: [{ object: 'session', id: 'sess_1', status: 'active' }],
        sign_in: null,
        sign_up: null,
        last_active_session_id: 'sess_1',
        last_authentication_strategy: null,
        cookie_expires_at: null,
        device_binding: { key: 'unknown', frontend_api_key: false },
        created_at: Date.now(),
        updated_at: Date.now(),
      } as unknown as ClientJSON),
    );
    await flushMicrotasks();
    expect(disabledLoc.replaceState).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fakeSessionStorage.length).toBe(0);

    const nonStdFetch = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse({ object: 'environment', web_device_binding: 'enforce' }));
      }
      return Promise.resolve(
        makeJsonResponse({
          response: {
            object: 'client',
            id: 'client_nonstd',
            sessions: [{ object: 'session', id: 'sess_1', status: 'active' }],
            sign_in: null,
            sign_up: null,
            last_active_session_id: 'sess_1',
            last_authentication_strategy: null,
            cookie_expires_at: null,
            device_binding: { key: 'unknown', frontend_api_key: false },
            created_at: Date.now(),
            updated_at: Date.now(),
          },
        }),
      );
    });
    globalThis.fetch = nonStdFetch as unknown as typeof fetch;
    const clerkNonStd = new Clerk(PUBLISHABLE_KEY);
    await clerkNonStd.load({ standardBrowser: false });
    await flushMicrotasks();
    expect(disabledLoc.replaceState).not.toHaveBeenCalled();
    expect(nonStdFetch.mock.calls.some(([u]) => String(u).includes('/device_binding/'))).toBe(false);
    expect(fakeSessionStorage.length).toBe(0);
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    setWindowUrl('https://admin.example.com/');
    const fapiNative = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    fapiNative.onBeforeFetch(attempt => {
      attempt.headers.set('DPoP', 'native-es256-proof');
    });
    const navigate = vi.fn();
    const nativeSigner = attachBrowserDeviceBinding(fapiNative, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate,
    });
    fetchMock.mockResolvedValueOnce(makeJsonResponse({ response: {} }));
    await fapiNative.request({ method: 'GET', path: '/client' });
    expect(nativeSigner.nativeObserved).toBe(true);

    const nativeController = createBrowserDeviceEnrollmentController(fapiNative, nativeSigner, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate,
    });
    await nativeController.onClientUpdate(
      makeClient({ id: 'client_native', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    const nativeDiscover = await discoverBrowserDeviceBinding(fapiNative, nativeSigner, { isEnabled: () => true });
    expect(nativeDiscover).toEqual({ ok: false, result: { action: 'unavailable' } });
    expect(navigate).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('classifies cold bound client during real Clerk.load and enters discovery on unknown origin while preserving enrolled fast path', async () => {
    const makeEnvJson = (mode: 'enforce' | 'observe' | 'off') => ({
      object: 'environment',
      id: 'env_1',
      auth_config: { object: 'auth_config', single_session_mode: true },
      display_config: {
        object: 'display_config',
        id: 'disp_1',
        instance_environment_type: 'production',
        application_name: 'Test',
        home_url: 'https://admin.example.com',
        sign_in_url: 'https://admin.example.com/sign-in',
        sign_up_url: 'https://admin.example.com/sign-up',
      },
      user_settings: { object: 'user_settings', attributes: {}, social: {}, actions: {}, sign_in: {}, sign_up: {} },
      organization_settings: { object: 'organization_settings', enabled: false },
      web_device_binding: mode,
    });
    const makeClientJson = (id: string, key: 'none' | 'unknown' | 'enrolled', frontendApiKey = false) => ({
      object: 'client',
      id,
      sessions: [
        {
          object: 'session',
          id: 'sess_cold_1',
          status: 'active',
          expire_at: Date.now() + 60_000,
          abandon_at: Date.now() + 60_000,
          created_at: Date.now(),
          updated_at: Date.now(),
          last_active_at: Date.now(),
        },
      ],
      sign_in: null,
      sign_up: null,
      last_active_session_id: 'sess_cold_1',
      last_authentication_strategy: 'password',
      cookie_expires_at: Date.now() + 86_400_000,
      device_binding: { key, frontend_api_key: frontendApiKey },
      created_at: Date.now(),
      updated_at: Date.now(),
    });

    const locB = setWindowUrl('https://admin.example.com/dashboard?x=a%20b#sec', { tab: 'main' });
    const seenUrls: URL[] = [];
    const fetchB = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      seenUrls.push(url);
      if (url.pathname.endsWith('/environment')) {
        return makeJsonResponse(makeEnvJson('enforce'));
      }
      if (url.pathname.endsWith('/client')) {
        const proof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM);
        if (proof) {
          await verifyEs384Proof(proof, 'GET', `https://${FRONTEND_API}/v1/client`);
          return makeJsonResponse({ response: makeClientJson('client_cold_b', 'unknown', true) });
        }
        return makeJsonResponse({ response: makeClientJson('client_cold_b', 'none', true) });
      }
      if (url.pathname.endsWith(DEVICE_BINDING_DISCOVER_PATH)) {
        const proof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!;
        await verifyEs384Proof(proof, 'POST', `https://${FRONTEND_API}/v1${DEVICE_BINDING_DISCOVER_PATH}`);
        return makeJsonResponse({ object: 'device_binding_discovery', action: 'unavailable' });
      }
      return makeJsonResponse({ response: {} });
    });
    globalThis.fetch = fetchB as unknown as typeof fetch;

    const clerkB = new Clerk(PUBLISHABLE_KEY);
    await clerkB.load({ ui: {} });
    await vi.waitFor(() => {
      expect(seenUrls.some(u => u.pathname.endsWith(DEVICE_BINDING_DISCOVER_PATH))).toBe(true);
    });
    expect(clerkB.client?.deviceBinding?.key).toBe('unknown');
    expect(seenUrls.filter(u => u.pathname.endsWith('/client'))).toHaveLength(2);
    expect(locB.replaceState).not.toHaveBeenCalled();

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    fakeSessionStorage.clear();
    const locA = setWindowUrl('https://app.example.com/home?x=a%20b&__clerk_key_relink=1#frag', { page: 1 });
    const seenA: URL[] = [];
    const fetchA = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      seenA.push(url);
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnvJson('enforce')));
      }
      if (url.pathname.endsWith('/client')) {
        const hasProof = url.searchParams.has(DEVICE_BINDING_QUERY_PARAM);
        return Promise.resolve(
          makeJsonResponse({ response: makeClientJson('client_cold_a', hasProof ? 'enrolled' : 'none', false) }),
        );
      }
      return Promise.resolve(makeJsonResponse({ response: {} }));
    });
    globalThis.fetch = fetchA as unknown as typeof fetch;

    const clerkA = new Clerk(PUBLISHABLE_KEY);
    await clerkA.load({ ui: {} });
    await flushMicrotasks();
    expect(clerkA.client?.deviceBinding?.key).toBe('enrolled');
    expect(seenA.some(u => u.pathname.includes('/device_binding/'))).toBe(false);
    expect(locA.replaceState).not.toHaveBeenCalled();
    expect(locA.locationObj.href).toBe('https://app.example.com/home?x=a%20b&__clerk_key_relink=1#frag');

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    Object.defineProperty(globalThis, 'indexedDB', { value: undefined, configurable: true, writable: true });
    setWindowUrl('https://admin.example.com/dashboard');
    const seenBroken: URL[] = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      seenBroken.push(url);
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnvJson('enforce')));
      }
      return Promise.resolve(makeJsonResponse({ response: makeClientJson('client_broken_idb', 'none', false) }));
    }) as unknown as typeof fetch;
    const clerkBroken = new Clerk(PUBLISHABLE_KEY);
    await clerkBroken.load({ ui: {} });
    await flushMicrotasks();
    expect(seenBroken.filter(u => u.pathname.endsWith('/client'))).toHaveLength(1);
    expect(seenBroken.some(u => u.pathname.includes('/device_binding/'))).toBe(false);
  });

  it('separates cold capture, diagnostic redaction, and referrer protection from history mutation, strips immediately on enable, and preserves cold disabled URL/history', async () => {
    const secretCode = 'cb_code_secret_987654321';
    const secretState = 'cb_state_secret_123456789';
    const loc = setWindowUrl(
      `https://admin.example.com/settings?x=a%20b&flag&__clerk_key_code=${secretCode}&y=1%2B2&__clerk_key_state=${secretState}#sec%201`,
      { init: true },
    );

    const originalDigest = globalThis.crypto.subtle.digest.bind(globalThis.crypto.subtle);
    let digestCalls = 0;
    vi.spyOn(globalThis.crypto.subtle, 'digest').mockImplementation((...args) => {
      digestCalls++;
      if (digestCalls === 1 || digestCalls === 2) {
        return Promise.reject(new Error('insecure context digest failure'));
      }
      return originalDigest(...args);
    });
    const logOnceSpy = vi.spyOn(logger, 'logOnce').mockImplementation(() => {});

    const makeEnvPayload = (mode: 'enforce' | 'off') => ({
      object: 'environment',
      id: `env_${mode}`,
      auth_config: { object: 'auth_config', single_session_mode: true },
      display_config: {
        object: 'display_config',
        id: `disp_${mode}`,
        instance_environment_type: 'production',
        application_name: 'Test',
        home_url: 'https://admin.example.com',
        sign_in_url: 'https://admin.example.com/sign-in',
        sign_up_url: 'https://admin.example.com/sign-up',
      },
      user_settings: {
        object: 'user_settings',
        attributes: {},
        social: {},
        actions: {},
        sign_in: {},
        sign_up: {},
      },
      organization_settings: { object: 'organization_settings', enabled: false },
      web_device_binding: mode,
    });
    const makeEmptyClientPayload = (id: string) => ({
      response: {
        object: 'client',
        id,
        sessions: [],
        sign_in: null,
        sign_up: null,
        last_active_session_id: null,
        last_authentication_strategy: null,
        cookie_expires_at: null,
        created_at: Date.now(),
        updated_at: Date.now(),
      },
    });

    const bootstrapFetches: Array<{ path: string; url: string; init?: RequestInit; replaceCount: number }> = [];
    let resolveEnv!: (resp: Response) => void;
    const delayedEnv = new Promise<Response>(resolve => {
      resolveEnv = resolve;
    });
    let resolveClient!: (resp: Response) => void;
    const delayedClient = new Promise<Response>(resolve => {
      resolveClient = resolve;
    });
    globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      bootstrapFetches.push({
        path: url.pathname,
        url: url.href,
        init,
        replaceCount: loc.replaceState.mock.calls.length,
      });
      if (url.pathname.endsWith('/environment')) {
        return delayedEnv;
      }
      return delayedClient;
    }) as unknown as typeof fetch;

    const clerk = new Clerk(PUBLISHABLE_KEY);
    const loadPromise = clerk.load({ ui: {} });
    await vi.waitFor(() => {
      expect(bootstrapFetches.length).toBe(2);
    });
    const preEnableFetches = bootstrapFetches.slice();
    expect(loc.replaceState).not.toHaveBeenCalled();

    resolveEnv(makeJsonResponse(makeEnvPayload('enforce')));
    await vi.waitFor(() => {
      expect(loc.replaceState).toHaveBeenCalledTimes(1);
    });

    expect(loc.locationObj.href).toBe('https://admin.example.com/settings?x=a%20b&flag&y=1%2B2#sec%201');
    expect(loc.getState()).toEqual({ init: true });

    resolveClient(makeJsonResponse(makeEmptyClientPayload('client_cb_1')));
    await loadPromise;
    await flushMicrotasks();

    expect(logOnceSpy).toHaveBeenCalled();
    const logged = JSON.stringify(logOnceSpy.mock.calls);
    expect(logged).not.toContain(secretCode);
    expect(logged).not.toContain(secretState);
    expect(logged).not.toContain('__clerk_key_code');
    expect(logged).not.toContain('__clerk_key_state');
    expect(preEnableFetches).toHaveLength(2);
    for (const entry of preEnableFetches) {
      expect(entry.replaceCount).toBe(0);
      expect(entry.init?.referrerPolicy).toBe('origin');
      expect(entry.url).not.toContain(secretCode);
      expect(entry.url).not.toContain(secretState);
      const bodyStr = typeof entry.init?.body === 'string' ? entry.init.body : '';
      expect(bodyStr).not.toContain(secretCode);
      expect(bodyStr).not.toContain(secretState);
    }

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    logOnceSpy.mockClear();
    const coldOffUrl = `https://admin.example.com/settings?x=a%20b&__clerk_key_code=${secretCode}&__clerk_key_state=${secretState}#__clerk_key_ticket=off_ticket_123`;
    const offLoc = setWindowUrl(coldOffUrl, { stay: 1 });
    let resolveOffEnv!: (resp: Response) => void;
    const delayedOffEnv = new Promise<Response>(resolve => {
      resolveOffEnv = resolve;
    });
    const offFetches: Array<{ path: string; init?: RequestInit }> = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      offFetches.push({ path: url.pathname, init });
      if (url.pathname.endsWith('/environment')) {
        return delayedOffEnv;
      }
      return Promise.resolve(makeJsonResponse(makeEmptyClientPayload('client_off_load')));
    }) as unknown as typeof fetch;

    const clerkOff = new Clerk(PUBLISHABLE_KEY);
    const offLoad = clerkOff.load({ ui: {} });
    await vi.waitFor(() => {
      expect(offFetches.length).toBe(2);
    });
    const preOffFetches = offFetches.slice();
    resolveOffEnv(makeJsonResponse(makeEnvPayload('off')));
    await offLoad;
    await flushMicrotasks();
    expect(offLoc.replaceState).not.toHaveBeenCalled();
    expect(offLoc.locationObj.href).toBe(coldOffUrl);
    expect(offLoc.getState()).toEqual({ stay: 1 });
    expect(fakeSessionStorage.length).toBe(0);
    expect(preOffFetches).toHaveLength(2);
    for (const entry of preOffFetches) {
      expect(entry.init?.referrerPolicy).toBe('origin');
    }
    const offLogged = JSON.stringify(logOnceSpy.mock.calls);
    expect(offLogged).not.toContain(secretCode);
    expect(offLogged).not.toContain(secretState);
    expect(offLogged).not.toContain('off_ticket_123');

    await clerkOff.getFapiClient().request({ method: 'GET', path: '/client' });
    expect(offFetches[offFetches.length - 1]?.init?.referrerPolicy).toBeUndefined();

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    const preEnabledLoc = setWindowUrl(
      `https://admin.example.com/settings?x=a%20b&__clerk_key_code=${secretCode}&__clerk_key_state=${secretState}#sec%201`,
      { pre: true },
    );
    const clerkPre = new Clerk(PUBLISHABLE_KEY);
    await clerkPre.__internal_setEnvironment(makeEnvPayload('enforce') as unknown as EnvironmentJSON);
    expect(preEnabledLoc.replaceState).toHaveBeenCalledTimes(1);
    expect(preEnabledLoc.locationObj.href).toBe('https://admin.example.com/settings?x=a%20b#sec%201');
    expect(preEnabledLoc.getState()).toEqual({ pre: true });
  });

  it('suppresses fresh automatic enrollment on callback documents even when tab state is lost or key is absent', async () => {
    const callbackUrls = [
      'https://admin.example.com/?__clerk_key_state=lost&__clerk_key_error=unproven',
      'https://admin.example.com/?__clerk_key_state=lost&__clerk_key_code=orphan_code',
      'https://admin.example.com/#__clerk_key_state=lost&__clerk_key_code=orphan_fragment_code',
      'https://app.example.com/#__clerk_key_ticket=orphan_ticket',
    ];

    for (const callbackUrl of callbackUrls) {
      fakeIdb = createFakeIndexedDB();
      fakeSessionStorage = createFakeStorage();
      Object.defineProperty(globalThis, 'indexedDB', { value: fakeIdb.factory, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'sessionStorage', {
        value: fakeSessionStorage,
        configurable: true,
        writable: true,
      });

      const loc = setWindowUrl(callbackUrl);
      const navigate = vi.fn();
      const fetchMock = vi.fn(() => Promise.resolve(makeJsonResponse(APPROVE_ANSWER)));
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const fapiClient = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      const signer = attachBrowserDeviceBinding(fapiClient, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        navigate,
      });
      if (!callbackUrl.includes('__clerk_key_ticket')) {
        await signer.ensureKey();
      }
      await flushMicrotasks();

      signer.onClientUpdate(makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: true } }));
      await flushMicrotasks();
      await flushMicrotasks();

      expect(loc.locationObj.search).toBe('');
      expect(loc.locationObj.hash).toBe('');
      expect(navigate).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
      if (callbackUrl.includes('__clerk_key_ticket')) {
        expect(await signer.loadExistingKey()).toBeNull();
      }
    }
  });

  it('stops before navigating when history.state cannot be faithfully restored or exceeds storage quota', async () => {
    const circular: Record<string, unknown> = { ok: true };
    circular.self = circular;
    const unfaithfulStates: unknown[] = [
      new Date('2026-12-15T00:00:00Z'),
      new Map([['a', 1]]),
      { nested: undefined },
      { badNum: Number.NaN },
      { negZero: -0 },
      circular,
      Object.assign(Object.create(null), { nullProto: true }),
    ];

    for (let i = 0; i < unfaithfulStates.length; i++) {
      fakeSessionStorage = createFakeStorage();
      Object.defineProperty(globalThis, 'sessionStorage', {
        value: fakeSessionStorage,
        configurable: true,
        writable: true,
      });
      setWindowUrl('https://admin.example.com/settings?x=a%20b', unfaithfulStates[i]);
      const navigate = vi.fn();
      const fetchMock = vi.fn(() => Promise.resolve(makeJsonResponse(APPROVE_ANSWER)));
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const fapiClient = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_1',
      });
      const signer = attachBrowserDeviceBinding(fapiClient, { frontendApi: FRONTEND_API, isEnabled: () => true });
      await signer.ensureKey();

      const controller = createBrowserDeviceEnrollmentController(fapiClient, signer, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        navigate,
      });
      await controller.onClientUpdate(
        makeClient({ id: `client_unfaithful_${i}`, deviceBinding: { key: 'unknown', frontend_api_key: true } }),
      );
      expect(navigate).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    }

    setWindowUrl('https://admin.example.com/settings', { big: 'x'.repeat(256) });
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: {
        get length() {
          return 0;
        },
        key: () => null,
        getItem: () => null,
        setItem: () => {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        },
        removeItem: () => {},
        clear: () => {},
      },
      configurable: true,
      writable: true,
    });
    const navigateQuota = vi.fn();
    globalThis.fetch = vi.fn(() => Promise.resolve(makeJsonResponse(APPROVE_ANSWER))) as unknown as typeof fetch;
    const fapiQuota = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signerQuota = attachBrowserDeviceBinding(fapiQuota, { frontendApi: FRONTEND_API, isEnabled: () => true });
    await signerQuota.ensureKey();
    const cQuota = createBrowserDeviceEnrollmentController(fapiQuota, signerQuota, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navigateQuota,
    });
    await cQuota.onClientUpdate(
      makeClient({ id: 'client_quota', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    );
    expect(navigateQuota).not.toHaveBeenCalled();

    setWindowUrl('https://admin.example.com/settings', { ok: true });
    Object.defineProperty(window, 'history', {
      value: {
        get state() {
          throw new Error('blocked history state');
        },
        replaceState: vi.fn(),
        pushState: vi.fn(),
      },
      configurable: true,
      writable: true,
    });
    const navigateThrow = vi.fn();
    const cThrow = createBrowserDeviceEnrollmentController(fapiQuota, signerQuota, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navigateThrow,
    });
    await cThrow.onClientUpdate(
      makeClient({ id: 'client_throw_history', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    );
    expect(navigateThrow).not.toHaveBeenCalled();
  });

  it('cancels in-flight discovery and callback flows when disabled or when client switches', async () => {
    const nowMs = 1_797_292_800_000;
    setWindowUrl('https://admin.example.com/settings?x=a%20b', { page: 'settings' });
    let enabled = true;
    let resolveDiscover!: (resp: Response) => void;
    const discoverPromise = new Promise<Response>(resolve => {
      resolveDiscover = resolve;
    });
    globalThis.fetch = vi.fn(() => discoverPromise) as unknown as typeof fetch;
    const navigate = vi.fn();

    const fapi1 = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signer1 = attachBrowserDeviceBinding(fapi1, {
      frontendApi: FRONTEND_API,
      isEnabled: () => enabled,
      now: () => nowMs,
    });
    await signer1.ensureKey();
    const c1 = createBrowserDeviceEnrollmentController(fapi1, signer1, {
      frontendApi: FRONTEND_API,
      isEnabled: () => enabled,
      now: () => nowMs,
      navigate,
    });

    const pendingUpdate = c1.onClientUpdate(
      makeClient({ id: 'client_1', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    );
    await flushMicrotasks();
    enabled = false;
    resolveDiscover(makeJsonResponse(APPROVE_ANSWER));
    await pendingUpdate;
    expect(navigate).not.toHaveBeenCalled();
    expect(fakeSessionStorage.length).toBe(0);

    const settled = await signer1.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'sponsor_switch_state_1234',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/old-client',
        clientId: 'client_old',
        hasHistoryState: true,
        historyState: { old: true },
        phase: 'awaiting_sponsor',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    const locSponsorSwitch = setWindowUrl(
      'https://admin.example.com/#__clerk_key_state=sponsor_switch_state_1234&__clerk_key_code=stale_sponsor_code',
      {
        newClient: true,
      },
    );
    const navSponsorSwitch = vi.fn();
    const fetchSponsorSwitch = vi.fn();
    globalThis.fetch = fetchSponsorSwitch as unknown as typeof fetch;
    let currentClient: ClientResource | null = makeClient({
      id: 'client_new',
      deviceBinding: { key: 'unknown', frontend_api_key: true },
    });
    const cSponsorSwitch = createBrowserDeviceEnrollmentController(fapi1, signer1, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: navSponsorSwitch,
      getClient: () => currentClient,
    });
    await cSponsorSwitch.start();
    expect(navSponsorSwitch).not.toHaveBeenCalled();
    expect(fetchSponsorSwitch).not.toHaveBeenCalled();
    expect(fakeSessionStorage.getItem(storageKey)).toBeNull();
    expect(locSponsorSwitch.locationObj.href).toBe('https://admin.example.com/');
    expect(locSponsorSwitch.getState()).toEqual({ newClient: true });

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'approve_switch_state_1234',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/old-client',
        clientId: 'client_old',
        hasHistoryState: true,
        historyState: { old: true },
        phase: 'awaiting_approval',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    const locApproveSwitch = setWindowUrl(
      'https://admin.example.com/?__clerk_key_code=stale_code_123&__clerk_key_state=approve_switch_state_1234',
      { newClient: 2 },
    );
    const fetchApproveSwitch = vi.fn();
    globalThis.fetch = fetchApproveSwitch as unknown as typeof fetch;
    const onEnrolledSwitch = vi.fn();
    const cApproveSwitch = createBrowserDeviceEnrollmentController(fapi1, signer1, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: vi.fn(),
      onEnrolled: onEnrolledSwitch,
      getClient: () => currentClient,
    });
    await cApproveSwitch.start();
    expect(fetchApproveSwitch).not.toHaveBeenCalled();
    expect(onEnrolledSwitch).not.toHaveBeenCalled();
    expect(fakeSessionStorage.getItem(storageKey)).toBeNull();
    expect(locApproveSwitch.locationObj.href).toBe('https://admin.example.com/');
    expect(locApproveSwitch.getState()).toEqual({ newClient: 2 });

    let ticketEnabled = true;
    let resolveTicketDiscover!: (resp: Response) => void;
    const ticketDiscoverPromise = new Promise<Response>(resolve => {
      resolveTicketDiscover = resolve;
    });
    globalThis.fetch = vi.fn(() => ticketDiscoverPromise) as unknown as typeof fetch;
    setDocumentReferrer('https://admin.example.com/settings');
    setWindowUrl('https://app.example.com/#__clerk_key_ticket=ticket_cancel_123');
    const navTicketCancel = vi.fn();
    const cTicketCancel = createBrowserDeviceEnrollmentController(fapi1, signer1, {
      frontendApi: FRONTEND_API,
      isEnabled: () => ticketEnabled,
      now: () => nowMs,
      navigate: navTicketCancel,
      getClient: () => makeClient({ id: 'client_ticket', deviceBinding: { key: 'enrolled', frontend_api_key: false } }),
    });
    const pendingTicket = cTicketCancel.start();
    await flushMicrotasks();
    ticketEnabled = false;
    resolveTicketDiscover(
      makeJsonResponse({
        object: 'device_binding_discovery',
        action: 'return',
        redirect_url: 'https://admin.example.com/#__clerk_key_state=state_cancel_123&__clerk_key_code=code_cancel_123',
      }),
    );
    await pendingTicket;
    expect(navTicketCancel).not.toHaveBeenCalled();

    let keysEnabled = true;
    let resolveKeys!: (resp: Response) => void;
    const keysPromise = new Promise<Response>(resolve => {
      resolveKeys = resolve;
    });
    globalThis.fetch = vi.fn(() => keysPromise) as unknown as typeof fetch;
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'keys_cancel_state_1234',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/settings?x=a%20b',
        clientId: 'client_same',
        hasHistoryState: true,
        historyState: { restored: true },
        phase: 'awaiting_approval',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    currentClient = makeClient({ id: 'client_same', deviceBinding: { key: 'unknown', frontend_api_key: true } });
    const locKeysCancel = setWindowUrl(
      'https://admin.example.com/?__clerk_key_code=valid_code_123&__clerk_key_state=keys_cancel_state_1234',
      null,
    );
    const onEnrolledCancel = vi.fn();
    const cKeysCancel = createBrowserDeviceEnrollmentController(fapi1, signer1, {
      frontendApi: FRONTEND_API,
      isEnabled: () => keysEnabled,
      now: () => nowMs,
      navigate: vi.fn(),
      onEnrolled: onEnrolledCancel,
      getClient: () => currentClient,
    });
    const pendingKeys = cKeysCancel.start();
    await flushMicrotasks();
    keysEnabled = false;
    resolveKeys(
      makeJsonResponse({
        object: 'device_binding_key',
        jkt,
        origin: 'https://admin.example.com',
        enrolled: true,
      }),
    );
    await pendingKeys;
    expect(onEnrolledCancel).not.toHaveBeenCalled();
    expect(locKeysCancel.locationObj.href).toBe('https://admin.example.com/');
  });

  it('defers B and A callback effects in real Clerk.load until bound client identity is established and stops on stale, unbound, signed-out, or missing clients', async () => {
    const makeEnv = (mode: 'enforce' | 'observe' | 'off') => ({
      object: 'environment',
      id: `env_${mode}`,
      auth_config: { object: 'auth_config', single_session_mode: true },
      display_config: {
        object: 'display_config',
        id: `disp_${mode}`,
        instance_environment_type: 'production',
        application_name: 'Test',
        home_url: 'https://admin.example.com',
        sign_in_url: 'https://admin.example.com/sign-in',
        sign_up_url: 'https://admin.example.com/sign-up',
      },
      user_settings: { object: 'user_settings', attributes: {}, social: {}, actions: {}, sign_in: {}, sign_up: {} },
      organization_settings: { object: 'organization_settings', enabled: false },
      web_device_binding: mode,
    });
    const makeBoundClientJson = (
      id: string,
      key: 'none' | 'unknown' | 'enrolled' | null,
      signedIn = true,
      frontendApiKey = false,
    ) => ({
      object: 'client',
      id,
      sessions: signedIn
        ? [
            {
              object: 'session',
              id: `sess_${id}`,
              status: 'active',
              expire_at: Date.now() + 60_000,
              abandon_at: Date.now() + 60_000,
              created_at: Date.now(),
              updated_at: Date.now(),
              last_active_at: Date.now(),
            },
          ]
        : [],
      sign_in: null,
      sign_up: null,
      last_active_session_id: signedIn ? `sess_${id}` : null,
      last_authentication_strategy: signedIn ? 'password' : null,
      cookie_expires_at: Date.now() + 86_400_000,
      ...(key ? { device_binding: { key, frontend_api_key: frontendApiKey } } : {}),
      created_at: Date.now(),
      updated_at: Date.now(),
    });

    const seedB = new BrowserDeviceBindingSigner(FRONTEND_API);
    const settledB = await seedB.ensureKey();
    if (settledB.status !== 'ready') {
      throw new Error('expected key');
    }
    const jktB = await computeBrowserDeviceKeyJkt(settledB.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'delayed_stale_state_123456',
        origin: 'https://admin.example.com',
        jkt: jktB,
        returnUrl: 'https://admin.example.com/old',
        clientId: 'client_old',
        hasHistoryState: true,
        historyState: { old: true },
        phase: 'awaiting_sponsor',
        createdAt: Date.now() - 1_000,
        expiresAt: Date.now() + 60_000,
      }),
    );
    const locStale = setWindowUrl(
      'https://admin.example.com/#__clerk_key_state=delayed_stale_state_123456&__clerk_key_code=stale_code_123',
      { fresh: true },
    );
    let resolveStaleClient!: (resp: Response) => void;
    const staleClientPromise = new Promise<Response>(resolve => {
      resolveStaleClient = resolve;
    });
    const stalePaths: string[] = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      stalePaths.push(url.pathname);
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnv('enforce')));
      }
      if (url.pathname.endsWith('/client')) {
        return staleClientPromise;
      }
      return Promise.resolve(makeJsonResponse({ errors: [{ code: 'unexpected' }] }, 403));
    }) as unknown as typeof fetch;

    const clerkStale = new Clerk(PUBLISHABLE_KEY);
    const staleLoad = clerkStale.load({ ui: {} });
    await vi.waitFor(() => {
      expect(locStale.locationObj.href).toBe('https://admin.example.com/');
    });
    await flushMicrotasks();
    expect(stalePaths.some(p => p.includes('/device_binding/'))).toBe(false);
    expect(locStale.locationObj.href).toBe('https://admin.example.com/');
    expect(locStale.getState()).toEqual({ fresh: true });

    resolveStaleClient(makeJsonResponse({ response: makeBoundClientJson('client_new', 'unknown', true, false) }));
    await staleLoad;
    await flushMicrotasks();
    expect(stalePaths.some(p => p.includes('/device_binding/'))).toBe(false);
    expect(locStale.locationObj.href).toBe('https://admin.example.com/');
    expect(locStale.getState()).toEqual({ fresh: true });
    expect(fakeSessionStorage.getItem(storageKey)).toBeNull();

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'delayed_match_state_123456',
        origin: 'https://admin.example.com',
        jkt: jktB,
        returnUrl: 'https://admin.example.com/old?k=1',
        clientId: 'client_old',
        hasHistoryState: true,
        historyState: { restored: 42 },
        phase: 'awaiting_sponsor',
        createdAt: Date.now() - 1_000,
        expiresAt: Date.now() + 60_000,
      }),
    );
    const locMatch = setWindowUrl(
      'https://admin.example.com/#__clerk_key_state=delayed_match_state_123456&__clerk_key_code=good_code_123',
      null,
    );
    const replaceMatch = vi.fn();
    Object.assign(locMatch.locationObj, { replace: replaceMatch });
    let resolveMatchClient!: (resp: Response) => void;
    const matchClientPromise = new Promise<Response>(resolve => {
      resolveMatchClient = resolve;
    });
    const matchPaths: string[] = [];
    let matchClientCalls = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      matchPaths.push(url.pathname);
      if (url.pathname.endsWith('/environment')) {
        return makeJsonResponse(makeEnv('enforce'));
      }
      if (url.pathname.endsWith('/client')) {
        matchClientCalls++;
        if (matchClientCalls === 1) {
          return matchClientPromise;
        }
        return makeJsonResponse({ response: makeBoundClientJson('client_old', 'enrolled', true, false) });
      }
      if (url.pathname.endsWith(DEVICE_BINDING_KEYS_PATH)) {
        const proof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!;
        const verified = await verifyEs384Proof(proof, 'POST', `https://${FRONTEND_API}/v1${DEVICE_BINDING_KEYS_PATH}`);
        expect(verified.jkt).toBe(jktB);
        return makeJsonResponse({
          object: 'device_binding_key',
          jkt: jktB,
          origin: 'https://admin.example.com',
          enrolled: true,
        });
      }
      return makeJsonResponse({ response: {} });
    }) as unknown as typeof fetch;

    const clerkMatch = new Clerk(PUBLISHABLE_KEY);
    const matchLoad = clerkMatch.load({ ui: {} });
    await vi.waitFor(() => {
      expect(locMatch.locationObj.href).toBe('https://admin.example.com/');
    });
    await flushMicrotasks();
    expect(matchPaths.some(p => p.includes('/device_binding/'))).toBe(false);

    resolveMatchClient(makeJsonResponse({ response: makeBoundClientJson('client_old', 'none', true, false) }));
    await matchLoad;
    await vi.waitFor(() => {
      expect(replaceMatch).toHaveBeenCalledWith('https://admin.example.com/old?k=1');
    });
    expect(matchPaths.filter(p => p.endsWith(DEVICE_BINDING_KEYS_PATH))).toHaveLength(1);
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('completed');

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    fakeSessionStorage.clear();
    const idbA = createFakeIndexedDB();
    Object.defineProperty(globalThis, 'indexedDB', { value: idbA.factory, configurable: true, writable: true });
    const seedA = new BrowserDeviceBindingSigner(FRONTEND_API);
    const settledA = await seedA.ensureKey();
    if (settledA.status !== 'ready') {
      throw new Error('expected A key');
    }
    const jktA = await computeBrowserDeviceKeyJkt(settledA.key.publicJwk);

    setDocumentReferrer('https://admin.example.com/settings');
    const locAUnbound = setWindowUrl('https://app.example.com/#__clerk_key_ticket=ticket_delay_unbound');
    const replaceAUnbound = vi.fn();
    (locAUnbound.locationObj as Record<string, unknown>).replace = replaceAUnbound;
    let resolveClientAUnbound!: (resp: Response) => void;
    const clientAUnboundPromise = new Promise<Response>(resolve => {
      resolveClientAUnbound = resolve;
    });
    const aUnboundPaths: string[] = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      aUnboundPaths.push(url.pathname);
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnv('enforce')));
      }
      if (url.pathname.endsWith('/client')) {
        return clientAUnboundPromise;
      }
      return Promise.resolve(makeJsonResponse({ response: {} }));
    }) as unknown as typeof fetch;

    const clerkAUnbound = new Clerk(PUBLISHABLE_KEY);
    const loadAUnbound = clerkAUnbound.load({ ui: {} });
    await vi.waitFor(() => {
      expect(locAUnbound.locationObj.href).toBe('https://app.example.com/');
    });
    await flushMicrotasks();
    expect(aUnboundPaths.some(p => p.includes('/device_binding/'))).toBe(false);
    expect(replaceAUnbound).not.toHaveBeenCalled();

    resolveClientAUnbound(makeJsonResponse({ response: makeBoundClientJson('client_unbound_a', null, false, false) }));
    await loadAUnbound;
    await flushMicrotasks();
    expect(aUnboundPaths.some(p => p.includes('/device_binding/'))).toBe(false);
    expect(replaceAUnbound).not.toHaveBeenCalled();

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    setDocumentReferrer('https://admin.example.com/settings');
    const locABound = setWindowUrl('https://app.example.com/#__clerk_key_ticket=ticket_delay_bound');
    const replaceABound = vi.fn();
    (locABound.locationObj as Record<string, unknown>).replace = replaceABound;
    let resolveClientABound!: (resp: Response) => void;
    const clientABoundPromise = new Promise<Response>(resolve => {
      resolveClientABound = resolve;
    });
    const aBoundPaths: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      aBoundPaths.push(url.pathname);
      if (url.pathname.endsWith('/environment')) {
        return makeJsonResponse(makeEnv('enforce'));
      }
      if (url.pathname.endsWith('/client')) {
        return clientABoundPromise;
      }
      if (url.pathname.endsWith(DEVICE_BINDING_DISCOVER_PATH)) {
        const proof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!;
        const verified = await verifyEs384Proof(
          proof,
          'POST',
          `https://${FRONTEND_API}/v1${DEVICE_BINDING_DISCOVER_PATH}`,
        );
        expect(verified.jkt).toBe(jktA);
        return makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'return',
          redirect_url: 'https://admin.example.com/#__clerk_key_state=state_ok_123&__clerk_key_code=code_ok_123',
        });
      }
      return makeJsonResponse({ response: {} });
    }) as unknown as typeof fetch;

    const clerkABound = new Clerk(PUBLISHABLE_KEY);
    const loadABound = clerkABound.load({ ui: {} });
    await vi.waitFor(() => {
      expect(locABound.locationObj.href).toBe('https://app.example.com/');
    });
    await flushMicrotasks();
    expect(aBoundPaths.some(p => p.includes('/device_binding/'))).toBe(false);
    expect(replaceABound).not.toHaveBeenCalled();

    resolveClientABound(makeJsonResponse({ response: makeBoundClientJson('client_bound_a', 'none', true, false) }));
    await loadABound;
    await vi.waitFor(() => {
      expect(replaceABound).toHaveBeenCalledWith(
        'https://admin.example.com/#__clerk_key_state=state_ok_123&__clerk_key_code=code_ok_123',
      );
    });

    const fapiAbsent = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const signerAbsent = attachBrowserDeviceBinding(fapiAbsent, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const fetchAbsent = vi.fn();
    globalThis.fetch = fetchAbsent as unknown as typeof fetch;
    const navAbsent = vi.fn();
    setWindowUrl('https://app.example.com/#__clerk_key_ticket=ticket_absent_client');
    const cAbsentA = createBrowserDeviceEnrollmentController(fapiAbsent, signerAbsent, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navAbsent,
      getClient: () => null,
    });
    await cAbsentA.start();
    expect(fetchAbsent).not.toHaveBeenCalled();
    expect(navAbsent).not.toHaveBeenCalled();

    setWindowUrl('https://app.example.com/#__clerk_key_ticket=ticket_signed_out_client');
    const cSignedOutA = createBrowserDeviceEnrollmentController(fapiAbsent, signerAbsent, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navAbsent,
      getClient: () =>
        makeClient({
          id: 'client_signed_out_a',
          deviceBinding: { key: 'enrolled', frontend_api_key: false },
          signedIn: false,
        }),
    });
    await cSignedOutA.start();
    expect(fetchAbsent).not.toHaveBeenCalled();
    expect(navAbsent).not.toHaveBeenCalled();
  });

  it('bounds hung IndexedDB and hung refresh during cold classification in real Clerk.load and prevents late effects after timeout', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      const makeEnv = () => ({
        object: 'environment',
        id: 'env_hang',
        auth_config: { object: 'auth_config', single_session_mode: true },
        display_config: {
          object: 'display_config',
          id: 'disp_hang',
          instance_environment_type: 'production',
          application_name: 'Test',
          home_url: 'https://admin.example.com',
          sign_in_url: 'https://admin.example.com/sign-in',
          sign_up_url: 'https://admin.example.com/sign-up',
        },
        user_settings: { object: 'user_settings', attributes: {}, social: {}, actions: {}, sign_in: {}, sign_up: {} },
        organization_settings: { object: 'organization_settings', enabled: false },
        web_device_binding: 'enforce',
      });
      const makeClientPayload = (id: string, key: 'none' | 'unknown') => ({
        response: {
          object: 'client',
          id,
          sessions: [
            {
              object: 'session',
              id: `sess_${id}`,
              status: 'active',
              expire_at: Date.now() + 60_000,
              abandon_at: Date.now() + 60_000,
              created_at: Date.now(),
              updated_at: Date.now(),
              last_active_at: Date.now(),
            },
          ],
          sign_in: null,
          sign_up: null,
          last_active_session_id: `sess_${id}`,
          last_authentication_strategy: 'password',
          cookie_expires_at: Date.now() + 86_400_000,
          device_binding: { key, frontend_api_key: false },
          created_at: Date.now(),
          updated_at: Date.now(),
        },
      });

      const hungOpenRequests: Array<Record<string, any>> = [];
      let blockIdb = true;
      let onHungOpen!: () => void;
      const hungOpenStarted = new Promise<void>(resolve => {
        onHungOpen = resolve;
      });
      const realFakeIdb = createFakeIndexedDB();
      const hangingIdb: IDBFactory = {
        ...realFakeIdb.factory,
        open(name: string, version?: number) {
          if (!blockIdb) {
            return realFakeIdb.factory.open(name, version);
          }
          const req: Record<string, any> = {
            result: undefined,
            error: null,
            onupgradeneeded: null,
            onsuccess: null,
            onerror: null,
            onblocked: null,
          };
          hungOpenRequests.push({ req, name, version });
          onHungOpen();
          return req as unknown as IDBOpenDBRequest;
        },
      };
      Object.defineProperty(globalThis, 'indexedDB', { value: hangingIdb, configurable: true, writable: true });
      setWindowUrl('https://admin.example.com/dashboard');

      const seenIdbHang: string[] = [];
      let resolveHangEnv!: (resp: Response) => void;
      const hangEnvPromise = new Promise<Response>(resolve => {
        resolveHangEnv = resolve;
      });
      globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
        const url = toUrl(input);
        seenIdbHang.push(url.pathname);
        if (url.pathname.endsWith('/environment')) {
          return hangEnvPromise;
        }
        if (url.pathname.endsWith('/client')) {
          resolveHangEnv(makeJsonResponse(makeEnv()));
          return Promise.resolve(makeJsonResponse(makeClientPayload('client_hung_idb', 'none')));
        }
        return Promise.resolve(makeJsonResponse(APPROVE_ANSWER));
      }) as unknown as typeof fetch;

      const clerkHungIdb = new Clerk(PUBLISHABLE_KEY);
      let idbLoadSettled = false;
      const idbLoadPromise = clerkHungIdb.load({ ui: {} }).then(() => {
        idbLoadSettled = true;
      });
      await hungOpenStarted;
      expect(hungOpenRequests.length).toBeGreaterThanOrEqual(1);
      expect(idbLoadSettled).toBe(false);

      await vi.advanceTimersByTimeAsync(5_000);
      await idbLoadPromise;
      expect(idbLoadSettled).toBe(true);
      expect(seenIdbHang.filter(p => p.endsWith('/client'))).toHaveLength(1);
      expect(seenIdbHang.some(p => p.includes('/device_binding/'))).toBe(false);

      blockIdb = false;
      for (const entry of hungOpenRequests) {
        const delegated = realFakeIdb.factory.open(entry.name, entry.version);
        delegated.onupgradeneeded = ev => {
          entry.req.result = delegated.result;
          entry.req.onupgradeneeded?.(ev);
        };
        delegated.onsuccess = ev => {
          entry.req.result = delegated.result;
          entry.req.onsuccess?.(ev);
        };
      }
      await vi.advanceTimersByTimeAsync(500);
      expect(seenIdbHang.filter(p => p.endsWith('/client'))).toHaveLength(1);
      expect(seenIdbHang.some(p => p.includes('/device_binding/'))).toBe(false);

      Client.clearInstance();
      (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
      Object.defineProperty(globalThis, 'indexedDB', {
        value: createFakeIndexedDB().factory,
        configurable: true,
        writable: true,
      });
      setWindowUrl('https://admin.example.com/dashboard');

      let clientFetchCount = 0;
      let onSecondClientFetch!: () => void;
      const secondClientFetched = new Promise<void>(resolve => {
        onSecondClientFetch = resolve;
      });
      let refreshAbortSignal: AbortSignal | null | undefined;
      let resolveLateRefresh!: (resp: Response) => void;
      const lateRefreshPromise = new Promise<Response>(resolve => {
        resolveLateRefresh = resolve;
      });
      const seenRefreshHang: string[] = [];
      globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = toUrl(input);
        seenRefreshHang.push(url.pathname);
        if (url.pathname.endsWith('/environment')) {
          return Promise.resolve(makeJsonResponse(makeEnv()));
        }
        if (url.pathname.endsWith('/client')) {
          clientFetchCount++;
          if (clientFetchCount === 1) {
            return Promise.resolve(makeJsonResponse(makeClientPayload('client_hung_refresh', 'none')));
          }
          refreshAbortSignal = init?.signal;
          onSecondClientFetch();
          return lateRefreshPromise;
        }
        return Promise.resolve(makeJsonResponse(APPROVE_ANSWER));
      }) as unknown as typeof fetch;

      const clerkHungRefresh = new Clerk(PUBLISHABLE_KEY);
      let refreshLoadSettled = false;
      const refreshLoadPromise = clerkHungRefresh.load({ ui: {} }).then(() => {
        refreshLoadSettled = true;
      });
      await secondClientFetched;
      expect(clientFetchCount).toBe(2);
      expect(refreshLoadSettled).toBe(false);

      await vi.advanceTimersByTimeAsync(5_000);
      await refreshLoadPromise;
      expect(refreshLoadSettled).toBe(true);
      expect(refreshAbortSignal?.aborted).toBe(true);

      resolveLateRefresh(makeJsonResponse(makeClientPayload('client_hung_refresh', 'unknown')));
      await vi.advanceTimersByTimeAsync(500);
      expect(clerkHungRefresh.client?.deviceBinding?.key).toBe('none');
      expect(seenRefreshHang.some(p => p.includes('/device_binding/'))).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops without navigating, redeeming, or restoring when tab state is lost, overwritten, or expired across any await', async () => {
    let nowMs = 1_797_292_800_000;
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signer = attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
    });
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const boundUnknown = makeClient({ id: 'client_live', deviceBinding: { key: 'unknown', frontend_api_key: false } });

    const runSecondDiscoveryMutation = async (mutate: () => void, expectStorageEmpty: boolean) => {
      fakeSessionStorage.clear();
      setWindowUrl('https://admin.example.com/settings?x=1', { s: 1 });
      const navigate = vi.fn();
      let discoverCalls = 0;
      globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        discoverCalls++;
        const body = new URLSearchParams(typeof init?.body === 'string' ? init.body : '');
        if (!body.has('__clerk_key_state')) {
          return Promise.resolve(
            makeJsonResponse({
              object: 'device_binding_discovery',
              action: 'sponsor',
              sponsor_origin: 'https://app.example.com',
            }),
          );
        }
        mutate();
        return Promise.resolve(
          makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'sponsor',
            sponsor_origin: 'https://app.example.com',
            ticket: 'valid_ticket_after_mutation_123',
          }),
        );
      }) as unknown as typeof fetch;

      const c = createBrowserDeviceEnrollmentController(fapiClient, signer, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        now: () => nowMs,
        navigate,
        getClient: () => boundUnknown,
      });
      await c.onClientUpdate(boundUnknown);
      expect(discoverCalls).toBe(2);
      expect(navigate).not.toHaveBeenCalled();
      if (expectStorageEmpty) {
        expect(fakeSessionStorage.getItem(storageKey)).toBeNull();
      }
    };

    await runSecondDiscoveryMutation(() => fakeSessionStorage.clear(), true);

    const replacementRecord = JSON.stringify({
      state: 'newer_tab_state_123456',
      origin: 'https://admin.example.com',
      jkt,
      returnUrl: 'https://admin.example.com/other',
      clientId: 'client_live',
      hasHistoryState: true,
      historyState: { other: true },
      phase: 'awaiting_sponsor',
      createdAt: nowMs,
      expiresAt: nowMs + 120_000,
    });
    await runSecondDiscoveryMutation(() => fakeSessionStorage.setItem(storageKey, replacementRecord), false);
    expect(fakeSessionStorage.getItem(storageKey)).toBe(replacementRecord);

    await runSecondDiscoveryMutation(() => {
      nowMs += 121_000;
    }, false);
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('failed');

    fakeSessionStorage.clear();
    setWindowUrl('https://admin.example.com/settings?x=1', { s: 1 });
    const navFirstDiscover = vi.fn();
    globalThis.fetch = vi.fn(() => {
      fakeSessionStorage.setItem(storageKey, replacementRecord);
      return Promise.resolve(makeJsonResponse(APPROVE_ANSWER));
    }) as unknown as typeof fetch;
    const cFirstDiscover = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: navFirstDiscover,
      getClient: () => boundUnknown,
    });
    await cFirstDiscover.onClientUpdate(boundUnknown);
    expect(navFirstDiscover).not.toHaveBeenCalled();
    expect(fakeSessionStorage.getItem(storageKey)).toBe(replacementRecord);

    const runPreRedeemKeyLookupMutation = async (
      mutate: () => void,
      expectedPhase: 'empty' | 'replaced' | 'failed',
    ) => {
      nowMs = 1_797_292_800_000;
      const freshIdb = createFakeIndexedDB();
      Object.defineProperty(globalThis, 'indexedDB', { value: freshIdb.factory, configurable: true, writable: true });
      const seed = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => nowMs });
      const s = await seed.ensureKey();
      if (s.status !== 'ready') {
        throw new Error('expected key');
      }
      const keyJkt = await computeBrowserDeviceKeyJkt(s.key.publicJwk);

      let releaseOpen!: () => void;
      const wrappedIdb: IDBFactory = {
        ...freshIdb.factory,
        open(name: string, version?: number) {
          const req: Record<string, any> = {
            result: undefined,
            error: null,
            onupgradeneeded: null,
            onsuccess: null,
            onerror: null,
            onblocked: null,
          };
          releaseOpen = () => {
            const inner = freshIdb.factory.open(name, version);
            inner.onupgradeneeded = ev => {
              req.result = inner.result;
              req.onupgradeneeded?.(ev);
            };
            inner.onsuccess = ev => {
              req.result = inner.result;
              req.onsuccess?.(ev);
            };
          };
          return req as unknown as IDBOpenDBRequest;
        },
      };
      Object.defineProperty(globalThis, 'indexedDB', { value: wrappedIdb, configurable: true, writable: true });

      fakeSessionStorage.clear();
      fakeSessionStorage.setItem(
        storageKey,
        JSON.stringify({
          state: 'pre_redeem_state_123456',
          origin: 'https://admin.example.com',
          jkt: keyJkt,
          returnUrl: 'https://admin.example.com/original',
          clientId: 'client_live',
          hasHistoryState: true,
          historyState: { orig: true },
          phase: 'awaiting_sponsor',
          createdAt: nowMs - 1_000,
          expiresAt: nowMs + 60_000,
        }),
      );
      const loc = setWindowUrl(
        'https://admin.example.com/#__clerk_key_state=pre_redeem_state_123456&__clerk_key_code=code_123',
        { cb: true },
      );
      const fetchMock = vi.fn();
      globalThis.fetch = fetchMock as unknown as typeof fetch;
      const navPreRedeem = vi.fn();
      const freshSigner = new BrowserDeviceBindingSigner(FRONTEND_API, { now: () => nowMs });
      const c = createBrowserDeviceEnrollmentController(fapiClient, freshSigner, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        now: () => nowMs,
        navigate: navPreRedeem,
        getClient: () => boundUnknown,
      });
      const pendingStart = c.start();
      await flushMicrotasks();
      mutate();
      releaseOpen();
      await pendingStart;
      expect(fetchMock).not.toHaveBeenCalled();
      if (expectedPhase === 'empty') {
        expect(fakeSessionStorage.getItem(storageKey)).toBeNull();
        expect(loc.locationObj.href).toBe('https://admin.example.com/');
        expect(navPreRedeem).not.toHaveBeenCalled();
      } else if (expectedPhase === 'replaced') {
        expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).state).toBe('other_state_123456');
        expect(loc.locationObj.href).toBe('https://admin.example.com/');
        expect(navPreRedeem).not.toHaveBeenCalled();
      } else {
        expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('failed');
        expect(navPreRedeem).toHaveBeenCalledTimes(1);
        expect((navPreRedeem.mock.calls[0][0] as URL).href).toBe('https://admin.example.com/original');
        expect(navPreRedeem.mock.calls[0][1]).toEqual({ replace: true });
      }
    };

    await runPreRedeemKeyLookupMutation(() => fakeSessionStorage.clear(), 'empty');
    await runPreRedeemKeyLookupMutation(() => {
      fakeSessionStorage.setItem(
        storageKey,
        JSON.stringify({
          state: 'other_state_123456',
          origin: 'https://admin.example.com',
          jkt,
          returnUrl: 'https://admin.example.com/other',
          clientId: 'client_live',
          phase: 'awaiting_sponsor',
          createdAt: nowMs,
          expiresAt: nowMs + 60_000,
        }),
      );
    }, 'replaced');
    await runPreRedeemKeyLookupMutation(() => {
      nowMs += 61_000;
    }, 'failed');

    const runPostKeysMutation = async (mutate: () => void, expected: 'empty' | 'replaced' | 'expired') => {
      nowMs = 1_797_292_800_000;
      Object.defineProperty(globalThis, 'indexedDB', { value: fakeIdb.factory, configurable: true, writable: true });
      fakeSessionStorage.clear();
      fakeSessionStorage.setItem(
        storageKey,
        JSON.stringify({
          state: 'post_keys_state_123456',
          origin: 'https://admin.example.com',
          jkt,
          returnUrl: 'https://admin.example.com/original',
          clientId: 'client_live',
          hasHistoryState: true,
          historyState: { orig: true },
          phase: 'awaiting_sponsor',
          createdAt: nowMs - 1_000,
          expiresAt: nowMs + 60_000,
        }),
      );
      const loc = setWindowUrl(
        'https://admin.example.com/#__clerk_key_state=post_keys_state_123456&__clerk_key_code=code_123',
        { cb: true },
      );
      let resolveKeys!: (resp: Response) => void;
      const keysPromise = new Promise<Response>(resolve => {
        resolveKeys = resolve;
      });
      globalThis.fetch = vi.fn(() => keysPromise) as unknown as typeof fetch;
      const onEnrolled = vi.fn();
      const navPostKeys = vi.fn();
      const c = createBrowserDeviceEnrollmentController(fapiClient, signer, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        now: () => nowMs,
        navigate: navPostKeys,
        onEnrolled,
        getClient: () => boundUnknown,
      });
      const pending = c.start();
      await flushMicrotasks();
      mutate();
      resolveKeys(
        makeJsonResponse({
          object: 'device_binding_key',
          jkt,
          origin: 'https://admin.example.com',
          enrolled: true,
        }),
      );
      await pending;
      expect(onEnrolled).not.toHaveBeenCalled();
      if (expected === 'empty') {
        expect(fakeSessionStorage.getItem(storageKey)).toBeNull();
        expect(loc.locationObj.href).toBe('https://admin.example.com/');
        expect(navPostKeys).not.toHaveBeenCalled();
      } else if (expected === 'replaced') {
        expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).state).toBe('replaced_during_keys_123');
        expect(loc.locationObj.href).toBe('https://admin.example.com/');
        expect(navPostKeys).not.toHaveBeenCalled();
      } else {
        expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('failed');
        expect(navPostKeys).toHaveBeenCalledTimes(1);
        expect((navPostKeys.mock.calls[0][0] as URL).href).toBe('https://admin.example.com/original');
        expect(navPostKeys.mock.calls[0][1]).toEqual({ replace: true });
      }
    };

    await runPostKeysMutation(() => fakeSessionStorage.clear(), 'empty');
    await runPostKeysMutation(() => {
      fakeSessionStorage.setItem(
        storageKey,
        JSON.stringify({
          state: 'replaced_during_keys_123',
          origin: 'https://admin.example.com',
          jkt,
          returnUrl: 'https://admin.example.com/other',
          clientId: 'client_live',
          phase: 'awaiting_sponsor',
          createdAt: nowMs,
          expiresAt: nowMs + 60_000,
        }),
      );
    }, 'replaced');
    await runPostKeysMutation(() => {
      nowMs += 61_000;
    }, 'expired');
  });

  it('revalidates live identity, mode, and eligibility before singleton mutation across classification and post-enrollment refresh in real Clerk.load', async () => {
    const makeEnv = (mode: 'enforce' | 'off') => ({
      object: 'environment',
      id: `env_revalidate_${mode}`,
      auth_config: { object: 'auth_config', single_session_mode: true },
      display_config: {
        object: 'display_config',
        id: `disp_revalidate_${mode}`,
        instance_environment_type: 'production',
        application_name: 'Test',
        home_url: 'https://admin.example.com',
        sign_in_url: 'https://admin.example.com/sign-in',
        sign_up_url: 'https://admin.example.com/sign-up',
      },
      user_settings: { object: 'user_settings', attributes: {}, social: {}, actions: {}, sign_in: {}, sign_up: {} },
      organization_settings: { object: 'organization_settings', enabled: false },
      web_device_binding: mode,
    });
    const makeClientPayload = (id: string, key: 'none' | 'unknown' | 'enrolled') => ({
      response: {
        object: 'client',
        id,
        sessions: [
          {
            object: 'session',
            id: `sess_${id}`,
            status: 'active',
            expire_at: Date.now() + 60_000,
            abandon_at: Date.now() + 60_000,
            created_at: Date.now(),
            updated_at: Date.now(),
            last_active_at: Date.now(),
          },
        ],
        sign_in: null,
        sign_up: null,
        last_active_session_id: `sess_${id}`,
        last_authentication_strategy: 'password',
        cookie_expires_at: Date.now() + 86_400_000,
        device_binding: { key, frontend_api_key: false },
        created_at: Date.now(),
        updated_at: Date.now(),
      },
    });

    setWindowUrl('https://admin.example.com/dashboard');
    let clientFetchCount = 0;
    let onSecondClientFetch!: () => void;
    const secondClientFetched = new Promise<void>(resolve => {
      onSecondClientFetch = resolve;
    });
    let resolveLateRefresh!: (resp: Response) => void;
    const lateRefreshPromise = new Promise<Response>(resolve => {
      resolveLateRefresh = resolve;
    });
    const seenPaths: string[] = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      seenPaths.push(url.pathname);
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnv('enforce')));
      }
      if (url.pathname.endsWith('/client')) {
        clientFetchCount++;
        if (clientFetchCount === 1) {
          return Promise.resolve(makeJsonResponse(makeClientPayload('client_hung_refresh', 'none')));
        }
        onSecondClientFetch();
        return lateRefreshPromise;
      }
      return Promise.resolve(makeJsonResponse(APPROVE_ANSWER));
    }) as unknown as typeof fetch;

    const clerkRace = new Clerk(PUBLISHABLE_KEY);
    const loadPromise = clerkRace.load({ ui: {} });
    await secondClientFetched;
    expect(clientFetchCount).toBe(2);

    clerkRace.updateClient(
      Client.getOrCreateInstance().fromJSON(
        makeClientPayload('client_new', 'enrolled').response as unknown as ClientJSON,
      ),
    );
    expect(clerkRace.client?.id).toBe('client_new');
    expect(Client.getOrCreateInstance().id).toBe('client_new');

    resolveLateRefresh(makeJsonResponse(makeClientPayload('client_hung_refresh', 'unknown')));
    await loadPromise;
    await flushMicrotasks();

    expect(clerkRace.client?.id).toBe('client_new');
    expect(clerkRace.client?.deviceBinding?.key).toBe('enrolled');
    expect(Client.getOrCreateInstance().id).toBe('client_new');
    expect(seenPaths.some(p => p.includes('/device_binding/'))).toBe(false);

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    setWindowUrl('https://admin.example.com/dashboard');
    let modeFetchCount = 0;
    let onModeSecondFetch!: () => void;
    const modeSecondFetched = new Promise<void>(resolve => {
      onModeSecondFetch = resolve;
    });
    let resolveModeRefresh!: (resp: Response) => void;
    const modeRefreshPromise = new Promise<Response>(resolve => {
      resolveModeRefresh = resolve;
    });
    const seenModePaths: string[] = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      seenModePaths.push(url.pathname);
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnv('enforce')));
      }
      if (url.pathname.endsWith('/client')) {
        modeFetchCount++;
        if (modeFetchCount === 1) {
          return Promise.resolve(makeJsonResponse(makeClientPayload('client_mode_race', 'none')));
        }
        onModeSecondFetch();
        return modeRefreshPromise;
      }
      return Promise.resolve(makeJsonResponse(APPROVE_ANSWER));
    }) as unknown as typeof fetch;

    const clerkModeRace = new Clerk(PUBLISHABLE_KEY);
    const modeLoadPromise = clerkModeRace.load({ ui: {} });
    await modeSecondFetched;
    clerkModeRace.updateEnvironment(new Environment(makeEnv('off') as unknown as EnvironmentJSON));
    resolveModeRefresh(makeJsonResponse(makeClientPayload('client_mode_race', 'unknown')));
    await modeLoadPromise;
    await flushMicrotasks();

    expect(clerkModeRace.client?.id).toBe('client_mode_race');
    expect(clerkModeRace.client?.deviceBinding?.key).toBe('none');
    expect(seenModePaths.some(p => p.includes('/device_binding/'))).toBe(false);

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    fakeIdb = createFakeIndexedDB();
    fakeSessionStorage = createFakeStorage();
    Object.defineProperty(globalThis, 'indexedDB', { value: fakeIdb.factory, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: fakeSessionStorage,
      configurable: true,
      writable: true,
    });
    const preSigner = new BrowserDeviceBindingSigner(FRONTEND_API);
    const preSettled = await preSigner.ensureKey();
    if (preSettled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(preSettled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'post_enroll_refresh_state_1',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/original',
        clientId: 'client_enroll_old',
        hasHistoryState: true,
        historyState: { orig: 1 },
        phase: 'awaiting_approval',
        createdAt: Date.now() - 1_000,
        expiresAt: Date.now() + 60_000,
      }),
    );
    setWindowUrl(
      'https://admin.example.com/?__clerk_key_state=post_enroll_refresh_state_1&%5F_clerk_key_code=enroll_code_1',
      { cb: 1 },
    );
    let hrefAtRedemption: string | undefined;
    let enrollClientFetches = 0;
    let onPostEnrollRefresh!: () => void;
    const postEnrollRefreshStarted = new Promise<void>(resolve => {
      onPostEnrollRefresh = resolve;
    });
    let resolvePostEnrollRefresh!: (resp: Response) => void;
    const postEnrollRefreshPromise = new Promise<Response>(resolve => {
      resolvePostEnrollRefresh = resolve;
    });
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnv('enforce')));
      }
      if (url.pathname.endsWith(DEVICE_BINDING_KEYS_PATH)) {
        hrefAtRedemption = window.location.href;
        return Promise.resolve(
          makeJsonResponse({
            object: 'device_binding_key',
            jkt,
            origin: 'https://admin.example.com',
            enrolled: true,
          }),
        );
      }
      if (url.pathname.endsWith('/client')) {
        enrollClientFetches++;
        if (enrollClientFetches === 1) {
          return Promise.resolve(makeJsonResponse(makeClientPayload('client_enroll_old', 'unknown')));
        }
        onPostEnrollRefresh();
        return postEnrollRefreshPromise;
      }
      return Promise.resolve(makeJsonResponse({}));
    }) as unknown as typeof fetch;

    const clerkEnrollRace = new Clerk(PUBLISHABLE_KEY);
    await clerkEnrollRace.load({ ui: {} });
    await postEnrollRefreshStarted;
    expect(hrefAtRedemption).toBe('https://admin.example.com/');
    expect(enrollClientFetches).toBe(2);

    clerkEnrollRace.updateClient(
      Client.getOrCreateInstance().fromJSON(
        makeClientPayload('client_enroll_new', 'enrolled').response as unknown as ClientJSON,
      ),
    );
    expect(clerkEnrollRace.client?.id).toBe('client_enroll_new');

    resolvePostEnrollRefresh(makeJsonResponse(makeClientPayload('client_enroll_old', 'enrolled')));
    await flushMicrotasks();
    await flushMicrotasks();

    expect(clerkEnrollRace.client?.id).toBe('client_enroll_new');
    expect(Client.getOrCreateInstance().id).toBe('client_enroll_new');

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'post_enroll_mode_off_state_1',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/original',
        clientId: 'client_enroll_mode_off',
        hasHistoryState: true,
        historyState: { orig: 2 },
        phase: 'awaiting_sponsor',
        createdAt: Date.now() - 1_000,
        expiresAt: Date.now() + 60_000,
      }),
    );
    setWindowUrl(
      'https://admin.example.com/#__clerk_key_state=post_enroll_mode_off_state_1&__clerk_key_code=enroll_code_2',
      { cb: 2 },
    );
    let enrollOffClientFetches = 0;
    let onEnrollOffRefresh!: () => void;
    const enrollOffRefreshStarted = new Promise<void>(resolve => {
      onEnrollOffRefresh = resolve;
    });
    let resolveEnrollOffRefresh!: (resp: Response) => void;
    const enrollOffRefreshPromise = new Promise<Response>(resolve => {
      resolveEnrollOffRefresh = resolve;
    });
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnv('enforce')));
      }
      if (url.pathname.endsWith(DEVICE_BINDING_KEYS_PATH)) {
        return Promise.resolve(
          makeJsonResponse({
            object: 'device_binding_key',
            jkt,
            origin: 'https://admin.example.com',
            enrolled: true,
          }),
        );
      }
      if (url.pathname.endsWith('/client')) {
        enrollOffClientFetches++;
        if (enrollOffClientFetches === 1) {
          return Promise.resolve(makeJsonResponse(makeClientPayload('client_enroll_mode_off', 'unknown')));
        }
        onEnrollOffRefresh();
        return enrollOffRefreshPromise;
      }
      return Promise.resolve(makeJsonResponse({}));
    }) as unknown as typeof fetch;

    const clerkEnrollOff = new Clerk(PUBLISHABLE_KEY);
    await clerkEnrollOff.load({ ui: {} });
    await enrollOffRefreshStarted;
    clerkEnrollOff.updateEnvironment(new Environment(makeEnv('off') as unknown as EnvironmentJSON));
    resolveEnrollOffRefresh(makeJsonResponse(makeClientPayload('client_enroll_mode_off', 'enrolled')));
    await flushMicrotasks();
    await flushMicrotasks();

    expect(clerkEnrollOff.client?.id).toBe('client_enroll_mode_off');
    expect(clerkEnrollOff.client?.deviceBinding?.key).toBe('unknown');
    expect(Client.getOrCreateInstance().deviceBinding?.key).toBe('unknown');
  });

  it.each(['%5F%5Fclerk_key_code', '%5F_clerk_key_code', '_%5fclerk_key_code', '__cl%65rk_k%65y_cod%65'])(
    'cleans %s before redemption and omits query and fragment from diagnostics',
    async codeName => {
      const secretCode = 'cb_encoded_secret_987654321';
      const secretState = 'cb_encoded_state_123456789';
      const secretTicket = 'cb_encoded_ticket_555666777';
      const loc = setWindowUrl(
        `https://admin.example.com/settings?x=a%20b&flag&${codeName}=${secretCode}&y=1%2B2&%5f%5fclerk%5fkey_state=${secretState}#sec%201&%5F_clerk_k%65y_ticket=${secretTicket}`,
        { init: true },
      );

      const originalDigest = globalThis.crypto.subtle.digest.bind(globalThis.crypto.subtle);
      let digestCalls = 0;
      vi.spyOn(globalThis.crypto.subtle, 'digest').mockImplementation((...args) => {
        digestCalls++;
        if (digestCalls === 1 || digestCalls === 2) {
          return Promise.reject(new Error('insecure context digest failure'));
        }
        return originalDigest(...args);
      });
      const logOnceSpy = vi.spyOn(logger, 'logOnce').mockImplementation(() => {});

      const makeEnv = (mode: 'enforce' | 'off') => ({
        object: 'environment',
        id: `env_enc_${mode}`,
        auth_config: { object: 'auth_config', single_session_mode: true },
        display_config: {
          object: 'display_config',
          id: `disp_enc_${mode}`,
          instance_environment_type: 'production',
          application_name: 'Test',
          home_url: 'https://admin.example.com',
          sign_in_url: 'https://admin.example.com/sign-in',
          sign_up_url: 'https://admin.example.com/sign-up',
        },
        user_settings: { object: 'user_settings', attributes: {}, social: {}, actions: {}, sign_in: {}, sign_up: {} },
        organization_settings: { object: 'organization_settings', enabled: false },
        web_device_binding: mode,
      });
      const makeEmptyClient = (id: string) => ({
        response: {
          object: 'client',
          id,
          sessions: [],
          sign_in: null,
          sign_up: null,
          last_active_session_id: null,
          last_authentication_strategy: null,
          cookie_expires_at: null,
          created_at: Date.now(),
          updated_at: Date.now(),
        },
      });

      globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
        const url = toUrl(input);
        if (url.pathname.endsWith('/environment')) {
          return Promise.resolve(makeJsonResponse(makeEnv('enforce')));
        }
        return Promise.resolve(makeJsonResponse(makeEmptyClient('client_enc_1')));
      }) as unknown as typeof fetch;

      const clerk = new Clerk(PUBLISHABLE_KEY);
      await clerk.load({ ui: {} });
      await flushMicrotasks();

      expect(loc.replaceState).toHaveBeenCalledTimes(1);
      expect(loc.locationObj.href).toBe('https://admin.example.com/settings?x=a%20b&flag&y=1%2B2#sec%201');
      expect(loc.getState()).toEqual({ init: true });
      expect(logOnceSpy).toHaveBeenCalled();
      const logged = JSON.stringify(logOnceSpy.mock.calls);
      expect(logged).toContain('https://admin.example.com/settings');
      expect(logged).not.toContain(secretCode);
      expect(logged).not.toContain(secretState);
      expect(logged).not.toContain(secretTicket);
      expect(logged).not.toContain('clerk_key_');
      expect(logged).not.toContain('?x=');
      expect(logged).not.toContain('#sec');
    },
  );

  it('keeps origin-only referrer policy and stops callback effects when history cleanup throws or silently fails while retaining cold disabled parity', async () => {
    const secretCode = 'cb_cleanup_fail_code_987';
    const secretState = 'cb_cleanup_fail_state_123';
    const makeEnv = (mode: 'enforce' | 'off') => ({
      object: 'environment',
      id: `env_cleanup_${mode}`,
      auth_config: { object: 'auth_config', single_session_mode: true },
      display_config: {
        object: 'display_config',
        id: `disp_cleanup_${mode}`,
        instance_environment_type: 'production',
        application_name: 'Test',
        home_url: 'https://admin.example.com',
        sign_in_url: 'https://admin.example.com/sign-in',
        sign_up_url: 'https://admin.example.com/sign-up',
      },
      user_settings: { object: 'user_settings', attributes: {}, social: {}, actions: {}, sign_in: {}, sign_up: {} },
      organization_settings: { object: 'organization_settings', enabled: false },
      web_device_binding: mode,
    });
    const makeClientPayload = (id: string, key?: 'unknown' | 'enrolled') => ({
      response: {
        object: 'client',
        id,
        sessions: key
          ? [
              {
                object: 'session',
                id: `sess_${id}`,
                status: 'active',
                expire_at: Date.now() + 60_000,
                abandon_at: Date.now() + 60_000,
                created_at: Date.now(),
                updated_at: Date.now(),
                last_active_at: Date.now(),
              },
            ]
          : [],
        sign_in: null,
        sign_up: null,
        last_active_session_id: key ? `sess_${id}` : null,
        last_authentication_strategy: key ? 'password' : null,
        cookie_expires_at: key ? Date.now() + 86_400_000 : null,
        ...(key ? { device_binding: { key, frontend_api_key: false } } : {}),
        created_at: Date.now(),
        updated_at: Date.now(),
      },
    });
    const isTrackedPath = (p: string) =>
      p.endsWith('/environment') || p.endsWith('/client') || p.includes('/device_binding/');

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    const emptyRawUrl = `https://admin.example.com/settings?x=a%20b&__clerk_key_code=${secretCode}&__clerk_key_state=${secretState}#sec%201`;
    const emptyLoc = setWindowUrl(emptyRawUrl, { empty: true });
    emptyLoc.replaceState.mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    const emptyFetches: Array<{ path: string; referrerPolicy?: ReferrerPolicy }> = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      if (isTrackedPath(url.pathname)) {
        emptyFetches.push({ path: url.pathname, referrerPolicy: init?.referrerPolicy });
      }
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnv('enforce')));
      }
      return Promise.resolve(makeJsonResponse(makeClientPayload('client_empty_throw')));
    }) as unknown as typeof fetch;
    const clerkEmptyThrow = new Clerk(PUBLISHABLE_KEY);
    await clerkEmptyThrow.load({ ui: {} });
    await Client.getOrCreateInstance().fetch();
    expect(emptyLoc.locationObj.href).toContain(secretCode);
    expect(emptyFetches.map(f => [f.path.replace(/^\/v1/, ''), f.referrerPolicy])).toEqual([
      ['/environment', 'origin'],
      ['/client', 'origin'],
      ['/client', 'origin'],
    ]);

    const runCleanupFailure = async (mode: 'throw' | 'silent') => {
      Client.clearInstance();
      (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
      fakeIdb = createFakeIndexedDB();
      fakeSessionStorage = createFakeStorage();
      Object.defineProperty(globalThis, 'indexedDB', { value: fakeIdb.factory, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'sessionStorage', {
        value: fakeSessionStorage,
        configurable: true,
        writable: true,
      });

      const preSigner = new BrowserDeviceBindingSigner(FRONTEND_API);
      const preSettled = await preSigner.ensureKey();
      if (preSettled.status !== 'ready') {
        throw new Error('expected key');
      }
      const jkt = await computeBrowserDeviceKeyJkt(preSettled.key.publicJwk);
      const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
      const tabRecord = JSON.stringify({
        state: secretState,
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/original',
        clientId: `client_fail_${mode}`,
        hasHistoryState: true,
        historyState: { orig: mode },
        phase: 'awaiting_approval',
        createdAt: Date.now() - 1_000,
        expiresAt: Date.now() + 60_000,
      });
      fakeSessionStorage.setItem(storageKey, tabRecord);

      const rawUrl = `https://admin.example.com/settings?x=a%20b&__clerk_key_code=${secretCode}&__clerk_key_state=${secretState}#sec%201`;
      const loc = setWindowUrl(rawUrl, { init: mode });
      if (mode === 'throw') {
        loc.replaceState.mockImplementation(() => {
          throw new DOMException('Blocked', 'SecurityError');
        });
      } else {
        loc.replaceState.mockImplementation(() => {});
      }

      const fetches: Array<{ path: string; referrerPolicy?: ReferrerPolicy }> = [];
      globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = toUrl(input);
        if (isTrackedPath(url.pathname)) {
          fetches.push({ path: url.pathname, referrerPolicy: init?.referrerPolicy });
        }
        if (url.pathname.endsWith('/environment')) {
          return Promise.resolve(makeJsonResponse(makeEnv('enforce')));
        }
        return Promise.resolve(makeJsonResponse(makeClientPayload(`client_fail_${mode}`, 'unknown')));
      }) as unknown as typeof fetch;

      const clerk = new Clerk(PUBLISHABLE_KEY);
      await clerk.load({ ui: {} });
      await flushMicrotasks();

      expect(loc.locationObj.href).toBe(rawUrl);
      expect(fetches.some(f => f.path.includes('/device_binding/'))).toBe(false);
      expect(fakeSessionStorage.getItem(storageKey)).toBe(tabRecord);

      await Client.getOrCreateInstance().fetch();
      expect(fetches.map(f => [f.path.replace(/^\/v1/, ''), f.referrerPolicy])).toEqual([
        ['/environment', 'origin'],
        ['/client', 'origin'],
        ['/client', 'origin'],
      ]);

      if (mode === 'throw') {
        loc.locationObj.href = 'https://admin.example.com/settings?x=a%20b#sec%201';
        loc.locationObj.search = '?x=a%20b';
      } else {
        clerk.updateEnvironment(new Environment(makeEnv('off') as unknown as EnvironmentJSON));
      }
      await Client.getOrCreateInstance().fetch();
      expect(fetches[fetches.length - 1]?.referrerPolicy).toBeUndefined();
    };

    await runCleanupFailure('throw');
    await runCleanupFailure('silent');

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    fakeIdb = createFakeIndexedDB();
    Object.defineProperty(globalThis, 'indexedDB', { value: fakeIdb.factory, configurable: true, writable: true });
    const aSigner = new BrowserDeviceBindingSigner(FRONTEND_API);
    await aSigner.ensureKey();
    const ticketUrl = 'https://app.example.com/#__clerk_key_ticket=silent_fail_ticket_123';
    const ticketLoc = setWindowUrl(ticketUrl, { a: 1 });
    ticketLoc.replaceState.mockImplementation(() => {});
    Object.defineProperty(document, 'referrer', { value: 'https://admin.example.com/', configurable: true });
    const ticketFetches: Array<{ path: string; referrerPolicy?: ReferrerPolicy }> = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      if (isTrackedPath(url.pathname)) {
        ticketFetches.push({ path: url.pathname, referrerPolicy: init?.referrerPolicy });
      }
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnv('enforce')));
      }
      return Promise.resolve(makeJsonResponse(makeClientPayload('client_sponsor_silent', 'enrolled')));
    }) as unknown as typeof fetch;

    const clerkSponsor = new Clerk(PUBLISHABLE_KEY);
    await clerkSponsor.load({ ui: {} });
    await flushMicrotasks();
    expect(ticketLoc.locationObj.href).toBe(ticketUrl);
    expect(ticketFetches.some(f => f.path.includes('/device_binding/'))).toBe(false);
    await Client.getOrCreateInstance().fetch();
    expect(ticketFetches[ticketFetches.length - 1]?.referrerPolicy).toBe('origin');

    const directFapi = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_direct',
    });
    const directSigner = attachBrowserDeviceBinding(directFapi, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const directSettled = await directSigner.ensureKey();
    if (directSettled.status !== 'ready') {
      throw new Error('expected key');
    }
    const directJkt = await computeBrowserDeviceKeyJkt(directSettled.key.publicJwk);
    const directLoc = setWindowUrl(
      `https://admin.example.com/?__clerk_key_state=${secretState}&__clerk_key_code=${secretCode}`,
      { direct: 1 },
    );
    directLoc.replaceState.mockImplementation(() => {});
    const directStorageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    const directRecord = JSON.stringify({
      state: secretState,
      origin: 'https://admin.example.com',
      jkt: directJkt,
      returnUrl: 'https://admin.example.com/orig',
      clientId: 'client_direct_silent',
      phase: 'awaiting_approval',
      createdAt: Date.now() - 1_000,
      expiresAt: Date.now() + 60_000,
    });
    fakeSessionStorage.setItem(directStorageKey, directRecord);
    const directFetch = vi.fn();
    globalThis.fetch = directFetch as unknown as typeof fetch;
    const directController = createBrowserDeviceEnrollmentController(directFapi, directSigner, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: vi.fn(),
      getClient: () =>
        makeClient({ id: 'client_direct_silent', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    });
    await directController.start();
    expect(directFetch).not.toHaveBeenCalled();
    expect(fakeSessionStorage.getItem(directStorageKey)).toBe(directRecord);

    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    const coldOffUrl = `https://admin.example.com/settings?x=a%20b&__clerk_key_code=${secretCode}&__clerk_key_state=${secretState}`;
    const offLoc = setWindowUrl(coldOffUrl, { stay: true });
    const offFetches: Array<{ path: string; referrerPolicy?: ReferrerPolicy }> = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      if (isTrackedPath(url.pathname)) {
        offFetches.push({ path: url.pathname, referrerPolicy: init?.referrerPolicy });
      }
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnv('off')));
      }
      return Promise.resolve(makeJsonResponse(makeClientPayload('client_off_parity')));
    }) as unknown as typeof fetch;

    const clerkOff = new Clerk(PUBLISHABLE_KEY);
    await clerkOff.load({ ui: {} });
    await flushMicrotasks();
    await Client.getOrCreateInstance().fetch();
    expect(offLoc.replaceState).not.toHaveBeenCalled();
    expect(offLoc.locationObj.href).toBe(coldOffUrl);
    expect(offLoc.getState()).toEqual({ stay: true });
    expect(offFetches.map(f => [f.path.replace(/^\/v1/, ''), f.referrerPolicy])).toEqual([
      ['/environment', 'origin'],
      ['/client', 'origin'],
      ['/client', undefined],
    ]);
  });

  it('preserves active handoff state across unbound client updates and ignores handoff or expired state when enrolling', async () => {
    setWindowUrl('https://admin.example.com/sign-in');
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    let currentTime = 1_700_000_000_000;
    let currentClient: ClientResource | null = makeClient({ id: 'client_signed_out', signedIn: false });
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const navigate = vi.fn();
    const signer = attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => currentTime,
      navigate,
      getClient: () => currentClient,
    });

    const prepared = await signer.prepareOAuthHandoff('https://admin.example.com/after-oauth');
    expect(prepared).toContain('__clerk_key_oauth_state=');
    const savedRaw = fakeSessionStorage.getItem(storageKey);
    expect(savedRaw).toContain('"handoff":true');

    // Unbound client update while handoff is in progress must not delete the stored handoff state.
    signer.onClientUpdate(makeClient({ id: 'client_signed_out', signedIn: false, deviceBinding: null }));
    expect(fakeSessionStorage.getItem(storageKey)).toBe(savedRaw);

    const controller = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => currentTime,
      navigate,
      getClient: () => currentClient,
    });
    await controller.onClientUpdate(makeClient({ id: 'client_signed_out', signedIn: false, deviceBinding: null }));
    expect(fakeSessionStorage.getItem(storageKey)).toBe(savedRaw);

    // If the user later signs in without completing the handoff, tryStartEnrollment must clear the
    // handoff-only entry and proceed with normal enrollment instead of marking it failed and stopping.
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(
        makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'approve',
          approve_url: `https://${FRONTEND_API}/v1/client/device_binding/approve`,
        }),
      ),
    ) as unknown as typeof fetch;
    currentClient = makeClient({
      id: 'client_after_cancel',
      deviceBinding: { key: 'unknown', frontend_api_key: true },
    });
    await controller.onClientUpdate(currentClient);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(signer.handoffNavigating).toBe(true);

    // An expired non-handoff enrollment entry must also be cleared instead of blocking enrollment.
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    currentTime += 500_000;
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'expired_state_123456',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/sign-in',
        clientId: 'client_expired_retry',
        phase: 'awaiting_approval',
        createdAt: currentTime - 180_000,
        expiresAt: currentTime - 1_000,
      }),
    );
    signer.handoffNavigating = false;
    currentClient = makeClient({
      id: 'client_expired_retry',
      deviceBinding: { key: 'unknown', frontend_api_key: true },
    });
    const controller2 = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => currentTime,
      navigate,
      getClient: () => currentClient,
    });
    await controller2.onClientUpdate(currentClient);
    expect(navigate).toHaveBeenCalledTimes(2);
    expect(signer.handoffNavigating).toBe(true);
  });

  it('resolves Clerk.load cleanly without throwing when recovery navigates to an approval page', async () => {
    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    const loc = setWindowUrl('https://admin.example.com/dashboard');
    const preFapi = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const preSigner = attachBrowserDeviceBinding(preFapi, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const preSettled = await preSigner.ensureKey();
    if (preSettled.status !== 'ready') {
      throw new Error('expected key');
    }
    const envPayload = {
      object: 'environment',
      id: 'env_approval_nav',
      auth_config: { object: 'auth_config', single_session_mode: true },
      display_config: {
        object: 'display_config',
        id: 'disp_approval_nav',
        instance_environment_type: 'production',
        application_name: 'Test',
        home_url: 'https://admin.example.com',
        sign_in_url: 'https://admin.example.com/sign-in',
        sign_up_url: 'https://admin.example.com/sign-up',
      },
      user_settings: { object: 'user_settings', attributes: {}, social: {}, actions: {}, sign_in: {}, sign_up: {} },
      organization_settings: { object: 'organization_settings', enabled: false },
      web_device_binding: 'enforce',
    };
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(envPayload));
      }
      if (url.pathname.endsWith('/client/device_binding/discover')) {
        return Promise.resolve(
          makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'approve',
            approve_url: `https://${FRONTEND_API}/v1/client/device_binding/approve`,
          }),
        );
      }
      return Promise.resolve(
        makeJsonResponse(
          {
            errors: [
              {
                code: 'device_binding_credential_invalid',
                message: 'Device binding credential invalid',
                long_message: 'Device binding credential invalid',
              },
            ],
          },
          401,
        ),
      );
    }) as unknown as typeof fetch;

    const clerk = new Clerk(PUBLISHABLE_KEY);
    await expect(clerk.load({ ui: {} })).resolves.toBeUndefined();
    expect(loc.locationObj.href).toContain(`https://${FRONTEND_API}/v1/client/device_binding/approve`);
  });

  it('omits return_path from discover when its UTF-8 byte length exceeds 2048 bytes', async () => {
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const signer = attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
    });

    const seenBodies: URLSearchParams[] = [];
    globalThis.fetch = vi.fn((_input: RequestInfo | URL, init: RequestInit = {}) => {
      seenBodies.push(new URLSearchParams(typeof init.body === 'string' ? init.body : ''));
      return Promise.resolve(
        makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'sponsor',
          sponsor_origin: 'https://app.example.com',
          ticket: 'ticket_ok_12345',
        }),
      );
    }) as unknown as typeof fetch;

    const asciiExact = `/${'a'.repeat(2047)}`;
    const asciiTooLong = `/${'a'.repeat(2048)}`;
    const utf8Exact = `/${'é'.repeat(1023)}a`;
    const utf8TooLong = `/${'é'.repeat(1024)}`;

    expect(asciiExact.length).toBe(2048);
    expect(asciiTooLong.length).toBe(2049);
    expect(utf8TooLong.length).toBe(1025);

    await discoverBrowserDeviceBinding(fapiClient, signer, { state: 'state_ascii_ok', returnPath: asciiExact });
    await discoverBrowserDeviceBinding(fapiClient, signer, { state: 'state_ascii_over', returnPath: asciiTooLong });
    await discoverBrowserDeviceBinding(fapiClient, signer, { state: 'state_utf8_ok', returnPath: utf8Exact });
    await discoverBrowserDeviceBinding(fapiClient, signer, { state: 'state_utf8_over', returnPath: utf8TooLong });

    expect(seenBodies).toHaveLength(4);
    expect(seenBodies[0].get('return_path')).toBe(asciiExact);
    expect(seenBodies[1].has('return_path')).toBe(false);
    expect(seenBodies[2].get('return_path')).toBe(utf8Exact);
    expect(seenBodies[3].has('return_path')).toBe(false);
  });

  it('waits in Clerk.load for delayed sponsor return /keys redemption before reporting ready', async () => {
    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    const preFapi = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const preSigner = attachBrowserDeviceBinding(preFapi, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const preSettled = await preSigner.ensureKey();
    if (preSettled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(preSettled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    const nowMs = Date.now();
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'return_state_wait_1234',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/dashboard',
        clientId: 'client_return_wait',
        phase: 'awaiting_sponsor',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    setWindowUrl(
      'https://admin.example.com/#__clerk_key_state=return_state_wait_1234&__clerk_key_code=return_code_5678',
    );

    const envPayload = {
      object: 'environment',
      id: 'env_return_wait',
      auth_config: { object: 'auth_config', single_session_mode: true },
      display_config: {
        object: 'display_config',
        id: 'disp_return_wait',
        instance_environment_type: 'production',
        application_name: 'Test',
        home_url: 'https://admin.example.com',
        sign_in_url: 'https://admin.example.com/sign-in',
        sign_up_url: 'https://admin.example.com/sign-up',
      },
      user_settings: { object: 'user_settings', attributes: {}, social: {}, actions: {}, sign_in: {}, sign_up: {} },
      organization_settings: { object: 'organization_settings', enabled: false },
      web_device_binding: 'enforce',
    };
    let enrolled = false;
    let releaseKeys!: () => void;
    const keysStarted = new Promise<void>(resolve => {
      globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
        const url = toUrl(input);
        if (url.pathname.endsWith('/environment')) {
          return Promise.resolve(makeJsonResponse(envPayload));
        }
        if (url.pathname.endsWith('/client/device_binding/keys')) {
          resolve();
          return new Promise<Response>(done => {
            releaseKeys = () => {
              enrolled = true;
              done(
                makeJsonResponse({
                  object: 'device_binding_key',
                  jkt,
                  origin: 'https://admin.example.com',
                  enrolled: true,
                }),
              );
            };
          });
        }
        return Promise.resolve(
          makeJsonResponse({
            response: {
              object: 'client',
              id: 'client_return_wait',
              sessions: [
                {
                  object: 'session',
                  id: 'sess_return_wait',
                  status: 'active',
                  expire_at: nowMs + 60_000,
                  abandon_at: nowMs + 120_000,
                  last_active_at: nowMs,
                  updated_at: nowMs,
                  created_at: nowMs,
                  user: { id: 'user_1' },
                },
              ],
              sign_in: null,
              sign_up: null,
              last_active_session_id: 'sess_return_wait',
              device_binding: { key: enrolled ? 'enrolled' : 'unknown', frontend_api_key: false },
              created_at: nowMs,
              updated_at: nowMs,
            },
          }),
        );
      }) as unknown as typeof fetch;
    });

    const clerk = new Clerk(PUBLISHABLE_KEY);
    let loadSettled = false;
    const loadPromise = clerk.load({ ui: {} }).then(() => {
      loadSettled = true;
    });

    await keysStarted;
    await Promise.resolve();
    expect(loadSettled).toBe(false);
    expect(clerk.status).not.toBe('ready');

    releaseKeys();
    await loadPromise;
    expect(loadSettled).toBe(true);
    expect(clerk.status).toBe('ready');
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!).phase).toBe('completed');
    await vi.waitFor(() => expect(clerk.client?.deviceBinding?.key).toBe('enrolled'));
  });

  it('aborts a slow sponsor ticket exchange when the Clerk.load wait times out so it cannot navigate after ready', async () => {
    vi.useFakeTimers();
    try {
      Client.clearInstance();
      (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
      const loc = setWindowUrl('https://app.example.com/#__clerk_key_ticket=slow_ticket_1234');
      const preFapi = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => undefined,
      });
      const preSigner = attachBrowserDeviceBinding(preFapi, { frontendApi: FRONTEND_API, isEnabled: () => true });
      const preSettled = await preSigner.ensureKey();
      if (preSettled.status !== 'ready') {
        throw new Error('expected key');
      }
      const nowMs = Date.now();
      const envPayload = {
        object: 'environment',
        id: 'env_slow_ticket',
        auth_config: { object: 'auth_config', single_session_mode: true },
        display_config: {
          object: 'display_config',
          id: 'disp_slow_ticket',
          instance_environment_type: 'production',
          application_name: 'Test',
          home_url: 'https://app.example.com',
          sign_in_url: 'https://app.example.com/sign-in',
          sign_up_url: 'https://app.example.com/sign-up',
        },
        user_settings: { object: 'user_settings', attributes: {}, social: {}, actions: {}, sign_in: {}, sign_up: {} },
        organization_settings: { object: 'organization_settings', enabled: false },
        web_device_binding: 'enforce',
      };

      let discoverSignal: AbortSignal | null | undefined;
      let resolveSlowDiscover!: (resp: Response) => void;
      const discoverStarted = new Promise<void>(resolve => {
        globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
          const url = toUrl(input);
          if (url.pathname.endsWith('/environment')) {
            return Promise.resolve(makeJsonResponse(envPayload));
          }
          if (url.pathname.endsWith('/client/device_binding/discover')) {
            discoverSignal = init?.signal;
            resolve();
            return new Promise<Response>(done => {
              resolveSlowDiscover = done;
            });
          }
          return Promise.resolve(
            makeJsonResponse({
              response: {
                object: 'client',
                id: 'client_slow_ticket',
                sessions: [
                  {
                    object: 'session',
                    id: 'sess_slow_ticket',
                    status: 'active',
                    expire_at: nowMs + 60_000,
                    abandon_at: nowMs + 120_000,
                    last_active_at: nowMs,
                    updated_at: nowMs,
                    created_at: nowMs,
                    user: { id: 'user_1' },
                  },
                ],
                sign_in: null,
                sign_up: null,
                last_active_session_id: 'sess_slow_ticket',
                device_binding: { key: 'enrolled', frontend_api_key: false },
                created_at: nowMs,
                updated_at: nowMs,
              },
            }),
          );
        }) as unknown as typeof fetch;
      });

      const clerk = new Clerk(PUBLISHABLE_KEY);
      const loadPromise = clerk.load({ ui: {} });
      await discoverStarted;
      expect(discoverSignal?.aborted).toBe(false);

      await vi.advanceTimersByTimeAsync(5_000);
      await loadPromise;
      expect(clerk.status).toBe('ready');
      expect(discoverSignal?.aborted).toBe(true);

      // Even if the slow fetch resolves late, it must not navigate away after ready.
      resolveSlowDiscover(
        makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'return',
          redirect_url: 'https://admin.example.com/#__clerk_key_state=late&__clerk_key_code=late',
        }),
      );
      await Promise.resolve();
      await Promise.resolve();
      expect(loc.locationObj.href).toBe('https://app.example.com/');
    } finally {
      vi.useRealTimers();
    }
  });

  it('prefers matching sponsor homeUrl, blocks iframe enrollment, accepts pathname and error sponsor returns, and uses replaceState when pathname and search already match', async () => {
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signer = attachBrowserDeviceBinding(fapiClient, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;

    setWindowUrl('https://admin.example.com/settings/billing#sec');
    Object.defineProperty(window, 'top', { value: {}, configurable: true });
    const fetchFramed = vi.fn();
    globalThis.fetch = fetchFramed as unknown as typeof fetch;
    const navFramed = vi.fn();
    const cFramed = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navFramed,
      getHomeUrl: () => 'https://app.example.com/portal?drop=1#drop',
    });
    await cFramed.onClientUpdate(
      makeClient({ id: 'client_iframe', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    expect(fetchFramed).not.toHaveBeenCalled();
    expect(navFramed).not.toHaveBeenCalled();
    if (originalTop) {
      Object.defineProperty(window, 'top', originalTop);
    }

    let seenReturnPath: string | null = null;
    globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const params = new URLSearchParams(typeof init?.body === 'string' ? init.body : '');
      if (params.has('__clerk_key_state')) {
        seenReturnPath = params.get('return_path');
        return Promise.resolve(
          makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'sponsor',
            sponsor_origin: 'https://app.example.com',
            ticket: 'home_ticket_123',
          }),
        );
      }
      return Promise.resolve(
        makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'sponsor',
          sponsor_origin: 'https://app.example.com',
        }),
      );
    }) as unknown as typeof fetch;

    const navHome = vi.fn();
    const cHome = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navHome,
      getHomeUrl: () => 'https://app.example.com/portal?drop=1#drop',
    });
    await cHome.onClientUpdate(
      makeClient({ id: 'client_home_match', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    expect(seenReturnPath).toBe('/settings/billing');
    expect(navHome).toHaveBeenCalledTimes(1);
    expect((navHome.mock.calls[0][0] as URL).href).toBe(
      'https://app.example.com/portal#__clerk_key_ticket=home_ticket_123',
    );
    signer.handoffNavigating = false;

    fakeSessionStorage.clear();
    const navFallback = vi.fn();
    const cFallback = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navFallback,
      getHomeUrl: () => 'https://other.example.com/portal',
    });
    await cFallback.onClientUpdate(
      makeClient({ id: 'client_home_mismatch', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    expect(navFallback).toHaveBeenCalledTimes(1);
    expect((navFallback.mock.calls[0][0] as URL).href).toBe(
      'https://app.example.com/#__clerk_key_ticket=home_ticket_123',
    );
    signer.handoffNavigating = false;

    for (const allowedReturn of [
      'https://admin.example.com/settings/billing#__clerk_key_state=abc&__clerk_key_code=def',
      'https://admin.example.com/settings/billing#__clerk_key_state=abc&__clerk_key_error=sponsor_failed',
    ]) {
      setWindowUrl('https://app.example.com/portal#__clerk_key_ticket=valid_ticket_123');
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(
          makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'return',
            redirect_url: allowedReturn,
          }),
        ),
      ) as unknown as typeof fetch;
      const navReturn = vi.fn();
      const cReturn = createBrowserDeviceEnrollmentController(fapiClient, signer, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        navigate: navReturn,
        getClient: () =>
          makeClient({ id: 'client_sponsor', deviceBinding: { key: 'enrolled', frontend_api_key: false } }),
      });
      await cReturn.start();
      expect(navReturn).toHaveBeenCalledTimes(1);
      expect((navReturn.mock.calls[0][0] as URL).href).toBe(allowedReturn);
      expect(navReturn.mock.calls[0][1]).toEqual({ replace: true });
      signer.handoffNavigating = false;
    }

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'same_path_state_123456',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/settings/billing#sec',
        clientId: 'client_same_path',
        hasHistoryState: true,
        historyState: { kept: true },
        phase: 'awaiting_sponsor',
        createdAt: Date.now() - 1_000,
        expiresAt: Date.now() + 60_000,
      }),
    );
    const sameLoc = setWindowUrl(
      'https://admin.example.com/settings/billing#__clerk_key_state=same_path_state_123456&__clerk_key_code=code_ok',
      null,
    );
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(
        makeJsonResponse({
          object: 'device_binding_key',
          jkt,
          origin: 'https://admin.example.com',
          enrolled: true,
        }),
      ),
    ) as unknown as typeof fetch;
    const navSame = vi.fn();
    const cSame = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navSame,
      getClient: () =>
        makeClient({ id: 'client_same_path', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    });
    await cSame.start();
    expect(navSame).not.toHaveBeenCalled();
    expect(signer.handoffNavigating).toBe(false);
    expect(sameLoc.locationObj.href).toBe('https://admin.example.com/settings/billing#sec');
    expect(sameLoc.getState()).toEqual({ kept: true });
  });

  it('keeps observe mode strictly non-navigating for enrollment and OAuth handoff while signing FAPI requests', async () => {
    const makeEnv = (mode: 'observe' | 'enforce') => ({
      object: 'environment',
      id: `env_${mode}`,
      auth_config: { object: 'auth_config', single_session_mode: true },
      display_config: {
        object: 'display_config',
        id: `disp_${mode}`,
        instance_environment_type: 'production',
        application_name: 'Test',
        home_url: 'https://app.example.com',
        sign_in_url: 'https://admin.example.com/sign-in',
        sign_up_url: 'https://admin.example.com/sign-up',
      },
      user_settings: { object: 'user_settings', attributes: {}, social: {}, actions: {}, sign_in: {}, sign_up: {} },
      organization_settings: { object: 'organization_settings', enabled: false },
      web_device_binding: mode,
    });
    const makeClientJson = (key: 'unknown' | 'none') => ({
      object: 'client',
      id: 'client_observe_1',
      sessions: [
        {
          object: 'session',
          id: 'sess_observe_1',
          status: 'active',
          expire_at: Date.now() + 60_000,
          abandon_at: Date.now() + 60_000,
          created_at: Date.now(),
          updated_at: Date.now(),
          last_active_at: Date.now(),
        },
      ],
      sign_in: null,
      sign_up: null,
      last_active_session_id: 'sess_observe_1',
      last_authentication_strategy: 'password',
      cookie_expires_at: Date.now() + 86_400_000,
      device_binding: { key, frontend_api_key: false },
      created_at: Date.now(),
      updated_at: Date.now(),
    });

    const loc = setWindowUrl('https://admin.example.com/dashboard', { page: 'dash' });
    const replaceSpy = vi.fn();
    Object.assign(loc.locationObj, { replace: replaceSpy });
    const seenUrls: URL[] = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      seenUrls.push(url);
      if (url.pathname.endsWith('/environment')) {
        return Promise.resolve(makeJsonResponse(makeEnv('observe')));
      }
      if (url.pathname.endsWith('/client')) {
        return Promise.resolve(makeJsonResponse({ response: makeClientJson('unknown') }));
      }
      return Promise.resolve(makeJsonResponse({ object: 'device_binding_discovery', action: 'approve' }));
    }) as unknown as typeof fetch;

    const clerk = new Clerk(PUBLISHABLE_KEY);
    await clerk.load({ ui: {} });
    await flushMicrotasks();
    await Client.getOrCreateInstance().fetch();

    const handoffUrl = await clerk.__internal_prepareBrowserOAuthHandoff('https://admin.example.com/after-oauth');
    expect(handoffUrl).toBe('https://admin.example.com/after-oauth');
    expect(seenUrls.some(u => u.pathname.includes('/device_binding/'))).toBe(false);
    expect(seenUrls.some(u => u.pathname.endsWith('/client') && u.searchParams.has(DEVICE_BINDING_QUERY_PARAM))).toBe(
      true,
    );
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(loc.replaceState).not.toHaveBeenCalled();
  });

  it('clears sticky ticketKeyCheck and isHandoff after settling so subsequent SPA requests and updates continue', async () => {
    setWindowUrl('https://app.example.com/#__clerk_key_ticket=ticket_clear_123');
    const fetchMock = vi.fn(() => Promise.resolve(makeJsonResponse({ response: {} })));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const fapiTicket = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const signerTicket = attachBrowserDeviceBinding(fapiTicket, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: vi.fn(),
    });
    signerTicket.onClientUpdate(
      makeClient({ id: 'client_ticket_clear', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    await signerTicket.pending;

    await fapiTicket.request({ method: 'POST', path: '/client/sign_ins', body: {} as any });
    expect(await signerTicket.loadExistingKey()).not.toBeNull();

    setWindowUrl('https://admin.example.com/callback?__clerk_key_oauth=invalid_receipt');
    let discoverCalls = 0;
    let clientRefreshCalls = 0;
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname.endsWith(DEVICE_BINDING_DISCOVER_PATH)) {
        discoverCalls++;
        return Promise.resolve(makeJsonResponse({ object: 'device_binding_discovery', action: 'unavailable' }));
      }
      if (url.pathname.endsWith('/client')) {
        clientRefreshCalls++;
        return Promise.resolve(
          makeJsonResponse({
            response: {
              object: 'client',
              id: 'client_after_handoff',
              sessions: [],
              sign_in: null,
              sign_up: null,
              last_active_session_id: null,
              created_at: Date.now(),
              updated_at: Date.now(),
            },
          }),
        );
      }
      return Promise.resolve(makeJsonResponse({ response: {} }));
    }) as unknown as typeof fetch;

    const navHandoff = vi.fn();
    const applyClient = vi.fn();
    const fapiHandoff = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signerHandoff = attachBrowserDeviceBinding(fapiHandoff, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navHandoff,
      applyClient,
    });
    await signerHandoff.pending;
    expect(navHandoff).not.toHaveBeenCalled();
    expect(discoverCalls).toBe(1);

    signerHandoff.onClientUpdate(
      makeClient({ id: 'client_after_handoff', deviceBinding: { key: 'none', frontend_api_key: false } }),
    );
    await signerHandoff.pending;
    expect(clientRefreshCalls).toBe(1);
    expect(applyClient).toHaveBeenCalledTimes(1);
  });

  it('strips orphan __clerk_key_oauth_state without suppressing auto-enrollment, expires failed tab state after TTL, and handles URLSearchParams without .size', async () => {
    const locOrphan = setWindowUrl(
      'https://admin.example.com/dashboard?keep=1&__clerk_key_oauth_state=orphan_abc#top',
      {
        keepState: true,
      },
    );
    const navOrphan = vi.fn();
    let discoverCount = 0;
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname.endsWith(DEVICE_BINDING_DISCOVER_PATH)) {
        discoverCount++;
        return Promise.resolve(
          makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'approve',
            approve_url: `https://${FRONTEND_API}/v1/client/device_binding/approve`,
          }),
        );
      }
      return Promise.resolve(makeJsonResponse({ response: {} }));
    }) as unknown as typeof fetch;

    const fapiOrphan = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signerOrphan = attachBrowserDeviceBinding(fapiOrphan, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navOrphan,
    });
    expect(locOrphan.locationObj.href).toBe('https://admin.example.com/dashboard?keep=1#top');
    await signerOrphan.ensureKey();
    signerOrphan.onClientUpdate(
      makeClient({ id: 'client_orphan', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    );
    await vi.waitFor(() => expect(navOrphan).toHaveBeenCalledTimes(1));
    expect(discoverCount).toBe(1);

    let nowMs = 1_797_292_800_000;
    const settled = await signerOrphan.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'failed_ttl_state_123456',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/home',
        clientId: 'client_failed_ttl',
        phase: 'failed',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    setWindowUrl('https://admin.example.com/home');
    const navTtl = vi.fn();
    const cWithinTtl = createBrowserDeviceEnrollmentController(fapiOrphan, signerOrphan, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: navTtl,
    });
    await cWithinTtl.onClientUpdate(
      makeClient({ id: 'client_failed_ttl', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    );
    expect(navTtl).not.toHaveBeenCalled();

    nowMs += 61_000;
    const cAfterTtl = createBrowserDeviceEnrollmentController(fapiOrphan, signerOrphan, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: navTtl,
    });
    await cAfterTtl.onClientUpdate(
      makeClient({ id: 'client_failed_ttl', deviceBinding: { key: 'unknown', frontend_api_key: true } }),
    );
    expect(navTtl).toHaveBeenCalledTimes(1);

    fakeSessionStorage.clear();
    setWindowUrl('https://admin.example.com/home');
    let failTicket = true;
    globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const params = new URLSearchParams(typeof init?.body === 'string' ? init.body : '');
      if (params.has('__clerk_key_state')) {
        return Promise.resolve(
          failTicket
            ? makeJsonResponse({ object: 'device_binding_discovery', action: 'unavailable' })
            : makeJsonResponse({
                object: 'device_binding_discovery',
                action: 'sponsor',
                sponsor_origin: 'https://app.example.com',
                ticket: 'retry_ticket_after_ttl',
              }),
        );
      }
      return Promise.resolve(
        makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'sponsor',
          sponsor_origin: 'https://app.example.com',
        }),
      );
    }) as unknown as typeof fetch;
    const navSpaRetry = vi.fn();
    const spaClient = makeClient({
      id: 'client_spa_retry',
      deviceBinding: { key: 'unknown', frontend_api_key: false },
    });
    const cSpa = createBrowserDeviceEnrollmentController(fapiOrphan, signerOrphan, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: navSpaRetry,
      getClient: () => spaClient,
    });
    await cSpa.onClientUpdate(spaClient);
    expect(navSpaRetry).not.toHaveBeenCalled();

    failTicket = false;
    nowMs += 60_000;
    await cSpa.onClientUpdate(spaClient);
    expect(navSpaRetry).not.toHaveBeenCalled();

    nowMs += 61_000;
    await cSpa.onClientUpdate(spaClient);
    expect(navSpaRetry).toHaveBeenCalledTimes(1);
    expect((navSpaRetry.mock.calls[0][0] as URL).href).toBe(
      'https://app.example.com/#__clerk_key_ticket=retry_ticket_after_ttl',
    );
    signerOrphan.handoffNavigating = false;

    const origSizeDesc = Object.getOwnPropertyDescriptor(URLSearchParams.prototype, 'size');
    Object.defineProperty(URLSearchParams.prototype, 'size', { get: () => undefined, configurable: true });
    try {
      fakeSessionStorage.clear();
      setWindowUrl('https://admin.example.com/callback?__clerk_key_oauth=valid_receipt_123');
      globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        const params = new URLSearchParams(typeof init?.body === 'string' ? init.body : '');
        const state = params.get('__clerk_key_state')!;
        return Promise.resolve(
          makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'approve',
            approve_url: `https://${FRONTEND_API}/v1/client/device_binding/approve?jkt=${encodeURIComponent(jkt)}&redirect_url=${encodeURIComponent('https://admin.example.com/callback')}&__clerk_key_state=${encodeURIComponent(state)}&__clerk_key_handoff=handoff_tok_123`,
          }),
        );
      }) as unknown as typeof fetch;
      const navLegacy = vi.fn();
      const cLegacy = createBrowserDeviceEnrollmentController(fapiOrphan, signerOrphan, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        navigate: navLegacy,
      });
      await cLegacy.start();
      expect(navLegacy).toHaveBeenCalledTimes(1);
    } finally {
      if (origSizeDesc) {
        Object.defineProperty(URLSearchParams.prototype, 'size', origSizeDesc);
      }
    }
  });

  it('recovers from an interrupted redeeming record once its bounded TTL expires (or when expiresAt is missing)', async () => {
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const signer = attachBrowserDeviceBinding(fapiClient, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    let nowMs = 1_797_292_800_000;

    globalThis.fetch = vi.fn(() => Promise.resolve(makeJsonResponse(APPROVE_ANSWER))) as unknown as typeof fetch;
    setWindowUrl('https://admin.example.com/home');
    const client = makeClient({
      id: 'client_redeeming_ttl',
      deviceBinding: { key: 'unknown', frontend_api_key: true },
    });

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'redeeming_state_123456',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/home',
        clientId: 'client_redeeming_ttl',
        phase: 'redeeming',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 30_000,
      }),
    );

    const nav = vi.fn();
    const controller = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: nav,
      getClient: () => client,
    });

    // Within bounded redeeming TTL: enrollment stays suppressed
    await controller.onClientUpdate(client);
    expect(nav).not.toHaveBeenCalled();

    // Past redeeming TTL: recovers and initiates enrollment
    nowMs += 31_000;
    await controller.onClientUpdate(client);
    expect(nav).toHaveBeenCalledTimes(1);

    // Missing expiresAt on a redeeming record is treated as expired/invalid and recovers immediately
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'redeeming_missing_exp',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/home',
        clientId: 'client_redeeming_missing',
        phase: 'redeeming',
        createdAt: nowMs - 1_000,
      }),
    );
    const navMissing = vi.fn();
    const clientMissing = makeClient({
      id: 'client_redeeming_missing',
      deviceBinding: { key: 'unknown', frontend_api_key: true },
    });
    const controllerMissing = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: navMissing,
      getClient: () => clientMissing,
    });
    await controllerMissing.onClientUpdate(clientMissing);
    expect(navMissing).toHaveBeenCalledTimes(1);
  });

  it('backs off exponentially across consecutive enrollment failures, stops after 3 failures, and resets on success', async () => {
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const signer = attachBrowserDeviceBinding(fapiClient, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    let nowMs = 1_797_292_800_000;

    setWindowUrl('https://admin.example.com/home');
    let ticketAttempts = 0;
    globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      const params = new URLSearchParams(typeof init?.body === 'string' ? init.body : '');
      if (params.has('__clerk_key_state')) {
        ticketAttempts++;
        return Promise.resolve(makeJsonResponse({ object: 'device_binding_discovery', action: 'unavailable' }));
      }
      return Promise.resolve(
        makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'sponsor',
          sponsor_origin: 'https://app.example.com',
        }),
      );
    }) as unknown as typeof fetch;

    const client = makeClient({ id: 'client_backoff', deviceBinding: { key: 'unknown', frontend_api_key: false } });
    const nav = vi.fn();
    const makeController = () =>
      createBrowserDeviceEnrollmentController(fapiClient, signer, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        now: () => nowMs,
        navigate: nav,
        getClient: () => client,
      });

    const controller = makeController();

    // Failure 1 -> 120s backoff
    await controller.onClientUpdate(client);
    expect(ticketAttempts).toBe(1);
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!)).toMatchObject({
      phase: 'failed',
      failures: 1,
      expiresAt: nowMs + 120_000,
    });

    // Still suppressed at +119s
    nowMs += 119_000;
    await controller.onClientUpdate(client);
    expect(ticketAttempts).toBe(1);

    // Failure 2 at +121s -> 240s backoff
    nowMs += 2_000;
    await controller.onClientUpdate(client);
    expect(ticketAttempts).toBe(2);
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!)).toMatchObject({
      phase: 'failed',
      failures: 2,
      expiresAt: nowMs + 240_000,
    });

    // Still suppressed at +239s
    nowMs += 239_000;
    await controller.onClientUpdate(client);
    expect(ticketAttempts).toBe(2);

    // Failure 3 at +241s -> stops auto-enrolling even after long waits and reloads
    nowMs += 2_000;
    await controller.onClientUpdate(client);
    expect(ticketAttempts).toBe(3);
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!)).toMatchObject({
      phase: 'failed',
      failures: 3,
    });

    // Even 10 minutes later (both same controller and fresh controller after reload), no more attempts
    nowMs += 600_000;
    await controller.onClientUpdate(client);
    await makeController().onClientUpdate(client);
    expect(ticketAttempts).toBe(3);
    expect(nav).not.toHaveBeenCalled();

    // Successful enrollment resets consecutive failures
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'state_reset_after_ok',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/home',
        clientId: 'client_backoff',
        phase: 'awaiting_sponsor',
        failures: 2,
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    setWindowUrl('https://admin.example.com/#__clerk_key_state=state_reset_after_ok&__clerk_key_code=valid_code_123');
    globalThis.fetch = vi.fn(() =>
      Promise.resolve(
        makeJsonResponse({
          object: 'device_binding_key',
          jkt,
          origin: 'https://admin.example.com',
          enrolled: true,
        }),
      ),
    ) as unknown as typeof fetch;

    const controllerSuccess = makeController();
    await controllerSuccess.start();
    const completedState = JSON.parse(fakeSessionStorage.getItem(storageKey)!);
    expect(completedState.phase).toBe('completed');
    expect(completedState.failures).toBeUndefined();
  });

  it('aborts a slow /keys redemption when Clerk.load times out so it never navigates after ready', async () => {
    vi.useFakeTimers();
    try {
      Client.clearInstance();
      (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
      const preFapi = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => undefined,
      });
      const preSigner = attachBrowserDeviceBinding(preFapi, { frontendApi: FRONTEND_API, isEnabled: () => true });
      const preSettled = await preSigner.ensureKey();
      if (preSettled.status !== 'ready') {
        throw new Error('expected key');
      }
      const jkt = await computeBrowserDeviceKeyJkt(preSettled.key.publicJwk);
      const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
      const nowMs = Date.now();
      fakeSessionStorage.setItem(
        storageKey,
        JSON.stringify({
          state: 'slow_keys_state_1234',
          origin: 'https://admin.example.com',
          jkt,
          returnUrl: 'https://admin.example.com/dashboard?from=return',
          clientId: 'client_slow_keys',
          phase: 'awaiting_sponsor',
          createdAt: nowMs - 1_000,
          expiresAt: nowMs + 60_000,
        }),
      );
      const loc = setWindowUrl(
        'https://admin.example.com/#__clerk_key_state=slow_keys_state_1234&__clerk_key_code=slow_keys_code_5678',
      );
      const replaceSpy = vi.fn();
      Object.assign(loc.locationObj, { replace: replaceSpy });

      const envPayload = {
        object: 'environment',
        id: 'env_slow_keys',
        auth_config: { object: 'auth_config', single_session_mode: true },
        display_config: {
          object: 'display_config',
          id: 'disp_slow_keys',
          instance_environment_type: 'production',
          application_name: 'Test',
          home_url: 'https://admin.example.com',
          sign_in_url: 'https://admin.example.com/sign-in',
          sign_up_url: 'https://admin.example.com/sign-up',
        },
        user_settings: { object: 'user_settings', attributes: {}, social: {}, actions: {}, sign_in: {}, sign_up: {} },
        organization_settings: { object: 'organization_settings', enabled: false },
        web_device_binding: 'enforce',
      };

      let keysSignal: AbortSignal | null | undefined;
      let resolveSlowKeys!: (resp: Response) => void;
      const keysStarted = new Promise<void>(resolve => {
        globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
          const url = toUrl(input);
          if (url.pathname.endsWith('/environment')) {
            return Promise.resolve(makeJsonResponse(envPayload));
          }
          if (url.pathname.endsWith('/client/device_binding/keys')) {
            keysSignal = init?.signal;
            resolve();
            return new Promise<Response>(done => {
              resolveSlowKeys = done;
            });
          }
          return Promise.resolve(
            makeJsonResponse({
              response: {
                object: 'client',
                id: 'client_slow_keys',
                sessions: [
                  {
                    object: 'session',
                    id: 'sess_slow_keys',
                    status: 'active',
                    expire_at: nowMs + 60_000,
                    abandon_at: nowMs + 120_000,
                    last_active_at: nowMs,
                    updated_at: nowMs,
                    created_at: nowMs,
                    user: { id: 'user_1' },
                  },
                ],
                sign_in: null,
                sign_up: null,
                last_active_session_id: 'sess_slow_keys',
                device_binding: { key: 'unknown', frontend_api_key: false },
                created_at: nowMs,
                updated_at: nowMs,
              },
            }),
          );
        }) as unknown as typeof fetch;
      });

      const clerk = new Clerk(PUBLISHABLE_KEY);
      const loadPromise = clerk.load({ ui: {} });
      await keysStarted;
      expect(keysSignal?.aborted).toBe(false);

      await vi.advanceTimersByTimeAsync(5_000);
      await loadPromise;
      expect(clerk.status).toBe('ready');
      expect(keysSignal?.aborted).toBe(true);

      // Even if the slow /keys response resolves late, it must not call location.replace()
      resolveSlowKeys(
        makeJsonResponse({
          object: 'device_binding_key',
          jkt,
          origin: 'https://admin.example.com',
          enrolled: true,
        }),
      );
      await Promise.resolve();
      await Promise.resolve();
      expect(replaceSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears callbackHref after callback completion so subsequent onClientUpdate classification/enrollment runs while cleanupFailed stays blocked', async () => {
    setWindowUrl('https://app.example.com/#__clerk_key_ticket=orphan_ticket_done');
    const navigate = vi.fn();
    const applyClient = vi.fn();
    const seenPaths: string[] = [];
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = toUrl(input);
      seenPaths.push(url.pathname);
      if (url.pathname.endsWith('/client')) {
        return Promise.resolve(
          makeJsonResponse({
            response: {
              object: 'client',
              id: 'client_after_cb',
              sessions: [{ id: 'sess_1', status: 'active' }],
              device_binding: { key: 'enrolled', frontend_api_key: false },
            },
          }),
        );
      }
      return Promise.resolve(makeJsonResponse(APPROVE_ANSWER));
    }) as unknown as typeof fetch;

    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    const signer = attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate,
      applyClient,
    });

    // First update finishes the orphan ticket callback (no key on this origin) and clears callbackHref
    signer.onClientUpdate(
      makeClient({ id: 'client_after_cb', deviceBinding: { key: 'unknown', frontend_api_key: false } }),
    );
    await signer.pending;
    await flushMicrotasks();

    // Subsequent onClientUpdate with key='none' must now classify instead of being permanently blocked
    signer.onClientUpdate(
      makeClient({ id: 'client_after_cb', deviceBinding: { key: 'none', frontend_api_key: false } }),
    );
    await signer.pending;
    await vi.waitFor(() => expect(applyClient).toHaveBeenCalledTimes(1));
    expect(seenPaths).toContain('/v1/client');

    // When cleanupFailed is true, subsequent onClientUpdate remains blocked
    const applyBlocked = vi.fn();
    const navBlocked = vi.fn();
    const signerBlocked = attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navBlocked,
      applyClient: applyBlocked,
      cleanupFailed: true,
    });
    signerBlocked.onClientUpdate(
      makeClient({ id: 'client_cleanup_failed', deviceBinding: { key: 'none', frontend_api_key: false } }),
    );
    await flushMicrotasks();
    expect(applyBlocked).not.toHaveBeenCalled();
    expect(navBlocked).not.toHaveBeenCalled();
  });

  it('aborts /keys redemption in settleClient when the parent /client request aborts or exceeds KEY_LIMIT_MS so late responses never navigate', async () => {
    // Part 1: parent AbortSignal aborts while /keys is in flight during GET /client 401 recovery
    const preFapi = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const preSigner = attachBrowserDeviceBinding(preFapi, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const preSettled = await preSigner.ensureKey();
    if (preSettled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(preSettled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    const nowMs = Date.now();
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'settle_abort_state_1',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/dashboard?from=settle',
        clientId: 'client_settle_abort',
        phase: 'awaiting_sponsor',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    setWindowUrl('https://admin.example.com/#__clerk_key_state=settle_abort_state_1&__clerk_key_code=settle_code_1');

    let keysSignal: AbortSignal | null | undefined;
    let resolveKeys!: (resp: Response) => void;
    const keysStarted = new Promise<void>(resolve => {
      globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = toUrl(input);
        if (url.pathname.endsWith('/client/device_binding/keys')) {
          keysSignal = init?.signal;
          resolve();
          return new Promise<Response>(done => {
            resolveKeys = done;
          });
        }
        return Promise.resolve(makeJsonResponse({ errors: [{ code: 'device_binding_credential_invalid' }] }, 401));
      }) as unknown as typeof fetch;
    });

    const navAbort = vi.fn();
    const fapiAbort = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    attachBrowserDeviceBinding(fapiAbort, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navAbort,
    });

    const parentAc = new AbortController();
    const reqPromise = fapiAbort
      .request({ method: 'GET', path: '/client', signal: parentAc.signal }, { fetchMaxTries: 1 })
      .catch(() => null);
    await keysStarted;
    expect(keysSignal?.aborted).toBe(false);

    parentAc.abort();
    expect(keysSignal?.aborted).toBe(true);

    // Late resolution after parent abort must NOT navigate
    resolveKeys(
      makeJsonResponse({
        object: 'device_binding_key',
        jkt,
        origin: 'https://admin.example.com',
        enrolled: true,
      }),
    );
    await reqPromise;
    await flushMicrotasks();
    expect(navAbort).not.toHaveBeenCalled();

    // Part 2: KEY_LIMIT_MS (5s) timeout in settleClient when parent signal does not abort
    vi.useFakeTimers();
    try {
      const tNow = Date.now();
      fakeSessionStorage.setItem(
        storageKey,
        JSON.stringify({
          state: 'settle_timeout_state_2',
          origin: 'https://admin.example.com',
          jkt,
          returnUrl: 'https://admin.example.com/dashboard?from=timeout',
          clientId: 'client_settle_timeout',
          phase: 'awaiting_sponsor',
          createdAt: tNow - 1_000,
          expiresAt: tNow + 60_000,
        }),
      );
      setWindowUrl(
        'https://admin.example.com/#__clerk_key_state=settle_timeout_state_2&__clerk_key_code=settle_code_2',
      );

      let timeoutKeysSignal: AbortSignal | null | undefined;
      let resolveTimeoutKeys!: (resp: Response) => void;
      const timeoutKeysStarted = new Promise<void>(resolve => {
        globalThis.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
          const url = toUrl(input);
          if (url.pathname.endsWith('/client/device_binding/keys')) {
            timeoutKeysSignal = init?.signal;
            resolve();
            return new Promise<Response>(done => {
              resolveTimeoutKeys = done;
            });
          }
          return Promise.resolve(makeJsonResponse({ errors: [{ code: 'device_binding_credential_invalid' }] }, 401));
        }) as unknown as typeof fetch;
      });

      const navTimeout = vi.fn();
      const fapiTimeout = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => undefined,
      });
      attachBrowserDeviceBinding(fapiTimeout, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        navigate: navTimeout,
      });

      const timeoutReqPromise = fapiTimeout
        .request({ method: 'GET', path: '/client' }, { fetchMaxTries: 1 })
        .catch(() => null);
      await timeoutKeysStarted;
      expect(timeoutKeysSignal?.aborted).toBe(false);

      await vi.advanceTimersByTimeAsync(5_000);
      await timeoutReqPromise;
      expect(timeoutKeysSignal?.aborted).toBe(true);

      resolveTimeoutKeys(
        makeJsonResponse({
          object: 'device_binding_key',
          jkt,
          origin: 'https://admin.example.com',
          enrolled: true,
        }),
      );
      await Promise.resolve();
      await Promise.resolve();
      expect(navTimeout).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('re-attempts enrollment on key=unknown in the same SPA session after a failed callback cooldown expires', async () => {
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const signer = attachBrowserDeviceBinding(fapiClient, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    let nowMs = 1_797_292_800_000;

    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'failed_cb_state_1234',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/settings',
        clientId: 'client_cb_retry',
        phase: 'awaiting_approval',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    setWindowUrl(
      'https://admin.example.com/settings?__clerk_key_state=failed_cb_state_1234&__clerk_key_error=unproven',
    );

    const navigate = vi.fn();
    globalThis.fetch = vi.fn(() => Promise.resolve(makeJsonResponse(APPROVE_ANSWER))) as unknown as typeof fetch;
    const client = makeClient({ id: 'client_cb_retry', deviceBinding: { key: 'unknown', frontend_api_key: true } });
    const controller = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => client,
    });

    await controller.start();
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!)).toMatchObject({
      phase: 'failed',
      failures: 1,
      expiresAt: nowMs + 120_000,
    });
    expect(navigate).not.toHaveBeenCalled();

    // Still suppressed during 120s cooldown
    nowMs += 60_000;
    await controller.onClientUpdate(client);
    expect(navigate).not.toHaveBeenCalled();

    // After 120s cooldown expires, same SPA controller re-attempts enrollment
    nowMs += 61_000;
    await controller.onClientUpdate(client);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!)).toMatchObject({
      phase: 'awaiting_approval',
      failures: 1,
    });
  });

  it.each(['awaiting_approval', 'redeeming'] as const)(
    'exhausts the tab and stops further redirects after 3 expired %s attempts',
    async interruptedPhase => {
      const fapiClient = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => undefined,
      });
      const signer = attachBrowserDeviceBinding(fapiClient, { frontendApi: FRONTEND_API, isEnabled: () => true });
      const settled = await signer.ensureKey();
      if (settled.status !== 'ready') {
        throw new Error('expected key');
      }
      const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
      const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
      let nowMs = 1_797_292_800_000;

      setWindowUrl('https://admin.example.com/home');
      globalThis.fetch = vi.fn(() => Promise.resolve(makeJsonResponse(APPROVE_ANSWER))) as unknown as typeof fetch;
      const client = makeClient({
        id: `client_exhaust_${interruptedPhase}`,
        deviceBinding: { key: 'unknown', frontend_api_key: true },
      });
      const navigate = vi.fn();

      // Simulate 3 interrupted/expired attempts (failures: undefined -> 1 -> 2 -> 3 exhausted)
      for (let attempt = 1; attempt <= 3; attempt++) {
        fakeSessionStorage.setItem(
          storageKey,
          JSON.stringify({
            state: `interrupted_state_${attempt}`,
            origin: 'https://admin.example.com',
            jkt,
            returnUrl: 'https://admin.example.com/home',
            clientId: client.id,
            phase: interruptedPhase,
            ...(attempt > 1 ? { failures: attempt - 1 } : {}),
            createdAt: nowMs - 150_000,
            expiresAt: nowMs - 1_000,
          }),
        );
        signer.handoffNavigating = false;
        const controller = createBrowserDeviceEnrollmentController(fapiClient, signer, {
          frontendApi: FRONTEND_API,
          isEnabled: () => true,
          now: () => nowMs,
          navigate,
          getClient: () => client,
        });
        await controller.onClientUpdate(client);
      }

      // Attempts 1 and 2 retried (carrying failures: 1 and 2); attempt 3 hit the cap (3) and stopped!
      expect(navigate).toHaveBeenCalledTimes(2);
      expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!)).toMatchObject({
        phase: 'failed',
        failures: 3,
      });

      // Even much later in a fresh controller, it stays exhausted
      nowMs += 600_000;
      signer.handoffNavigating = false;
      const controllerAfter = createBrowserDeviceEnrollmentController(fapiClient, signer, {
        frontendApi: FRONTEND_API,
        isEnabled: () => true,
        now: () => nowMs,
        navigate,
        getClient: () => client,
      });
      await controllerAfter.onClientUpdate(client);
      expect(navigate).toHaveBeenCalledTimes(2);
    },
  );

  it('preserves and increments failure history when rediscovery fails with 503 instead of erasing storage first', async () => {
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const signer = attachBrowserDeviceBinding(fapiClient, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const settled = await signer.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    let nowMs = 1_797_292_800_000;

    setWindowUrl('https://admin.example.com/home');
    const client = makeClient({
      id: 'client_rediscover_503',
      deviceBinding: { key: 'unknown', frontend_api_key: true },
    });
    const navigate = vi.fn();

    // Seed expired failed state with failures: 1
    fakeSessionStorage.setItem(
      storageKey,
      JSON.stringify({
        state: 'expired_fail_503_state',
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/home',
        clientId: client.id,
        phase: 'failed',
        failures: 1,
        createdAt: nowMs - 200_000,
        expiresAt: nowMs - 1_000,
      }),
    );

    // Discovery fails with 503 -> must preserve storage and record failures: 2 (240s backoff)
    let discoverCalls = 0;
    globalThis.fetch = vi.fn(() => {
      discoverCalls++;
      return Promise.resolve(makeJsonResponse({ errors: [{ code: 'internal_error' }] }, 503));
    }) as unknown as typeof fetch;

    const c1 = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => client,
    });
    await c1.onClientUpdate(client);
    expect(discoverCalls).toBe(1);
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!)).toMatchObject({
      phase: 'failed',
      failures: 2,
      expiresAt: nowMs + 240_000,
    });

    // After 240s, another 503 increments to failures: 3 and exhausts further retries
    nowMs += 241_000;
    const c2 = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => client,
    });
    await c2.onClientUpdate(client);
    expect(discoverCalls).toBe(2);
    expect(JSON.parse(fakeSessionStorage.getItem(storageKey)!)).toMatchObject({
      phase: 'failed',
      failures: 3,
    });

    // Even after 10 minutes with healthy discovery, exhausted tab does not call discover or navigate
    nowMs += 600_000;
    globalThis.fetch = vi.fn(() => {
      discoverCalls++;
      return Promise.resolve(makeJsonResponse(APPROVE_ANSWER));
    }) as unknown as typeof fetch;
    const c3 = createBrowserDeviceEnrollmentController(fapiClient, signer, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate,
      getClient: () => client,
    });
    await c3.onClientUpdate(client);
    expect(discoverCalls).toBe(2);
    expect(navigate).not.toHaveBeenCalled();
  });
});
