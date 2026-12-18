import { createHmac } from 'node:crypto';

import { logger } from '@clerk/shared/logger';
import type { ClientJSON, ClientResource, EnvironmentJSON } from '@clerk/shared/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { debugLogger } from '@/utils/debug';

import { getCookieSuffix } from '../auth/cookieSuffix';
import { SessionCookiePoller } from '../auth/SessionCookiePoller';
import {
  __internal_resetBrowserDeviceBindingStorage,
  attachBrowserDeviceBinding,
  DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX,
  DEVICE_BINDING_NONCE_STORAGE_PREFIX,
  DEVICE_BINDING_NONE_QUERY_PARAM,
  DEVICE_BINDING_QUERY_PARAM,
} from '../browserDeviceBinding';
import {
  computeBrowserDeviceKeyJkt,
  DEVICE_BINDING_DISCOVER_PATH,
  DEVICE_BINDING_KEYS_PATH,
  DEVICE_BINDING_RESET_PATH,
} from '../browserDeviceEnrollment';
import { Clerk } from '../clerk';
import { eventBus, events } from '../events';
import { createFapiClient } from '../fapiClient';
import { Client } from '../resources/Client';
import { Environment } from '../resources/Environment';

declare const jsdom: { reconfigure: (options: { url: string }) => void };

const FRONTEND_API = 'clerk.example.com';
const PUBLISHABLE_KEY = 'pk_live_Y2xlcmsuZXhhbXBsZS5jb20k';
const APPROVE = {
  action: 'approve',
  approve_url: `https://${FRONTEND_API}/v1/client/device_binding/approve`,
};
const NONCE_SECRET = 'test-edge-device-binding-nonce-secret-32-bytes-minimum';
const NONCE_SECRET_PREV = 'prev-edge-device-binding-nonce-secret-32-bytes-minimum';

function base64UrlEncode(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(str)) {
    return null;
  }
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return new Uint8Array(Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64'));
}

// Mirrors workers/session-minter/src/web-device-binding.ts signDeviceBindingNonce (41 bytes -> 55 chars)
function signEdgeNonce(secret: string, unixSeconds: number): string {
  const bytes = new Uint8Array(41);
  bytes[0] = 0x01;
  new DataView(bytes.buffer).setBigUint64(1, BigInt(unixSeconds), false);
  const mac = createHmac('sha256', Buffer.from(secret, 'utf8')).update(bytes.subarray(0, 9)).digest();
  bytes.set(mac, 9);
  return base64UrlEncode(bytes);
}

// Mirrors workers/session-minter/src/web-device-binding.ts verifyDeviceBindingNonce (-10s <= age <= 120s)
function verifyEdgeNonce(nonce: string, secrets: string[], nowMs: number): { valid: boolean; ageSec?: number } {
  if (nonce.length !== 55) {
    return { valid: false };
  }
  const bytes = base64UrlDecode(nonce);
  if (!bytes || bytes.length !== 41 || bytes[0] !== 0x01) {
    return { valid: false };
  }
  const prefix = bytes.subarray(0, 9);
  const providedMac = bytes.subarray(9, 41);
  const matched = secrets.some(secret => {
    const expected = createHmac('sha256', Buffer.from(secret, 'utf8')).update(prefix).digest();
    return Buffer.compare(expected, providedMac) === 0;
  });
  if (!matched) {
    return { valid: false };
  }
  const issuedAt = Number(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getBigUint64(1, false));
  const ageSec = Math.floor(nowMs / 1000) - issuedAt;
  return { valid: ageSec >= -10 && ageSec <= 120, ageSec };
}

async function verifyEs384Proof(proof: string) {
  const parts = proof.split('.');
  expect(parts).toHaveLength(3);
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  expect(header.typ).toBe('dpop+jwt');
  expect(header.alg).toBe('ES384');
  expect(header.jwk?.kty).toBe('EC');
  expect(header.jwk?.crv).toBe('P-384');
  expect(header.jwk?.d).toBeUndefined();
  const key = await crypto.subtle.importKey('jwk', header.jwk, { name: 'ECDSA', namedCurve: 'P-384' }, false, [
    'verify',
  ]);
  const sig = base64UrlDecode(parts[2])!;
  const verified = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-384' },
    key,
    sig,
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  expect(verified).toBe(true);
  const jkt = await computeBrowserDeviceKeyJkt(header.jwk);
  return { header, payload, jkt };
}

function createFakeIndexedDB(options: { failOpen?: boolean } = {}) {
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
        if (options.failOpen) {
          request.error = new DOMException('IndexedDB blocked', 'SecurityError');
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
  return { factory, databases };
}

function createFakeStorage(options: { failGet?: boolean; failSet?: boolean; failRemove?: boolean } = {}): Storage {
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
      if (options.failRemove) {
        throw new DOMException('Blocked', 'SecurityError');
      }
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

function toUrl(input: RequestInfo | URL): URL {
  if (input instanceof URL) {
    return new URL(input.href);
  }
  return new URL(typeof input === 'string' ? input : input.url);
}

function makeJsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  const res = {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    headers: new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }),
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    clone: () => makeJsonResponse(body, status, headers),
  };
  return res as unknown as Response;
}

function makeErrorResponse(code: string, status = 401, meta?: Record<string, unknown>): Response {
  return makeJsonResponse(
    {
      errors: [
        {
          message: code,
          long_message: code,
          code,
          ...(meta ? { meta } : {}),
        },
      ],
    },
    status,
  );
}

function makeEnvPayload(mode: 'off' | 'observe' | 'enforce' = 'enforce'): EnvironmentJSON {
  return {
    object: 'environment',
    id: 'env_1',
    auth_config: { object: 'auth_config', single_session_mode: false },
    display_config: {
      object: 'display_config',
      id: 'display_1',
      instance_environment_type: 'production',
      application_name: 'Test',
      theme: {},
      preferred_sign_in_strategy: 'password',
      logo_image_url: '',
      favicon_image_url: '',
      home_url: 'https://app.example.com',
      sign_in_url: 'https://app.example.com/sign-in',
      sign_up_url: 'https://app.example.com/sign-up',
      user_profile_url: 'https://app.example.com/user',
      after_sign_in_url: 'https://app.example.com',
      after_sign_up_url: 'https://app.example.com',
      after_sign_out_one_url: 'https://app.example.com',
      after_sign_out_all_url: 'https://app.example.com',
      after_switch_session_url: 'https://app.example.com',
      organization_profile_url: 'https://app.example.com/org',
      create_organization_url: 'https://app.example.com/create-org',
      after_create_organization_url: 'https://app.example.com',
      after_leave_organization_url: 'https://app.example.com',
      waitlist_url: 'https://app.example.com/waitlist',
      branded: false,
      captcha_public_key: null,
      captcha_widget_type: null,
      captcha_provider: null,
      captcha_heartbeat: false,
      google_one_tap_client_id: null,
      show_devmode_warning: false,
      terms_url: null,
      privacy_policy_url: null,
      help_url: null,
      support_email: null,
      clerk_js_version: '6',
    },
    user_settings: {
      attributes: {},
      sign_in: { second_factor: { required: false } },
      sign_up: { captcha_enabled: false, custom_action_required: false, progressive: true, mode: 'public' },
      restrictions: {},
      username_settings: {},
      actions: {},
      attack_protection: {},
      passkey_settings: {},
      social: {},
      saml: { enabled: false },
      enterprise_sso: { enabled: false },
      password_settings: {},
    },
    organization_settings: { enabled: false, max_allowed_memberships: 5, actions: {}, domains: {} },
    fraud_settings: { object: 'fraud_settings', native: { device_attestation_mode: 'disabled' } },
    commerce_settings: { billing: { user: { enabled: false }, organization: { enabled: false } } },
    maintenance_mode: false,
    native_device_binding: 'off',
    web_device_binding: mode,
  } as unknown as EnvironmentJSON;
}

function makeClientPayload(options: {
  id?: string;
  sessionIds?: string[];
  deviceBinding?: { key: 'enrolled' | 'unknown' | 'none'; frontend_api_key: boolean } | null;
}): ClientJSON {
  const sessionIds = options.sessionIds ?? ['sess_1'];
  const sessions = sessionIds.map(sid => ({
    object: 'session',
    id: sid,
    status: 'active',
    expire_at: Date.now() + 3_600_000,
    abandon_at: Date.now() + 86_400_000,
    last_active_at: Date.now(),
    last_active_organization_id: null,
    actor: null,
    user: {
      object: 'user',
      id: 'user_1',
      first_name: 'Test',
      last_name: 'User',
      email_addresses: [],
      phone_numbers: [],
      web3_wallets: [],
      passkeys: [],
      external_accounts: [],
      saml_accounts: [],
      enterprise_accounts: [],
      organization_memberships: [],
    },
    public_user_data: {
      first_name: 'Test',
      last_name: 'User',
      image_url: '',
      has_image: false,
      identifier: 'test@example.com',
      user_id: 'user_1',
    },
    last_active_token: {
      object: 'token',
      jwt: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzEiLCJzaWQiOiJzZXNzXzEiLCJleHAiOjE5OTk5OTk5OTl9.sig',
    },
    created_at: Date.now() - 10_000,
    updated_at: Date.now(),
  }));

  return {
    object: 'client',
    id: options.id ?? 'client_1',
    sessions,
    sign_in: null,
    sign_up: null,
    last_active_session_id: sessionIds[0] ?? null,
    created_at: Date.now() - 10_000,
    updated_at: Date.now(),
    ...(options.deviceBinding ? { device_binding: options.deviceBinding } : {}),
  } as unknown as ClientJSON;
}

function setWindowUrl(href: string, initialState: unknown = { page: 'app' }) {
  const parsed = new URL(href);
  jsdom.reconfigure({ url: parsed.origin });
  let state = initialState;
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
    assign: vi.fn(),
    replace: vi.fn(),
    reload: vi.fn(),
    toString() {
      return this.href;
    },
  };
  const replaceState = vi.fn((nextState: unknown, _title: string, nextUrl?: string | URL | null) => {
    state = nextState;
    if (nextUrl != null) {
      const resolved = new URL(String(nextUrl), locationObj.href);
      locationObj.href = resolved.href;
      locationObj.origin = resolved.origin;
      locationObj.protocol = resolved.protocol;
      locationObj.host = resolved.host;
      locationObj.hostname = resolved.hostname;
      locationObj.port = resolved.port;
      locationObj.pathname = resolved.pathname;
      locationObj.search = resolved.search;
      locationObj.hash = resolved.hash;
    }
  });
  const pushState = vi.fn();
  Object.defineProperty(window, 'location', { value: locationObj, configurable: true, writable: true });
  Object.defineProperty(window, 'history', {
    value: {
      get state() {
        return state;
      },
      replaceState,
      pushState,
    },
    configurable: true,
    writable: true,
  });
  return { locationObj, replaceState, pushState, getState: () => state };
}

function clearAllCookies() {
  for (const part of document.cookie.split(';')) {
    const name = part.split('=', 1)[0]?.trim();
    if (name) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  }
}

function assertSimpleCorsFetch(url: URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  expect(headers.has('authorization')).toBe(false);
  expect(headers.has('dpop')).toBe(false);
  const ct = headers.get('content-type');
  if (ct) {
    expect(ct).toBe('application/x-www-form-urlencoded');
  }
  for (const key of headers.keys()) {
    expect(['content-type', 'accept', 'accept-language', 'content-language']).toContain(key.toLowerCase());
  }
  expect(init?.credentials).toBe('include');
  expect(url.searchParams.has(DEVICE_BINDING_QUERY_PARAM)).toBe(true);
}

describe('browserDeviceRecovery (BR-JS-4)', () => {
  const originalFetch = globalThis.fetch;
  const originalIdb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const originalSessionStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const originalLocation = Object.getOwnPropertyDescriptor(window, 'location');
  const originalHistory = Object.getOwnPropertyDescriptor(window, 'history');
  const originalCookie = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');

  let fakeIdb: ReturnType<typeof createFakeIndexedDB>;
  let fakeLocalStorage: Storage;
  let fakeSessionStorage: Storage;

  beforeEach(() => {
    __internal_resetBrowserDeviceBindingStorage();
    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
    fakeIdb = createFakeIndexedDB();
    fakeLocalStorage = createFakeStorage();
    fakeSessionStorage = createFakeStorage();
    Object.defineProperty(globalThis, 'indexedDB', { value: fakeIdb.factory, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: fakeLocalStorage, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: fakeSessionStorage,
      configurable: true,
      writable: true,
    });
    if (originalCookie) {
      Object.defineProperty(Document.prototype, 'cookie', originalCookie);
    }
    clearAllCookies();
    setWindowUrl('https://app.example.com/dashboard?view=1#sec');
    vi.spyOn(SessionCookiePoller.prototype, 'startPollingForSessionToken').mockImplementation(() => {});
    vi.spyOn(window, 'addEventListener');
  });

  afterEach(() => {
    vi.mocked(window.addEventListener).mock.calls.forEach(([type, listener]) =>
      window.removeEventListener(type, listener),
    );
    Object.values(events).forEach(event => eventBus.off(event));
    globalThis.fetch = originalFetch;
    if (originalIdb) {
      Object.defineProperty(globalThis, 'indexedDB', originalIdb);
    }
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    }
    if (originalSessionStorage) {
      Object.defineProperty(globalThis, 'sessionStorage', originalSessionStorage);
    }
    if (originalLocation) {
      Object.defineProperty(window, 'location', originalLocation);
    }
    if (originalHistory) {
      Object.defineProperty(window, 'history', originalHistory);
    }
    if (originalCookie) {
      Object.defineProperty(Document.prototype, 'cookie', originalCookie);
    }
    vi.restoreAllMocks();
    __internal_resetBrowserDeviceBindingStorage();
    Client.clearInstance();
    (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
  });

  it('verifies 200 proactive nonce and 401 edge challenge nonce interoperability, rotation, and bounded retries', async () => {
    let nowMs = 1_797_292_800_000;
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_1',
    });
    attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
    });

    const nonceKey = `${DEVICE_BINDING_NONCE_STORAGE_PREFIX}${FRONTEND_API}`;
    const proactiveNonce = signEdgeNonce(NONCE_SECRET_PREV, Math.floor(nowMs / 1000));
    expect(proactiveNonce).toHaveLength(55);

    const seenJtis = new Set<string>();
    let step = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      assertSimpleCorsFetch(url, init);
      const proof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!;
      const { payload } = await verifyEs384Proof(proof);
      expect(seenJtis.has(payload.jti)).toBe(false);
      seenJtis.add(payload.jti);
      expect(payload.htm).toBe('POST');
      expect(payload.htu).toBe('https://clerk.example.com/v1/client/sessions/sess_1/tokens');

      step += 1;
      if (step === 1) {
        // 200 OK carrying proactive nonce (signed with previous secret)
        expect(payload.nonce).toBeUndefined();
        return makeJsonResponse({ object: 'token', jwt: 'jwt_1', device_binding_nonce: proactiveNonce });
      }
      if (step === 2) {
        // Proof carries proactive nonce; verify with current+prev secrets
        const check = verifyEdgeNonce(payload.nonce, [NONCE_SECRET, NONCE_SECRET_PREV], nowMs);
        expect(check.valid).toBe(true);
        return makeJsonResponse({ object: 'token', jwt: 'jwt_2' });
      }
      if (step === 3) {
        // 121s later: old nonce expired -> edge returns 401 device_binding_nonce_required with fresh nonce
        const check = verifyEdgeNonce(payload.nonce, [NONCE_SECRET, NONCE_SECRET_PREV], nowMs);
        expect(check.valid).toBe(false);
        expect(check.ageSec).toBe(121);
        const freshNonce = signEdgeNonce(NONCE_SECRET, Math.floor(nowMs / 1000));
        return makeErrorResponse('device_binding_nonce_required', 401, { nonce: freshNonce });
      }
      // Step 4: retry carries the fresh nonce from 401 meta.nonce
      const check = verifyEdgeNonce(payload.nonce, [NONCE_SECRET, NONCE_SECRET_PREV], nowMs);
      expect(check.valid).toBe(true);
      expect(check.ageSec).toBe(0);
      return makeJsonResponse({ object: 'token', jwt: 'jwt_3' });
    }) as unknown as typeof fetch;

    const r1 = await fapiClient.request({ method: 'POST', path: '/client/sessions/sess_1/tokens', body: {} });
    expect(r1.status).toBe(200);
    expect(fakeLocalStorage.getItem(nonceKey)).toBe(proactiveNonce);

    nowMs += 60_000;
    const r2 = await fapiClient.request({ method: 'POST', path: '/client/sessions/sess_1/tokens', body: {} });
    expect(r2.status).toBe(200);

    nowMs += 61_000; // total age 121s > 120s
    const r3 = await fapiClient.request({ method: 'POST', path: '/client/sessions/sess_1/tokens', body: {} });
    expect(r3.status).toBe(200);
    expect((r3.payload as unknown as { jwt: string }).jwt).toBe('jwt_3');
    expect(seenJtis.size).toBe(4);
    expect(verifyEdgeNonce(fakeLocalStorage.getItem(nonceKey)!, [NONCE_SECRET], nowMs).valid).toBe(true);

    // Bounded: two consecutive 401 device_binding_nonce_required responses stop after 1 retry
    let repeatCalls = 0;
    globalThis.fetch = vi.fn(async () => {
      repeatCalls += 1;
      return makeErrorResponse('device_binding_nonce_required', 401, {
        nonce: signEdgeNonce(NONCE_SECRET, Math.floor(nowMs / 1000)),
      });
    }) as unknown as typeof fetch;
    const bounded = await fapiClient.request({ method: 'POST', path: '/client/sessions/sess_1/tokens', body: {} });
    expect(bounded.status).toBe(401);
    expect(repeatCalls).toBe(2);

    // Missing meta.nonce never retries
    let missingCalls = 0;
    globalThis.fetch = vi.fn(async () => {
      missingCalls += 1;
      return makeErrorResponse('device_binding_nonce_required', 401);
    }) as unknown as typeof fetch;
    const missing = await fapiClient.request({ method: 'POST', path: '/client/sessions/sess_1/tokens', body: {} });
    expect(missing.status).toBe(401);
    expect(missingCalls).toBe(1);
  });

  it('recovers a sleeping tab via /tokens with edge nonce challenge and clock skew, then retries original fetch (including template tokens)', async () => {
    const serverTimeSec = 1_797_292_800;
    // Client clock is 120 seconds fast (> 30s leeway)
    const clientNowMs = (serverTimeSec + 120) * 1000;
    const fapiClient = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_sleep_1',
    });
    attachBrowserDeviceBinding(fapiClient, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => clientNowMs,
      getSessionId: () => 'sess_sleep_1',
    });

    const trace: Array<{ method: string; path: string; jti: string; iat: number; nonce?: string }> = [];
    let credentialFresh = false;
    const freshNonce = signEdgeNonce(NONCE_SECRET, serverTimeSec);

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      assertSimpleCorsFetch(url, init);
      const proof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!;
      const { payload } = await verifyEs384Proof(proof);
      expect(payload.htu).toBe(`${url.origin}${url.pathname}`);
      trace.push({
        method: payload.htm,
        path: url.pathname,
        jti: payload.jti,
        iat: payload.iat,
        nonce: payload.nonce,
      });

      if (url.pathname === '/v1/client/sessions/sess_sleep_1/tokens') {
        if (!payload.nonce || !verifyEdgeNonce(payload.nonce, [NONCE_SECRET], serverTimeSec * 1000).valid) {
          return makeErrorResponse('device_binding_nonce_required', 401, { nonce: freshNonce });
        }
        if (Math.abs(payload.iat - serverTimeSec) > 30) {
          return makeErrorResponse('device_binding_proof_invalid', 401, { server_time: serverTimeSec });
        }
        credentialFresh = true;
        return makeJsonResponse({ object: 'token', jwt: 'minted_after_sleep' });
      }

      if (!credentialFresh) {
        return makeErrorResponse('device_binding_credential_invalid', 401);
      }
      expect(Math.abs(payload.iat - serverTimeSec)).toBeLessThanOrEqual(5);
      return makeJsonResponse({ response: { object: 'token', jwt: 'template_jwt' } });
    }) as unknown as typeof fetch;

    const res = await fapiClient.request({
      method: 'POST',
      path: '/client/sessions/sess_sleep_1/tokens/custom_tpl',
      body: {},
    });
    expect(res.status).toBe(200);
    expect(trace.map(t => t.path)).toEqual([
      '/v1/client/sessions/sess_sleep_1/tokens/custom_tpl',
      '/v1/client/sessions/sess_sleep_1/tokens',
      '/v1/client/sessions/sess_sleep_1/tokens',
      '/v1/client/sessions/sess_sleep_1/tokens',
      '/v1/client/sessions/sess_sleep_1/tokens/custom_tpl',
    ]);
    // Every attempt has a unique fresh jti
    expect(new Set(trace.map(t => t.jti)).size).toBe(5);
    // Attempt 0 of /tokens had no nonce, attempt 1 had nonce + skewed iat, attempt 2 had nonce + corrected iat
    expect(trace[1].nonce).toBeUndefined();
    expect(trace[2].nonce).toBe(freshNonce);
    expect(trace[2].iat).toBe(serverTimeSec + 120);
    expect(trace[3].nonce).toBe(freshNonce);
    expect(trace[3].iat).toBe(serverTimeSec);
    // Retried template tokens carries corrected iat and fresh nonce
    expect(trace[4].iat).toBe(serverTimeSec);
    expect(trace[4].nonce).toBe(freshNonce);

    // Non-skew proof_invalid (server_time matches client iat) does NOT retry
    let nonSkewCalls = 0;
    globalThis.fetch = vi.fn(async () => {
      nonSkewCalls += 1;
      return makeErrorResponse('device_binding_proof_invalid', 401, { server_time: serverTimeSec });
    }) as unknown as typeof fetch;
    const nonSkewRes = await fapiClient.request({ method: 'POST', path: '/me/passkeys', body: {} });
    expect(nonSkewRes.status).toBe(401);
    expect(nonSkewCalls).toBe(1);

    // Base /tokens returning device_binding_credential_invalid (R13 presentation) never loops calling /tokens
    let baseTokensCalls = 0;
    globalThis.fetch = vi.fn(async () => {
      baseTokensCalls += 1;
      return makeErrorResponse('device_binding_credential_invalid', 401);
    }) as unknown as typeof fetch;
    const r13Res = await fapiClient.request({ method: 'POST', path: '/client/sessions/sess_sleep_1/tokens', body: {} });
    expect(r13Res.status).toBe(401);
    expect(baseTokensCalls).toBe(1);
  });

  it('recovers cold Clerk.load without a session ID (including parallel env/client race and suffix-aware relink) with zero navigations (R25)', async () => {
    const suffix = await getCookieSuffix(PUBLISHABLE_KEY);
    document.cookie = `__clerk_key_relink_${suffix}=1; path=/`;
    document.cookie = `__clerk_key_relink_other999=1; path=/`;
    const loc = setWindowUrl('https://app.example.com/inbox?tab=unread#msg-4', { keep: 'state' });
    const createElementSpy = vi.spyOn(document, 'createElement');
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    let credentialFresh = false;
    const calls: Array<{ method: string; path: string; body: string | null; hasProof: boolean }> = [];
    const seenJtis = new Set<string>();
    const edgeNonce = signEdgeNonce(NONCE_SECRET, Math.floor(Date.now() / 1000));
    let tokensCalls = 0;

    let releaseEnv!: () => void;
    const envGate = new Promise<void>(resolve => {
      releaseEnv = resolve;
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      const proof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM);
      calls.push({
        method: init?.method || 'GET',
        path: url.pathname,
        body: typeof init?.body === 'string' ? init.body : null,
        hasProof: Boolean(proof),
      });

      if (url.pathname === '/v1/environment') {
        await envGate;
        return makeJsonResponse(makeEnvPayload('enforce'));
      }
      if (proof) {
        assertSimpleCorsFetch(url, init);
        const { payload } = await verifyEs384Proof(proof);
        expect(seenJtis.has(payload.jti)).toBe(false);
        seenJtis.add(payload.jti);
      }
      if (url.pathname === '/v1/client') {
        if (!credentialFresh) {
          // Resolve environment right after the first un-signed /client race hits 401
          releaseEnv();
          return makeErrorResponse('device_binding_credential_invalid', 401);
        }
        return makeJsonResponse({
          response: makeClientPayload({
            id: 'client_cold',
            sessionIds: ['sess_cold_1'],
            deviceBinding: { key: 'enrolled', frontend_api_key: false },
          }),
        });
      }
      if (url.pathname === `/v1${DEVICE_BINDING_DISCOVER_PATH}`) {
        expect(init?.body).toBe('');
        expect(init?.redirect).toBe('manual');
        expect(init?.cache).toBe('no-store');
        return makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'resume',
          session_id: 'sess_cold_1',
        });
      }
      if (url.pathname === '/v1/client/sessions/sess_cold_1/tokens') {
        tokensCalls += 1;
        if (tokensCalls === 1) {
          return makeErrorResponse('device_binding_nonce_required', 401, { nonce: edgeNonce });
        }
        credentialFresh = true;
        return makeJsonResponse({ object: 'token', jwt: 'fresh_cold_jwt' });
      }
      throw new Error(`Unexpected path: ${url.pathname}`);
    }) as unknown as typeof fetch;

    const clerk = new Clerk(PUBLISHABLE_KEY);
    await clerk.load();

    expect(clerk.loaded).toBe(true);
    expect(clerk.client?.id).toBe('client_cold');
    expect(clerk.session?.id).toBe('sess_cold_1');
    // Zero binding navigations, zero history mutations, zero iframes/popups, zero /link, /approve, or /reset
    expect(loc.locationObj.assign).not.toHaveBeenCalled();
    expect(loc.locationObj.replace).not.toHaveBeenCalled();
    expect(loc.replaceState).not.toHaveBeenCalled();
    expect(loc.pushState).not.toHaveBeenCalled();
    expect(loc.locationObj.href).toBe('https://app.example.com/inbox?tab=unread#msg-4');
    expect(loc.getState()).toEqual({ keep: 'state' });
    expect(openSpy).not.toHaveBeenCalled();
    expect(createElementSpy.mock.calls.some(([tag]) => String(tag).toLowerCase() === 'iframe')).toBe(false);
    expect(calls.some(c => c.path.includes('/link') || c.path.includes('/approve') || c.path.includes('/reset'))).toBe(
      false,
    );
    expect(calls.some(c => c.path === `/v1${DEVICE_BINDING_DISCOVER_PATH}`)).toBe(true);
    expect(tokensCalls).toBe(2);
    // Suffix-aware relink: own suffix cleared, unrelated instance suffix untouched
    expect(document.cookie).not.toContain(`__clerk_key_relink_${suffix}=`);
    expect(document.cookie).toContain('__clerk_key_relink_other999=1');
  });

  it('recovers original tab with no prior session ID after R16 sign-in callback and stops terminally on missing/ambiguous session', async () => {
    const loc = setWindowUrl('https://app.example.com/welcome', { s: 1 });
    let callbackCompleted = false;
    let credentialFresh = false;
    let discoverCalls = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      if (url.pathname === '/v1/environment') {
        return makeJsonResponse(makeEnvPayload('enforce'));
      }
      if (url.pathname === '/v1/client') {
        if (!callbackCompleted) {
          // Bound client with no active session yet (R16 skips credential check)
          return makeJsonResponse({
            response: makeClientPayload({
              id: 'client_r16',
              sessionIds: [],
              deviceBinding: { key: 'enrolled', frontend_api_key: false },
            }),
          });
        }
        if (!credentialFresh) {
          return makeErrorResponse('device_binding_credential_invalid', 401);
        }
        return makeJsonResponse({
          response: makeClientPayload({
            id: 'client_r16',
            sessionIds: ['sess_after_cb'],
            deviceBinding: { key: 'enrolled', frontend_api_key: false },
          }),
        });
      }
      if (url.pathname === `/v1${DEVICE_BINDING_DISCOVER_PATH}`) {
        assertSimpleCorsFetch(url, init);
        discoverCalls += 1;
        return makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'resume',
          session_id: 'sess_after_cb',
        });
      }
      if (url.pathname === '/v1/client/sessions/sess_after_cb/tokens') {
        assertSimpleCorsFetch(url, init);
        credentialFresh = true;
        return makeJsonResponse({ object: 'token', jwt: 'jwt_cb' });
      }
      throw new Error(`Unexpected path: ${url.pathname}`);
    }) as unknown as typeof fetch;

    const clerk = new Clerk(PUBLISHABLE_KEY);
    await clerk.load();
    expect(clerk.session).toBeNull();
    expect(clerk.client?.signedInSessions).toHaveLength(0);

    // R16 callback creates session on server without issuing __client_bind; original tab reloads client
    callbackCompleted = true;
    await clerk.client!.reload();
    expect(discoverCalls).toBe(1);
    expect(clerk.client?.signedInSessions.map(s => s.id)).toEqual(['sess_after_cb']);
    expect(loc.locationObj.assign).not.toHaveBeenCalled();
    expect(loc.locationObj.replace).not.toHaveBeenCalled();
    expect(loc.replaceState).not.toHaveBeenCalled();

    // Terminal stop on ambiguous / missing session (discover returns unavailable) without reset or navigation
    const fapiAmbiguous = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const navAmbiguous = vi.fn();
    attachBrowserDeviceBinding(fapiAmbiguous, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navAmbiguous,
    });
    const ambigPaths: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      ambigPaths.push(url.pathname);
      if (url.pathname === `/v1${DEVICE_BINDING_DISCOVER_PATH}`) {
        return makeJsonResponse({ object: 'device_binding_discovery', action: 'unavailable' });
      }
      return makeErrorResponse('device_binding_credential_invalid', 401);
    }) as unknown as typeof fetch;

    const ambigRes = await fapiAmbiguous.request({ method: 'GET', path: '/client' }, { fetchMaxTries: 1 });
    expect(ambigRes.status).toBe(401);
    expect(ambigPaths).toEqual(['/v1/client', `/v1${DEVICE_BINDING_DISCOVER_PATH}`]);
    expect(navAmbiguous).not.toHaveBeenCalled();
  });

  it('distinguishes GO-11 delayed pre-rotation 200 unbound identity from replaced-key 401 and guards current client identity', async () => {
    const seenPaths: string[] = [];
    let phase: 'initial' | 'delayed_stale_200' | 'replaced_key_401' = 'initial';
    let renewedAfterReplace = false;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      seenPaths.push(url.pathname);
      if (url.pathname === '/v1/environment') {
        return makeJsonResponse(makeEnvPayload('enforce'));
      }
      if (url.pathname === '/v1/client') {
        if (phase === 'initial') {
          return makeJsonResponse({
            response: makeClientPayload({
              id: 'client_orig',
              sessionIds: ['sess_orig'],
              deviceBinding: { key: 'enrolled', frontend_api_key: false },
            }),
          });
        }
        if (phase === 'delayed_stale_200') {
          // GO-11 verifier case: old pre-rotation cookie pair produces HTTP 200 with a new unbound client identity
          return makeJsonResponse({
            response: makeClientPayload({
              id: 'client_new_unbound',
              sessionIds: [],
              deviceBinding: null,
            }),
          });
        }
      }
      if (url.pathname === '/v1/me' && phase === 'replaced_key_401') {
        if (!renewedAfterReplace) {
          return makeErrorResponse('device_binding_credential_invalid', 401);
        }
        return makeJsonResponse({ response: { id: 'user_1' } });
      }
      if (url.pathname === '/v1/client/sessions/sess_orig/tokens') {
        assertSimpleCorsFetch(url, init);
        renewedAfterReplace = true;
        return makeJsonResponse({ object: 'token', jwt: 'renewed_after_replace' });
      }
      throw new Error(`Unexpected ${url.pathname} in phase ${phase}`);
    }) as unknown as typeof fetch;

    const clerk = new Clerk(PUBLISHABLE_KEY);
    await clerk.load();
    expect(clerk.client?.id).toBe('client_orig');
    expect(clerk.session?.id).toBe('sess_orig');

    // Case 1: Current rotated client with replaced-key __client_bind returning 401 recovers via /tokens and keeps client_orig
    phase = 'replaced_key_401';
    const meRes = await clerk.getFapiClient().request({ method: 'GET', path: '/me' });
    expect(meRes.status).toBe(200);
    expect(clerk.client?.id).toBe('client_orig');
    expect(clerk.session?.id).toBe('sess_orig');
    expect(seenPaths).toContain('/v1/client/sessions/sess_orig/tokens');
    expect(seenPaths.some(p => p.includes('/reset'))).toBe(false);

    // Case 2: Delayed pre-rotation cookie pair yields 200 with a different unbound identity -> recognizes new identity, no reset loop
    seenPaths.length = 0;
    phase = 'delayed_stale_200';
    const reloaded = await clerk.client!.fetch();
    clerk.updateClient(reloaded);
    expect(clerk.client?.id).toBe('client_new_unbound');
    expect(clerk.client?.deviceBinding).toBeNull();
    expect(clerk.session).toBeNull();
    expect(seenPaths).toEqual(['/v1/client']);
    expect(seenPaths.some(p => p.includes('/tokens') || p.includes('/discover') || p.includes('/reset'))).toBe(false);

    // Case 3: Client changes to unbound mid-flight during renewal -> recovery aborts without retrying old client's request
    let currentClient: ClientResource | null = {
      id: 'client_race_1',
      deviceBinding: { key: 'enrolled', frontend_api_key: false },
      lastActiveSessionId: 'sess_race_1',
      signedInSessions: [{ id: 'sess_race_1' }],
    } as unknown as ClientResource;
    const fapiRace = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => currentClient?.lastActiveSessionId ?? undefined,
    });
    attachBrowserDeviceBinding(fapiRace, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      getClient: () => currentClient,
      getSessionId: () => currentClient?.lastActiveSessionId ?? undefined,
    });
    let meCalls = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname === '/v1/me') {
        meCalls += 1;
        return makeErrorResponse('device_binding_credential_invalid', 401);
      }
      if (url.pathname === '/v1/client/sessions/sess_race_1/tokens') {
        // Delayed 200 unbound client lands before /tokens resolves
        currentClient = {
          id: 'client_race_unbound',
          deviceBinding: null,
          lastActiveSessionId: null,
          signedInSessions: [],
        } as unknown as ClientResource;
        return makeJsonResponse({ object: 'token', jwt: 'late_jwt' });
      }
      throw new Error(`Unexpected ${url.pathname}`);
    }) as unknown as typeof fetch;

    const raceRes = await fapiRace.request({ method: 'GET', path: '/me' }, { fetchMaxTries: 1 });
    expect(raceRes.status).toBe(401);
    expect(meCalls).toBe(1);
  });

  it('resets and restarts once when discovery returns reset, never replays mutations after reset, and never resets on outages or unavailable proof', async () => {
    const nonceKey = `${DEVICE_BINDING_NONCE_STORAGE_PREFIX}${FRONTEND_API}`;
    const enrollKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    const suffix = await getCookieSuffix(PUBLISHABLE_KEY);

    // 1. Lost key on cold/waking GET /client -> /tokens returns key_mismatch -> /discover returns reset -> /reset once -> retries GET /client -> fresh unbound client
    fakeLocalStorage.setItem(nonceKey, signEdgeNonce(NONCE_SECRET, Math.floor(Date.now() / 1000)));
    fakeSessionStorage.setItem(enrollKey, '{"state":"stale"}');
    document.cookie = `__clerk_key_relink_${suffix}=1; path=/`;

    let resetCount = 0;
    let clientGetCount = 0;
    let appliedClients: ClientJSON[] = [];
    const clientState = {
      id: 'client_lost_1',
      deviceBinding: { key: 'enrolled', frontend_api_key: false },
      lastActiveSessionId: 'sess_lost_1',
      signedInSessions: [{ id: 'sess_lost_1' }],
    } as unknown as ClientResource;
    const fapiLost = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_lost_1',
    });
    attachBrowserDeviceBinding(fapiLost, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      getClient: () => clientState,
      getSessionId: () => 'sess_lost_1',
      getCookieSuffix: () => suffix,
      applyClient: data => appliedClients.push(data),
    });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      if (url.pathname === '/v1/client') {
        clientGetCount += 1;
        if (resetCount === 0) {
          return makeErrorResponse('device_binding_credential_invalid', 401);
        }
        return makeJsonResponse({
          response: makeClientPayload({ id: 'client_fresh_1', sessionIds: [], deviceBinding: null }),
        });
      }
      if (url.pathname === '/v1/client/sessions/sess_lost_1/tokens') {
        return makeErrorResponse('device_binding_key_mismatch', 401);
      }
      if (url.pathname === `/v1${DEVICE_BINDING_DISCOVER_PATH}`) {
        return makeJsonResponse({ object: 'device_binding_discovery', action: 'reset' });
      }
      if (url.pathname === '/v1/me/passkeys') {
        return makeErrorResponse('device_binding_key_mismatch', 401);
      }
      if (url.pathname === `/v1${DEVICE_BINDING_RESET_PATH}`) {
        assertSimpleCorsFetch(url, init);
        resetCount += 1;
        return makeJsonResponse({ object: 'device_binding_reset', reset: true });
      }
      throw new Error(`Unexpected ${url.pathname}`);
    }) as unknown as typeof fetch;

    const freshClientRes = await fapiLost.request({ method: 'GET', path: '/client' }, { fetchMaxTries: 1 });
    expect(freshClientRes.status).toBe(200);
    expect((freshClientRes.payload?.response as ClientJSON).id).toBe('client_fresh_1');
    expect(resetCount).toBe(1);
    expect(clientGetCount).toBe(2);
    expect(fakeLocalStorage.getItem(nonceKey)).toBeNull();
    expect(fakeSessionStorage.getItem(enrollKey)).toBeNull();
    expect(document.cookie).not.toContain(`__clerk_key_relink_${suffix}=`);

    // Second key_mismatch for the same client+key does NOT enter a reset loop
    const secondRes = await fapiLost.request({ method: 'POST', path: '/me/passkeys', body: {} }, { fetchMaxTries: 1 });
    expect(secondRes.status).toBe(401);
    expect(resetCount).toBe(1);

    // 2. Lost key on a sensitive mutation resets & refreshes client via applyClient, and NEVER replays the mutation
    appliedClients = [];
    let passkeyCalls = 0;
    let resetMutCalls = 0;
    const fapiMut = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_mut_1',
    });
    attachBrowserDeviceBinding(fapiMut, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      getClient: () =>
        ({
          id: 'client_mut_1',
          deviceBinding: { key: 'enrolled', frontend_api_key: false },
          lastActiveSessionId: 'sess_mut_1',
          signedInSessions: [{ id: 'sess_mut_1' }],
        }) as unknown as ClientResource,
      applyClient: data => appliedClients.push(data),
    });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname === '/v1/me/passkeys') {
        passkeyCalls += 1;
        return makeErrorResponse('device_binding_key_mismatch', 401);
      }
      if (url.pathname === `/v1${DEVICE_BINDING_DISCOVER_PATH}`) {
        return makeJsonResponse({ object: 'device_binding_discovery', action: 'reset' });
      }
      if (url.pathname === `/v1${DEVICE_BINDING_RESET_PATH}`) {
        resetMutCalls += 1;
        return makeJsonResponse({ object: 'device_binding_reset', reset: true });
      }
      if (url.pathname === '/v1/client') {
        return makeJsonResponse({
          response: makeClientPayload({ id: 'client_after_mut_reset', sessionIds: [], deviceBinding: null }),
        });
      }
      throw new Error(`Unexpected ${url.pathname}`);
    }) as unknown as typeof fetch;

    const mutRes = await fapiMut.request({ method: 'POST', path: '/me/passkeys', body: {} }, { fetchMaxTries: 1 });
    expect(mutRes.status).toBe(401);
    expect(passkeyCalls).toBe(1);
    expect(resetMutCalls).toBe(1);
    expect(appliedClients.map(c => c.id)).toEqual(['client_after_mut_reset']);

    // 3. Never resets on 503 outage, 403 revoked client on discover, 401 proof_replayed, or unrelated 401/422/500
    for (const [errCode, status, discoverStatus] of [
      ['service_unavailable', 503, 503],
      ['device_binding_key_mismatch', 401, 503],
      ['device_binding_key_mismatch', 401, 403],
      ['device_binding_proof_replayed', 401, 200],
      ['authentication_invalid', 401, 200],
      ['form_param_invalid', 422, 200],
    ] as const) {
      let calledReset = false;
      let origCalls = 0;
      const fapiGuard = createFapiClient({
        frontendApi: FRONTEND_API,
        instanceType: 'production',
        getSessionId: () => 'sess_g',
      });
      attachBrowserDeviceBinding(fapiGuard, { frontendApi: FRONTEND_API, isEnabled: () => true });
      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = toUrl(input);
        if (url.pathname === '/v1/me/passkeys') {
          return makeErrorResponse('device_binding_key_mismatch', 401);
        }
        if (url.pathname === `/v1${DEVICE_BINDING_RESET_PATH}`) {
          calledReset = true;
        }
        if (url.pathname === `/v1${DEVICE_BINDING_DISCOVER_PATH}`) {
          return makeErrorResponse(
            discoverStatus === 503 ? 'service_unavailable' : 'device_binding_enrollment_invalid',
            discoverStatus,
          );
        }
        origCalls += 1;
        return makeErrorResponse(errCode, status);
      }) as unknown as typeof fetch;

      const r = await fapiGuard.request(
        { method: 'POST', path: '/me/email_addresses', body: {} },
        { fetchMaxTries: 1 },
      );
      expect(r.status).toBe(status);
      expect(origCalls).toBe(1);
      expect(calledReset).toBe(false);
    }

    // 4. Unavailable proof (IndexedDB blocked -> cannot_prove -> __clerk_dpop_none=1) never retries or resets
    const blockedIdb = createFakeIndexedDB({ failOpen: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: blockedIdb.factory, configurable: true, writable: true });
    const fapiNoProof = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_np',
    });
    attachBrowserDeviceBinding(fapiNoProof, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const npCalls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      npCalls.push(url.pathname);
      expect(url.searchParams.get(DEVICE_BINDING_NONE_QUERY_PARAM)).toBe('1');
      expect(url.searchParams.has(DEVICE_BINDING_QUERY_PARAM)).toBe(false);
      return makeErrorResponse('device_binding_proof_missing', 401);
    }) as unknown as typeof fetch;

    const npRes = await fapiNoProof.request({ method: 'POST', path: '/me/passkeys', body: {} }, { fetchMaxTries: 1 });
    expect(npRes.status).toBe(401);
    expect(npCalls).toEqual(['/v1/me/passkeys']);
  });

  it('deduplicates concurrent waking requests, shares nonces across tabs, and degrades cleanly when storage throws', async () => {
    const fapiTabA = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_conc',
    });
    attachBrowserDeviceBinding(fapiTabA, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      getSessionId: () => 'sess_conc',
    });

    let credentialFresh = false;
    let tokensAttempt = 0;
    const edgeNonce = signEdgeNonce(NONCE_SECRET, Math.floor(Date.now() / 1000));
    const jtis = new Set<string>();

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      const { payload } = await verifyEs384Proof(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!);
      expect(jtis.has(payload.jti)).toBe(false);
      jtis.add(payload.jti);

      if (url.pathname === '/v1/client/sessions/sess_conc/tokens') {
        tokensAttempt += 1;
        if (tokensAttempt === 1) {
          return makeErrorResponse('device_binding_nonce_required', 401, { nonce: edgeNonce });
        }
        credentialFresh = true;
        return makeJsonResponse({ object: 'token', jwt: 'conc_jwt' });
      }
      if (!credentialFresh) {
        return makeErrorResponse('device_binding_credential_invalid', 401);
      }
      return makeJsonResponse({ response: { path: url.pathname } });
    }) as unknown as typeof fetch;

    const [a, b, c] = await Promise.all([
      fapiTabA.request({ method: 'GET', path: '/me' }),
      fapiTabA.request({ method: 'GET', path: '/client' }),
      fapiTabA.request({ method: 'POST', path: '/client/sessions/sess_conc/tokens/tpl', body: {} }),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(c.status).toBe(200);
    // Single-flight: only 1 renewal sequence (initial 401 nonce challenge + 1 retry = 2 /tokens calls total)
    expect(tokensAttempt).toBe(2);

    // Concurrent Tab B immediately sees Tab A's nonce in localStorage
    const fapiTabB = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_conc',
    });
    attachBrowserDeviceBinding(fapiTabB, { frontendApi: FRONTEND_API, isEnabled: () => true });
    let tabBNonce: string | undefined;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      const { payload } = await verifyEs384Proof(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!);
      tabBNonce = payload.nonce;
      return makeJsonResponse({ response: {} });
    }) as unknown as typeof fetch;
    await fapiTabB.request({ method: 'GET', path: '/me' });
    expect(tabBNonce).toBe(edgeNonce);

    // Broken localStorage + broken sessionStorage + throwing document.cookie: memory fallback still recovers 401 nonce challenge
    const brokenStorage = createFakeStorage({ failGet: true, failSet: true, failRemove: true });
    Object.defineProperty(globalThis, 'localStorage', { value: brokenStorage, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: brokenStorage, configurable: true, writable: true });
    Object.defineProperty(Document.prototype, 'cookie', {
      configurable: true,
      get() {
        throw new DOMException('Cookies blocked', 'SecurityError');
      },
      set() {
        throw new DOMException('Cookies blocked', 'SecurityError');
      },
    });
    __internal_resetBrowserDeviceBindingStorage();

    const fapiBroken = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_broken',
    });
    attachBrowserDeviceBinding(fapiBroken, { frontendApi: FRONTEND_API, isEnabled: () => true });
    const memNonce = signEdgeNonce(NONCE_SECRET, Math.floor(Date.now() / 1000));
    let brokenStep = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      const { payload } = await verifyEs384Proof(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!);
      brokenStep += 1;
      if (brokenStep === 1) {
        return makeErrorResponse('device_binding_nonce_required', 401, { nonce: memNonce });
      }
      expect(payload.nonce).toBe(memNonce);
      return makeJsonResponse({ object: 'token', jwt: 'mem_ok' });
    }) as unknown as typeof fetch;

    const brokenRes = await fapiBroken.request({
      method: 'POST',
      path: '/client/sessions/sess_broken/tokens',
      body: {},
    });
    expect(brokenRes.status).toBe(200);
    expect(brokenStep).toBe(2);
  });

  it('starts direct B -> A -> B sponsorship on cold-start expired credential for a new origin (no FAPI navigation) and redeems cleanly', async () => {
    setWindowUrl('https://admin.example.com/settings?k=1#sec', { tab: 'b' });
    const navigated: URL[] = [];
    const fapiB = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    attachBrowserDeviceBinding(fapiB, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: url => navigated.push(url),
    });

    const bCalls: Array<{ path: string; body: string }> = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      const body = typeof init?.body === 'string' ? init.body : '';
      bCalls.push({ path: url.pathname, body });
      if (url.pathname === '/v1/client') {
        return makeErrorResponse('device_binding_credential_invalid', 401);
      }
      if (url.pathname === `/v1${DEVICE_BINDING_DISCOVER_PATH}`) {
        assertSimpleCorsFetch(url, init);
        if (!body) {
          return makeJsonResponse({
            object: 'device_binding_discovery',
            action: 'sponsor',
            sponsor_origin: 'https://app.example.com',
          });
        }
        expect(body).toMatch(/^__clerk_key_state=/);
        return makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'sponsor',
          sponsor_origin: 'https://app.example.com',
          ticket: 'ticket_cold_sponsor_123456',
        });
      }
      throw new Error(`Unexpected ${url.pathname}`);
    }) as unknown as typeof fetch;

    const res = await fapiB.request({ method: 'GET', path: '/client' }, { fetchMaxTries: 1 });
    expect(res.status).toBe(401);
    expect(navigated).toHaveLength(1);
    expect(navigated[0].href).toBe('https://app.example.com/#__clerk_key_ticket=ticket_cold_sponsor_123456');
    expect(bCalls.some(c => c.path.includes('/approve') || c.path.includes('/link') || c.path.includes('/reset'))).toBe(
      false,
    );
  });

  it('preserves native and disabled (off) parity and keeps proofs and nonces out of logs and errors', async () => {
    const logSpy = vi.spyOn(debugLogger, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(debugLogger, 'warn').mockImplementation(() => {});
    const loggerSpy = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // Native client with DPoP header: browser recovery stays completely off, native onFetchResponse runs once
    const fapiNative = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_native',
    });
    fapiNative.onBeforeFetch(({ headers }) => {
      headers.set('dpop', 'native_es256_proof');
    });
    attachBrowserDeviceBinding(fapiNative, { frontendApi: FRONTEND_API, isEnabled: () => true });
    let nativeCalls = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      expect(url.searchParams.has(DEVICE_BINDING_QUERY_PARAM)).toBe(false);
      expect(new Headers(init?.headers).get('dpop')).toBe('native_es256_proof');
      nativeCalls += 1;
      return makeErrorResponse('device_binding_credential_invalid', 401);
    }) as unknown as typeof fetch;

    const nativeRes = await fapiNative.request({ method: 'GET', path: '/me' }, { fetchMaxTries: 1 });
    expect(nativeRes.status).toBe(401);
    expect(nativeCalls).toBe(1);

    // Disabled (off) mode: zero signing, zero recovery, zero relink cookie modification
    document.cookie = '__clerk_key_relink=1; path=/';
    const fapiOff = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_off',
    });
    attachBrowserDeviceBinding(fapiOff, { frontendApi: FRONTEND_API, isEnabled: () => false });
    let offCalls = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      expect(url.searchParams.has(DEVICE_BINDING_QUERY_PARAM)).toBe(false);
      offCalls += 1;
      return makeErrorResponse('device_binding_nonce_required', 401, {
        nonce: signEdgeNonce(NONCE_SECRET, Math.floor(Date.now() / 1000)),
      });
    }) as unknown as typeof fetch;

    const offRes = await fapiOff.request({ method: 'POST', path: '/client/sessions/sess_off/tokens', body: {} });
    expect(offRes.status).toBe(401);
    expect(offCalls).toBe(1);
    expect(fakeLocalStorage.getItem(`${DEVICE_BINDING_NONCE_STORAGE_PREFIX}${FRONTEND_API}`)).toBeNull();
    expect(document.cookie).toContain('__clerk_key_relink=1');

    // Privacy: network error carrying raw proof in message is redacted; nonce never logged
    const fapiPriv = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_priv',
    });
    attachBrowserDeviceBinding(fapiPriv, { frontendApi: FRONTEND_API, isEnabled: () => true });
    let capturedProof = '';
    const secretNonce = signEdgeNonce(NONCE_SECRET, Math.floor(Date.now() / 1000));
    let privAttempt = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      capturedProof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!;
      privAttempt += 1;
      if (privAttempt === 1) {
        return makeErrorResponse('device_binding_nonce_required', 401, { nonce: secretNonce });
      }
      throw new Error(`network failure at ${url.toString()}`);
    }) as unknown as typeof fetch;

    await expect(
      fapiPriv.request({ method: 'POST', path: '/client/sessions/sess_priv/tokens', body: {} }, { fetchMaxTries: 1 }),
    ).rejects.toSatisfy((err: Error) => {
      const msg = String(err?.message ?? err);
      return !msg.includes(capturedProof) && !msg.includes(secretNonce);
    });

    const allLogs = JSON.stringify([
      ...logSpy.mock.calls,
      ...warnSpy.mock.calls,
      ...loggerSpy.mock.calls,
      ...consoleSpy.mock.calls,
    ]);
    expect(allLogs).not.toContain(capturedProof);
    expect(allLogs).not.toContain(secretNonce);
  });

  it('redeems a pending code callback during cold-start expired credential and refreshes cleanly', async () => {
    const fapiCode = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    const navCode = vi.fn();
    const signerCode = attachBrowserDeviceBinding(fapiCode, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      navigate: navCode,
    });
    const settled = await signerCode.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected ready key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const nowMs = 1_797_292_800_000;
    const stateToken = 'cold_code_state_1234567890abcdef';
    fakeSessionStorage.setItem(
      `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`,
      JSON.stringify({
        state: stateToken,
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/org?p=2#top',
        clientId: 'client_b',
        hasHistoryState: true,
        historyState: { from: 'b' },
        phase: 'awaiting_sponsor',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );

    const locB = setWindowUrl(
      `https://admin.example.com/#__clerk_key_state=${stateToken}&__clerk_key_code=code_cold_99`,
    );
    const fapiColdB = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => undefined,
    });
    attachBrowserDeviceBinding(fapiColdB, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: navCode,
    });

    let redeemed = false;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      if (url.pathname === '/v1/client') {
        if (!redeemed) {
          return makeErrorResponse('device_binding_credential_invalid', 401);
        }
        return makeJsonResponse({
          response: makeClientPayload({
            id: 'client_b',
            sessionIds: ['sess_b'],
            deviceBinding: { key: 'enrolled', frontend_api_key: false },
          }),
        });
      }
      if (url.pathname === `/v1${DEVICE_BINDING_KEYS_PATH}`) {
        assertSimpleCorsFetch(url, init);
        expect(init?.body).toBe('code=code_cold_99');
        redeemed = true;
        return makeJsonResponse({
          object: 'device_binding_key',
          jkt,
          origin: 'https://admin.example.com',
          enrolled: true,
        });
      }
      throw new Error(`Unexpected ${url.pathname}`);
    }) as unknown as typeof fetch;

    const coldBRes = await fapiColdB.request({ method: 'GET', path: '/client' }, { fetchMaxTries: 1 });
    expect(coldBRes.status).toBe(200);
    expect(redeemed).toBe(true);
    expect(locB.locationObj.href).toBe('https://admin.example.com/');
    expect(navCode).toHaveBeenCalledTimes(1);
    expect((navCode.mock.calls[0][0] as URL).href).toBe('https://admin.example.com/org?p=2#top');
    expect(navCode.mock.calls[0][1]).toEqual({ replace: true });

    // Stale cached session ID returning 404 on /tokens falls back to /discover -> resume -> new session /tokens
    const fapiStaleSid = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_stale',
    });
    attachBrowserDeviceBinding(fapiStaleSid, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      getSessionId: () => 'sess_stale',
    });
    let renewedNewSid = false;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname === '/v1/me') {
        return renewedNewSid
          ? makeJsonResponse({ response: { ok: true } })
          : makeErrorResponse('device_binding_credential_invalid', 401);
      }
      if (url.pathname === '/v1/client/sessions/sess_stale/tokens') {
        return makeErrorResponse('resource_not_found', 404);
      }
      if (url.pathname === `/v1${DEVICE_BINDING_DISCOVER_PATH}`) {
        return makeJsonResponse({
          object: 'device_binding_discovery',
          action: 'resume',
          session_id: 'sess_live_new',
        });
      }
      if (url.pathname === '/v1/client/sessions/sess_live_new/tokens') {
        renewedNewSid = true;
        return makeJsonResponse({ object: 'token', jwt: 'live_jwt' });
      }
      throw new Error(`Unexpected ${url.pathname}`);
    }) as unknown as typeof fetch;

    const staleSidRes = await fapiStaleSid.request({ method: 'GET', path: '/me' }, { fetchMaxTries: 1 });
    expect(staleSidRes.status).toBe(200);
    expect(renewedNewSid).toBe(true);
  });

  it('recovers slow browser clock (-600s), bounds repeated skew errors, and handles staggered in-flight requests without redundant /tokens calls', async () => {
    const serverTimeSec = 1_797_292_800;
    const slowNowMs = (serverTimeSec - 600) * 1000;
    const fapiSlow = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_slow',
    });
    attachBrowserDeviceBinding(fapiSlow, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => slowNowMs,
      getSessionId: () => 'sess_slow',
    });

    const iats: number[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      const { payload } = await verifyEs384Proof(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!);
      iats.push(payload.iat);
      if (payload.iat < serverTimeSec - 300) {
        return makeErrorResponse('device_binding_proof_invalid', 401, { server_time: serverTimeSec });
      }
      return makeJsonResponse({ response: { ok: true } });
    }) as unknown as typeof fetch;

    const okRes = await fapiSlow.request({ method: 'GET', path: '/me' }, { fetchMaxTries: 1 });
    expect(okRes.status).toBe(200);
    expect(iats).toEqual([serverTimeSec - 600, serverTimeSec]);

    // Subsequent fetch uses corrected offset immediately
    await fapiSlow.request({ method: 'GET', path: '/me' }, { fetchMaxTries: 1 });
    expect(iats).toEqual([serverTimeSec - 600, serverTimeSec, serverTimeSec]);

    // Bounded: consecutive skewed responses stop after 1 retry
    let skewTries = 0;
    globalThis.fetch = vi.fn(async () => {
      skewTries += 1;
      return makeErrorResponse('device_binding_proof_invalid', 401, {
        server_time: serverTimeSec + skewTries * 1000,
      });
    }) as unknown as typeof fetch;
    const boundedSkew = await fapiSlow.request({ method: 'POST', path: '/me/email_addresses', body: {} });
    expect(boundedSkew.status).toBe(401);
    expect(skewTries).toBe(2);

    // Staggered in-flight request dispatched BEFORE renewal completes retries once without another /tokens call
    const fapiStagger = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_stag',
    });
    attachBrowserDeviceBinding(fapiStagger, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => serverTimeSec * 1000,
      getSessionId: () => 'sess_stag',
    });

    let releaseSecond401!: () => void;
    const secondGate = new Promise<void>(resolve => {
      releaseSecond401 = resolve;
    });
    let tokensCalls = 0;
    let firstDone = false;
    let secondCalls = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname === '/v1/me/first') {
        if (!firstDone) {
          return makeErrorResponse('device_binding_credential_invalid', 401);
        }
        return makeJsonResponse({ response: { which: 'first' } });
      }
      if (url.pathname === '/v1/me/second') {
        secondCalls += 1;
        if (secondCalls === 1) {
          await secondGate;
          return makeErrorResponse('device_binding_credential_invalid', 401);
        }
        return makeJsonResponse({ response: { which: 'second' } });
      }
      if (url.pathname === '/v1/client/sessions/sess_stag/tokens') {
        tokensCalls += 1;
        firstDone = true;
        return makeJsonResponse({ object: 'token', jwt: 'stag_jwt' });
      }
      throw new Error(`Unexpected ${url.pathname}`);
    }) as unknown as typeof fetch;

    const p1 = fapiStagger.request({ method: 'GET', path: '/me/first' }, { fetchMaxTries: 1 });
    const p2 = fapiStagger.request({ method: 'GET', path: '/me/second' }, { fetchMaxTries: 1 });
    expect((await p1).status).toBe(200);
    // Now release the staggered in-flight request's 401 after renewal already finished
    releaseSecond401();
    expect((await p2).status).toBe(200);
    expect(tokensCalls).toBe(1);
    expect(secondCalls).toBe(2);
  });

  it('skips handleUnauthenticated on unrecovered browser device_binding 401s and keeps the client after an unproven approval', async () => {
    let envServed = false;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname === '/v1/environment') {
        envServed = true;
        return makeJsonResponse(makeEnvPayload('enforce'));
      }
      if (url.pathname === '/v1/client') {
        return makeJsonResponse({
          response: makeClientPayload({
            id: 'client_base',
            sessionIds: ['sess_base'],
            deviceBinding: { key: 'enrolled', frontend_api_key: false },
          }),
        });
      }
      if (url.pathname === '/v1/me/passkeys') {
        return makeErrorResponse('device_binding_proof_replayed', 401);
      }
      if (url.pathname === '/v1/me/other') {
        return makeErrorResponse('authentication_invalid', 401);
      }
      throw new Error(`Unexpected ${url.pathname}`);
    }) as unknown as typeof fetch;

    const clerk = new Clerk(PUBLISHABLE_KEY);
    await clerk.load();
    expect(envServed).toBe(true);
    const unauthSpy = vi.spyOn(clerk, 'handleUnauthenticated').mockResolvedValue(undefined);

    // Unrecovered browser device_binding_* 401 via BaseResource._fetch does NOT call handleUnauthenticated
    const { BaseResource } = await import('../resources/Base');
    await expect(
      BaseResource._fetch({ method: 'POST', path: '/me/passkeys', body: {} }, { fetchMaxTries: 1 }),
    ).rejects.toMatchObject({ status: 401, errors: [{ code: 'device_binding_proof_replayed' }] });
    expect(unauthSpy).not.toHaveBeenCalled();

    // Unrelated 401 STILL calls handleUnauthenticated
    await expect(
      BaseResource._fetch({ method: 'POST', path: '/me/other', body: {} }, { fetchMaxTries: 1 }),
    ).rejects.toMatchObject({ status: 401, errors: [{ code: 'authentication_invalid' }] });
    expect(unauthSpy).toHaveBeenCalledTimes(1);

    const nowMs = 1_797_292_800_000;
    const fapiPre = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_u',
    });
    const preSigner = attachBrowserDeviceBinding(fapiPre, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
    });
    const settled = await preSigner.ensureKey();
    if (settled.status !== 'ready') {
      throw new Error('expected key');
    }
    const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
    const stateTok = 'unproven_state_token_1234567890';
    fakeSessionStorage.setItem(
      `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`,
      JSON.stringify({
        state: stateTok,
        origin: 'https://admin.example.com',
        jkt,
        returnUrl: 'https://admin.example.com/home',
        clientId: 'client_u',
        phase: 'awaiting_approval',
        createdAt: nowMs - 1_000,
        expiresAt: nowMs + 60_000,
      }),
    );
    setWindowUrl(`https://admin.example.com/home?__clerk_key_error=unproven&__clerk_key_state=${stateTok}`);

    const navUnproven = vi.fn();
    let currentClient: ClientResource = {
      id: 'client_u',
      deviceBinding: { key: 'unknown', frontend_api_key: true },
      lastActiveSessionId: 'sess_u',
      signedInSessions: [{ id: 'sess_u' }],
    } as unknown as ClientResource;
    const fapiU = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => 'sess_u',
    });
    const signerU = attachBrowserDeviceBinding(fapiU, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      now: () => nowMs,
      navigate: navUnproven,
      getClient: () => currentClient,
      applyClient: data => {
        currentClient = {
          id: data.id,
          deviceBinding: null,
          lastActiveSessionId: null,
          signedInSessions: [],
        } as unknown as ClientResource;
      },
    });
    // Process the unproven callback via onClientUpdate (no fetch, no reset yet)
    let resetCalls = 0;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = toUrl(input);
      if (url.pathname === '/v1/client/sessions/sess_u/tokens') {
        return makeErrorResponse('device_binding_key_mismatch', 401);
      }
      if (url.pathname === `/v1${DEVICE_BINDING_DISCOVER_PATH}`) {
        return makeJsonResponse({ object: 'device_binding_discovery', ...APPROVE });
      }
      if (url.pathname === `/v1${DEVICE_BINDING_RESET_PATH}`) {
        resetCalls += 1;
        return makeJsonResponse({ object: 'device_binding_reset', reset: true });
      }
      if (url.pathname === '/v1/client') {
        return makeJsonResponse({
          response: makeClientPayload({ id: 'client_u_fresh', sessionIds: [], deviceBinding: null }),
        });
      }
      throw new Error(`Unexpected ${url.pathname}`);
    }) as unknown as typeof fetch;

    signerU.onClientUpdate(currentClient);
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(resetCalls).toBe(0);
    expect(navUnproven).not.toHaveBeenCalled();

    const resU = await fapiU.request({ method: 'POST', path: '/client/sessions/sess_u/tokens', body: {} });
    expect(resU.status).toBe(401);
    expect(resetCalls).toBe(0);
    expect(navUnproven).not.toHaveBeenCalled();
    expect(currentClient.id).toBe('client_u');
  });

  type RouteContext = { url: URL; body: string; call: number };
  type Route = (ctx: RouteContext) => Response | Promise<Response>;

  function serve(routes: Record<string, Route>): string[] {
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = toUrl(input);
      const key = `${init?.method || 'GET'} ${url.pathname.slice(3)}`;
      calls.push(key);
      if (!routes[key]) {
        throw new Error(`Unexpected ${key}`);
      }
      if (url.searchParams.has(DEVICE_BINDING_QUERY_PARAM)) {
        assertSimpleCorsFetch(url, init);
      }
      const body = typeof init?.body === 'string' ? init.body : '';
      return routes[key]({ url, body, call: calls.filter(c => c === key).length });
    }) as unknown as typeof fetch;
    return calls;
  }

  const count = (calls: string[], key: string) => calls.filter(c => c === key).length;
  const credentialInvalid = () => makeErrorResponse('device_binding_credential_invalid');
  const keyMismatch = () => makeErrorResponse('device_binding_key_mismatch');
  const token = () =>
    makeJsonResponse({
      object: 'token',
      jwt: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzEiLCJzaWQiOiJzZXNzXzEiLCJleHAiOjE5OTk5OTk5OTl9.sig',
    });
  const ok = () => makeJsonResponse({ response: { ok: true } });
  const discovery = (fields: Record<string, unknown>) => () =>
    makeJsonResponse({ object: 'device_binding_discovery', ...fields });
  const DISCOVER = `POST ${DEVICE_BINDING_DISCOVER_PATH}`;
  const RESET = `POST ${DEVICE_BINDING_RESET_PATH}`;
  const KEYS = `POST ${DEVICE_BINDING_KEYS_PATH}`;
  const PASSKEYS = 'POST /me/passkeys';
  const tokensOf = (sessionId: string) => `POST /client/sessions/${sessionId}/tokens`;

  function gate() {
    let open!: () => void;
    const opened = new Promise<void>(resolve => {
      open = resolve;
    });
    return { opened, open };
  }

  function boundClient(id: string, sessionIds = [`sess_${id}`], lastActiveSessionId: string | null = sessionIds[0]) {
    return {
      id,
      deviceBinding: { key: 'enrolled', frontend_api_key: false },
      lastActiveSessionId,
      signedInSessions: sessionIds.map(sid => ({ id: sid })),
    } as unknown as ClientResource;
  }

  function attachTab(
    initial: ClientResource | null,
    options: Partial<Parameters<typeof attachBrowserDeviceBinding>[1]> = {},
  ) {
    const tab = { client: initial };
    const fapi = createFapiClient({
      frontendApi: FRONTEND_API,
      instanceType: 'production',
      getSessionId: () => tab.client?.lastActiveSessionId ?? undefined,
    });
    const signer = attachBrowserDeviceBinding(fapi, {
      frontendApi: FRONTEND_API,
      isEnabled: () => true,
      getClient: () => tab.client,
      getSessionId: () => tab.client?.lastActiveSessionId ?? undefined,
      ...options,
    });
    const send = (method: 'GET' | 'POST', path: string, init: Record<string, unknown> = {}) =>
      fapi.request({ method, path, ...init }, { fetchMaxTries: 1 });
    return { tab, fapi, signer, send };
  }

  function afterSignature(nth: number, effect: () => void) {
    const sign = crypto.subtle.sign.bind(crypto.subtle);
    let signed = 0;
    vi.spyOn(crypto.subtle, 'sign').mockImplementation(async (...args: Parameters<SubtleCrypto['sign']>) => {
      const signature = await sign(...args);
      signed += 1;
      if (signed === nth) {
        effect();
      }
      return signature;
    });
  }

  function seedLocalBindingState() {
    const nonceKey = `${DEVICE_BINDING_NONCE_STORAGE_PREFIX}${FRONTEND_API}`;
    const enrollKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`;
    fakeLocalStorage.setItem(nonceKey, 'nonce_before');
    fakeSessionStorage.setItem(enrollKey, '{"state":"before"}');
    document.cookie = '__clerk_key_relink=1; path=/';
    return () => ({
      nonce: fakeLocalStorage.getItem(nonceKey),
      enrollment: fakeSessionStorage.getItem(enrollKey),
      relink: document.cookie.includes('__clerk_key_relink=1'),
    });
  }

  const KEPT = { nonce: 'nonce_before', enrollment: '{"state":"before"}', relink: true };
  const CLEARED = { nonce: null, enrollment: null, relink: false };

  async function loadClerk(
    options: { mode?: 'off' | 'enforce'; client?: () => Response; routes?: Record<string, Route> } = {},
  ) {
    const client =
      options.client ??
      (() =>
        makeJsonResponse({
          response: makeClientPayload({
            id: 'client_base',
            sessionIds: ['sess_base'],
            deviceBinding: { key: 'enrolled', frontend_api_key: false },
          }),
        }));
    const calls = serve({
      'GET /environment': () => makeJsonResponse(makeEnvPayload(options.mode ?? 'enforce')),
      'GET /client': client,
      ...options.routes,
    });
    const clerk = new Clerk(PUBLISHABLE_KEY);
    await clerk.load();
    const unauthenticated = vi.spyOn(clerk, 'handleUnauthenticated').mockResolvedValue(undefined);
    calls.length = 0;
    return { clerk, calls, unauthenticated };
  }

  describe('a late 401 belongs to the client that sent the request', () => {
    it.each([
      ['before B renews', false],
      ['after B renewed', true],
    ])('sends a mutation once when the tab moved from A to B, %s', async (_, bRenews) => {
      const { tab, send } = attachTab(boundClient('a'));
      const late = gate();
      const calls = serve({
        [PASSKEYS]: async ({ call }) => {
          if (call > 1) {
            return ok();
          }
          await late.opened;
          return credentialInvalid();
        },
        'GET /me': ({ call }) => (call === 1 ? credentialInvalid() : ok()),
        [tokensOf('sess_a')]: token,
        [tokensOf('sess_b')]: token,
      });

      const pending = send('POST', '/me/passkeys', { body: {} });
      await vi.waitFor(() => expect(calls).toEqual([PASSKEYS]));
      tab.client = boundClient('b');
      if (bRenews) {
        expect((await send('GET', '/me')).status).toBe(200);
      }
      late.open();

      expect((await pending).status).toBe(401);
      expect(count(calls, PASSKEYS)).toBe(1);
      expect(count(calls, tokensOf('sess_a'))).toBe(0);
      expect(count(calls, tokensOf('sess_b'))).toBe(bRenews ? 1 : 0);
    });

    it('does not count a renewal of B for A after the tab returned to A', async () => {
      const { tab, send } = attachTab(boundClient('a'));
      const late = gate();
      const calls = serve({
        'GET /me/late': async ({ call }) => {
          if (call > 1) {
            return ok();
          }
          await late.opened;
          return credentialInvalid();
        },
        'GET /me': ({ call }) => (call === 1 ? credentialInvalid() : ok()),
        [tokensOf('sess_a')]: token,
        [tokensOf('sess_b')]: token,
      });

      const pending = send('GET', '/me/late');
      await vi.waitFor(() => expect(calls).toEqual(['GET /me/late']));
      tab.client = boundClient('b');
      await send('GET', '/me');
      tab.client = boundClient('a');
      late.open();

      expect((await pending).status).toBe(200);
      expect(count(calls, tokensOf('sess_a'))).toBe(1);
    });

    it('renews B on its own while the renewal of A is still running', async () => {
      const { tab, send } = attachTab(boundClient('a'));
      const renewalOfA = gate();
      const calls = serve({
        [PASSKEYS]: ({ call }) => (call === 1 ? credentialInvalid() : ok()),
        'POST /me/email_addresses': ({ call }) => (call === 1 ? credentialInvalid() : ok()),
        [tokensOf('sess_a')]: async () => {
          await renewalOfA.opened;
          return token();
        },
        [tokensOf('sess_b')]: token,
      });

      const fromA = send('POST', '/me/passkeys', { body: {} });
      await vi.waitFor(() => expect(calls).toContain(tokensOf('sess_a')));
      tab.client = boundClient('b');
      const fromB = send('POST', '/me/email_addresses', { body: {} });
      await vi.waitFor(() => expect(calls).toContain('POST /me/email_addresses'));
      await new Promise(resolve => setTimeout(resolve, 20));
      renewalOfA.open();

      expect((await fromB).status).toBe(200);
      expect((await fromA).status).toBe(401);
      expect(count(calls, tokensOf('sess_b'))).toBe(1);
      expect(count(calls, PASSKEYS)).toBe(1);
    });

    it.each([
      ['the renewal', 2, [PASSKEYS]],
      ['the retry', 3, [PASSKEYS, tokensOf('sess_a')]],
    ])('withdraws %s when the client changes while it is being signed', async (_, nth, sent) => {
      const { tab, send } = attachTab(boundClient('a'));
      const logSpy = vi.spyOn(debugLogger, 'error').mockImplementation(() => {});
      const calls = serve({
        [PASSKEYS]: ({ call }) => (call === 1 ? credentialInvalid() : ok()),
        [tokensOf('sess_a')]: token,
      });
      afterSignature(nth, () => {
        tab.client = boundClient('b');
      });

      const res = await send('POST', '/me/passkeys', { body: {} });

      expect(res.status).toBe(401);
      expect(calls).toEqual(sent);
      expect(JSON.stringify(logSpy.mock.calls)).not.toMatch(/eyJ[\w-]+\.eyJ/);
    });

    it.each([
      ['while /reset is signed', 'sign', [PASSKEYS, DISCOVER]],
      ['while /reset is answered', 'reset', [PASSKEYS, DISCOVER, RESET]],
    ])('keeps cookies and state when the client changes %s', async (_, when, sent) => {
      const applied: ClientJSON[] = [];
      const { tab, send } = attachTab(boundClient('a'), { applyClient: data => applied.push(data) });
      const localState = seedLocalBindingState();
      const switchToB = () => {
        tab.client = boundClient('b');
      };
      if (when === 'sign') {
        afterSignature(3, switchToB);
      }
      const calls = serve({
        [PASSKEYS]: keyMismatch,
        [DISCOVER]: discovery({ action: 'reset' }),
        [RESET]: () => {
          switchToB();
          return makeJsonResponse({ object: 'device_binding_reset', reset: true });
        },
        'GET /client': () => makeJsonResponse({ response: makeClientPayload({ id: 'fresh', sessionIds: [] }) }),
      });

      expect((await send('POST', '/me/passkeys', { body: {} })).status).toBe(401);
      expect(calls).toEqual(sent);
      expect(localState()).toEqual(KEPT);
      expect(applied).toEqual([]);
    });

    it('does not apply the fresh client after a reset when B became current', async () => {
      const applied: ClientJSON[] = [];
      const { tab, send } = attachTab(boundClient('a'), { applyClient: data => applied.push(data) });
      const calls = serve({
        [PASSKEYS]: keyMismatch,
        [DISCOVER]: discovery({ action: 'reset' }),
        [RESET]: () => makeJsonResponse({ object: 'device_binding_reset', reset: true }),
        'GET /client': () => {
          tab.client = boundClient('b');
          return makeJsonResponse({ response: makeClientPayload({ id: 'fresh', sessionIds: [] }) });
        },
      });

      expect((await send('POST', '/me/passkeys', { body: {} })).status).toBe(401);
      expect(calls).toEqual([PASSKEYS, DISCOVER, RESET, 'GET /client']);
      expect(applied).toEqual([]);
    });

    it('sends once and keeps B signed in through the real Clerk when A answers late', async () => {
      const late = gate();
      const { clerk, calls, unauthenticated } = await loadClerk({
        routes: {
          [PASSKEYS]: async ({ call }) => {
            if (call > 1) {
              return ok();
            }
            await late.opened;
            return credentialInvalid();
          },
          [tokensOf('sess_b')]: token,
        },
      });
      const { BaseResource } = await import('../resources/Base');
      const pending = BaseResource._fetch({ method: 'POST', path: '/me/passkeys', body: {} as any });
      const settled = expect(pending).rejects.toMatchObject({ status: 401 });
      await vi.waitFor(() => expect(calls).toContain(PASSKEYS));
      clerk.updateClient(
        Client.getOrCreateInstance().fromJSON(
          makeClientPayload({
            id: 'client_b',
            sessionIds: ['sess_b'],
            deviceBinding: { key: 'enrolled', frontend_api_key: false },
          }),
        ),
      );
      late.open();

      await settled;
      expect(count(calls, PASSKEYS)).toBe(1);
      expect(count(calls, tokensOf('sess_b'))).toBe(0);
      expect(unauthenticated).not.toHaveBeenCalled();
      expect(clerk.client?.id).toBe('client_b');
    });
  });

  describe('only discovery can ask for a reset', () => {
    const SIGN_IN = 'POST /client/sign_ins';
    const uncertain: Array<[string, Route]> = [
      ['unavailable', discovery({ action: 'unavailable' })],
      ['an empty 200', () => makeJsonResponse({})],
      ['a null 200', () => makeJsonResponse(null)],
      ['a reset under another object', () => makeJsonResponse({ object: 'other', action: 'reset' })],
      ['a reset with an extra field', discovery({ action: 'reset', session_id: 'sess_1' })],
      ['an unknown action', discovery({ action: 'restart' })],
      ['a 403', () => makeErrorResponse('device_binding_enrollment_invalid', 403)],
      ['a 503', () => makeErrorResponse('service_unavailable', 503)],
      [
        'a reset body with status 202',
        () => makeJsonResponse({ object: 'device_binding_discovery', action: 'reset' }, 202),
      ],
      ['approve without an unproven return', discovery(APPROVE)],
      [
        'a network failure',
        () => {
          throw new Error('offline');
        },
      ],
    ];

    it.each(uncertain)('keeps a signed-out bound client after key_mismatch and %s', async (_, answer) => {
      const applied: ClientJSON[] = [];
      const { send } = attachTab(boundClient('a', [], null), { applyClient: data => applied.push(data) });
      const localState = seedLocalBindingState();
      const calls = serve({
        [SIGN_IN]: keyMismatch,
        [DISCOVER]: answer,
        [RESET]: () => makeJsonResponse({ object: 'device_binding_reset', reset: true }),
        'GET /client': () => makeJsonResponse({ response: makeClientPayload({ id: 'fresh', sessionIds: [] }) }),
      });

      expect((await send('POST', '/client/sign_ins', { body: { identifier: 'a' } })).status).toBe(401);
      expect(calls).toEqual([SIGN_IN, DISCOVER]);
      expect(localState()).toEqual(KEPT);
      expect(applied).toEqual([]);
    });

    it('resets once on the reset action and does not send the sign-in again', async () => {
      const applied: ClientJSON[] = [];
      const { send } = attachTab(boundClient('a', [], null), { applyClient: data => applied.push(data) });
      const localState = seedLocalBindingState();
      const calls = serve({
        [SIGN_IN]: keyMismatch,
        [DISCOVER]: discovery({ action: 'reset' }),
        [RESET]: () => makeJsonResponse({ object: 'device_binding_reset', reset: true }),
        'GET /client': () => makeJsonResponse({ response: makeClientPayload({ id: 'fresh', sessionIds: [] }) }),
      });

      expect((await send('POST', '/client/sign_ins', { body: { identifier: 'a' } })).status).toBe(401);
      expect(calls).toEqual([SIGN_IN, DISCOVER, RESET, 'GET /client']);
      expect(localState()).toEqual(CLEARED);
      expect(applied.map(c => c.id)).toEqual(['fresh']);
    });

    it('restarts a cold load on the reset action when the key and the session are lost', async () => {
      const calls = serve({
        'GET /environment': () => makeJsonResponse(makeEnvPayload('enforce')),
        'GET /client': () =>
          calls.includes(RESET)
            ? makeJsonResponse({ response: makeClientPayload({ id: 'fresh', sessionIds: [] }) })
            : credentialInvalid(),
        [DISCOVER]: discovery({ action: 'reset' }),
        [RESET]: () => makeJsonResponse({ object: 'device_binding_reset', reset: true }),
      });
      const clerk = new Clerk(PUBLISHABLE_KEY);
      await clerk.load();

      expect(clerk.client?.id).toBe('fresh');
      expect(count(calls, RESET)).toBe(1);
    });

    it.each([
      ['the same client', 'a', 'approve'],
      ['another client with the same key', 'b', 'approve'],
      ['the same client with an authoritative reset', 'a', 'reset'],
    ])('handles discovery after an unproven return for %s', async (_, currentId, action) => {
      const { signer: keyTab } = attachTab(null);
      const settled = await keyTab.ensureKey();
      if (settled.status !== 'ready') {
        throw new Error('expected key');
      }
      const jkt = await computeBrowserDeviceKeyJkt(settled.key.publicJwk);
      const state = 'unproven_state_token_1234567890';
      fakeSessionStorage.setItem(
        `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`,
        JSON.stringify({
          state,
          origin: 'https://app.example.com',
          jkt,
          returnUrl: 'https://app.example.com/home',
          clientId: 'a',
          phase: 'awaiting_approval',
          createdAt: Date.now() - 1_000,
          expiresAt: Date.now() + 60_000,
        }),
      );
      setWindowUrl(`https://app.example.com/home?__clerk_key_error=unproven&__clerk_key_state=${state}`);
      const { tab, signer, send } = attachTab(boundClient('a'), { navigate: vi.fn(), applyClient: vi.fn() });
      signer.onClientUpdate(tab.client);
      await vi.waitFor(() =>
        expect(fakeSessionStorage.getItem(`${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${FRONTEND_API}`)).toContain(
          'failed',
        ),
      );

      tab.client = boundClient(currentId);
      const calls = serve({
        [PASSKEYS]: keyMismatch,
        [DISCOVER]: discovery(action === 'reset' ? { action } : APPROVE),
        [RESET]: () => makeJsonResponse({ object: 'device_binding_reset', reset: true }),
        'GET /client': () => makeJsonResponse({ response: makeClientPayload({ id: 'fresh', sessionIds: [] }) }),
      });

      await send('POST', '/me/passkeys', { body: {} });
      expect(count(calls, PASSKEYS)).toBe(1);
      expect(count(calls, RESET)).toBe(action === 'reset' ? 1 : 0);
    });
  });

  describe('sponsorship through an expired app', () => {
    const APP = 'https://app.example.com';
    const ADMIN = 'https://admin.example.com';

    it('runs B, then expired A with the ticket, then B with the code', async () => {
      const originalReferrer = Object.getOwnPropertyDescriptor(document, 'referrer');
      const storages = new Map(
        [APP, ADMIN].map(origin => [
          origin,
          { idb: createFakeIndexedDB(), local: createFakeStorage(), session: createFakeStorage() },
        ]),
      );
      const openTab = (href: string, referrer = '', state: unknown = null) => {
        const storage = storages.get(new URL(href).origin)!;
        Client.clearInstance();
        (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
        __internal_resetBrowserDeviceBindingStorage();
        for (const [name, value] of [
          ['indexedDB', storage.idb.factory],
          ['localStorage', storage.local],
          ['sessionStorage', storage.session],
        ] as const) {
          Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
        }
        Object.defineProperty(document, 'referrer', { value: referrer, configurable: true });
        return setWindowUrl(href, state);
      };

      openTab(`${APP}/`);
      const { signer } = attachTab(null);
      const appKey = await signer.ensureKey();
      if (appKey.status !== 'ready') {
        throw new Error('expected key');
      }
      const enrolled = new Set([await computeBrowserDeviceKeyJkt(appKey.key.publicJwk)]);
      const nonce = signEdgeNonce(NONCE_SECRET, Math.floor(Date.now() / 1000));
      let credentialFresh = false;
      let pendingState = '';
      const ticketBodies: string[] = [];
      const jktOf = async (url: URL) => {
        const proof = url.searchParams.get(DEVICE_BINDING_QUERY_PARAM);
        return proof ? (await verifyEs384Proof(proof)).jkt : null;
      };

      const calls = serve({
        'GET /environment': () => makeJsonResponse(makeEnvPayload('enforce')),
        'GET /client': async ({ url }) => {
          if (!credentialFresh) {
            return credentialInvalid();
          }
          const jkt = await jktOf(url);
          return makeJsonResponse({
            response: makeClientPayload({
              id: 'client_shared',
              sessionIds: ['sess_shared'],
              deviceBinding: {
                key: !jkt ? 'none' : enrolled.has(jkt) ? 'enrolled' : 'unknown',
                frontend_api_key: false,
              },
            }),
          });
        },
        [DISCOVER]: async ({ url, body }) => {
          const isEnrolled = enrolled.has((await jktOf(url))!);
          const form = new URLSearchParams(body);
          if (form.has('ticket')) {
            ticketBodies.push(body);
            expect(isEnrolled).toBe(true);
            return discovery({
              action: 'return',
              redirect_url: `${ADMIN}/#__clerk_key_state=${pendingState}&__clerk_key_code=code_for_b`,
            })();
          }
          if (isEnrolled) {
            return discovery({ action: 'resume', session_id: 'sess_shared' })();
          }
          pendingState = form.get('__clerk_key_state') ?? '';
          return discovery({
            action: 'sponsor',
            sponsor_origin: APP,
            ...(pendingState ? { ticket: 'ticket_for_a' } : {}),
          })();
        },
        [tokensOf('sess_shared')]: async ({ url }) => {
          const { payload, jkt } = await verifyEs384Proof(url.searchParams.get(DEVICE_BINDING_QUERY_PARAM)!);
          expect(enrolled.has(jkt)).toBe(true);
          if (payload.nonce !== nonce) {
            return makeErrorResponse('device_binding_nonce_required', 401, { nonce });
          }
          credentialFresh = true;
          return token();
        },
        [KEYS]: async ({ url, body }) => {
          expect(body).toBe('code=code_for_b');
          const jkt = (await jktOf(url))!;
          enrolled.add(jkt);
          return makeJsonResponse({ object: 'device_binding_key', jkt, origin: ADMIN, enrolled: true });
        },
      });

      try {
        const firstB = openTab(`${ADMIN}/settings?k=1#sec`, '', { tab: 'b' });
        await expect(new Clerk(PUBLISHABLE_KEY).load()).resolves.toBeUndefined();
        expect(firstB.locationObj.href).toBe(`${APP}/#__clerk_key_ticket=ticket_for_a`);

        calls.length = 0;
        const visitA = openTab(firstB.locationObj.href, `${ADMIN}/`);
        const clerkA = new Clerk(PUBLISHABLE_KEY);
        const statusesA: string[] = [];
        clerkA.on('status', status => statusesA.push(status));
        await clerkA.load();
        expect(clerkA.session?.id).toBe('sess_shared');
        expect(visitA.locationObj.replace).toHaveBeenCalledTimes(1);
        expect(statusesA).not.toContain('ready');
        const returnUrl = visitA.locationObj.replace.mock.calls[0][0] as string;
        expect(returnUrl).toBe(`${ADMIN}/#__clerk_key_state=${pendingState}&__clerk_key_code=code_for_b`);
        expect(visitA.locationObj.href).toBe(`${APP}/`);
        expect(ticketBodies).toEqual(['ticket=ticket_for_a']);
        expect(calls.indexOf(tokensOf('sess_shared'))).toBeLessThan(calls.lastIndexOf(DISCOVER));
        expect(calls.some(c => c.includes('/reset') || c.includes('/approve') || c.includes('/link'))).toBe(false);

        calls.length = 0;
        const secondB = openTab(returnUrl, `${APP}/`);
        const clerkB = new Clerk(PUBLISHABLE_KEY);
        await clerkB.load();
        expect(count(calls, KEYS)).toBe(1);
        expect(enrolled.size).toBe(2);
        expect(secondB.locationObj.replace).toHaveBeenCalledTimes(1);
        expect(secondB.locationObj.replace.mock.calls[0][0]).toBe(`${ADMIN}/settings?k=1#sec`);

        const restoredB = openTab(`${ADMIN}/settings?k=1#sec`, `${APP}/`);
        const clerkBRestored = new Clerk(PUBLISHABLE_KEY);
        await clerkBRestored.load();
        await new Promise(resolve => setTimeout(resolve, 10));
        expect(clerkBRestored.client?.deviceBinding?.key).toBe('enrolled');
        expect(clerkBRestored.session?.id).toBe('sess_shared');
        expect(restoredB.locationObj.href).toBe(`${ADMIN}/settings?k=1#sec`);
        expect(restoredB.locationObj.replace).not.toHaveBeenCalled();
        Client.clearInstance();
      } finally {
        if (originalReferrer) {
          Object.defineProperty(document, 'referrer', originalReferrer);
        } else {
          delete (document as unknown as Record<string, unknown>).referrer;
        }
      }
    });
  });

  describe('session choice during recovery', () => {
    const twoSessions = ['sess_1', 'sess_2'];

    it.each([
      ['the session in the path', '/client/sessions/sess_x/touch', {}, 'sess_x'],
      ['the session in the query', '/me', { search: { _clerk_session_id: 'sess_y' } }, 'sess_y'],
      ['the session set on the request', '/me', { sessionId: 'sess_z' }, 'sess_z'],
    ])('lets %s win over the selected one', async (_, path, init, expected) => {
      const { fapi } = attachTab(boundClient('a', twoSessions, null), { getSessionId: () => 'sess_2' });
      const original = `POST ${path}`;
      const calls = serve({
        [original]: ({ call }) => (call === 1 ? credentialInvalid() : ok()),
        [tokensOf(expected)]: token,
      });
      const res = await fapi.request({ method: 'POST', path, body: {} as any, ...init });
      expect(res.status).toBe(200);
      expect(calls).toEqual([original, tokensOf(expected), original]);
    });

    it.each([
      ['uses the selected session', boundClient('a', twoSessions, 'sess_1'), 'sess_2', 'sess_2'],
      ['uses the last-active session', boundClient('a', twoSessions, 'sess_2'), undefined, 'sess_2'],
      ['uses the only session', boundClient('a', ['sess_1'], null), undefined, 'sess_1'],
    ])('%s', async (_, client, selected, expected) => {
      const { send } = attachTab(client, { getSessionId: () => selected });
      const calls = serve({
        'GET /client': ({ call }) => (call === 1 ? credentialInvalid() : ok()),
        [tokensOf(expected)]: token,
      });
      expect((await send('GET', '/client')).status).toBe(200);
      expect(calls).toEqual(['GET /client', tokensOf(expected), 'GET /client']);
    });

    it('asks discovery and stops on unavailable when two sessions are open and none is selected', async () => {
      const { send } = attachTab(boundClient('a', twoSessions, null), { getSessionId: () => undefined });
      const calls = serve({
        'GET /client': credentialInvalid,
        [DISCOVER]: discovery({ action: 'unavailable' }),
        [tokensOf('sess_1')]: token,
      });
      expect((await send('GET', '/client')).status).toBe(401);
      expect(calls).toEqual(['GET /client', DISCOVER]);
    });

    async function loadWithTwoSessions() {
      vi.spyOn(document, 'hasFocus').mockReturnValue(true);
      let expired = false;
      const payload = () => ({
        ...makeClientPayload({
          id: 'client_two',
          sessionIds: twoSessions,
          deviceBinding: { key: 'enrolled', frontend_api_key: false },
        }),
        last_active_session_id: null,
      });
      const renew = () => {
        expired = false;
        return token();
      };
      const touched = () => makeJsonResponse({ response: payload().sessions[1], client: payload() });
      const loaded = await loadClerk({
        client: () => (expired ? credentialInvalid() : makeJsonResponse({ response: payload() })),
        routes: {
          [DISCOVER]: discovery({ action: 'unavailable' }),
          [tokensOf('sess_1')]: renew,
          [tokensOf('sess_2')]: renew,
          'POST /client/sessions/sess_1/touch': () =>
            makeJsonResponse({ response: payload().sessions[0], client: payload() }),
          'POST /client/sessions/sess_2/touch': touched,
        },
      });
      return {
        ...loaded,
        expire: () => {
          expired = true;
          loaded.calls.length = 0;
        },
      };
    }

    it('does not treat the default session of Clerk as a choice', async () => {
      const { clerk, calls, unauthenticated, expire } = await loadWithTwoSessions();
      expect(clerk.session?.id).toBe('sess_1');

      expire();
      await expect(clerk.client!.reload()).rejects.toMatchObject({ status: 401 });
      expect(calls).toEqual(['GET /client', DISCOVER]);
      expect(unauthenticated).not.toHaveBeenCalled();
      expect(clerk.session?.id).toBe('sess_1');
    });

    it.each(twoSessions)('uses %s once the app selected it', async selected => {
      const { clerk, calls, expire } = await loadWithTwoSessions();
      await clerk.setActive({ session: selected });
      expect(clerk.session?.id).toBe(selected);

      expire();
      await clerk.client!.reload();
      expect(calls).toEqual(['GET /client', tokensOf(selected), 'GET /client']);
    });
  });

  describe('proof_invalid and nonce retries', () => {
    const serverTime = 1_797_292_800;

    it.each([
      ['exactly 300 seconds behind', -300, 1],
      ['301 seconds behind', -301, 2],
      ['10 seconds behind', -10, 1],
      ['10 seconds ahead', 10, 1],
      ['exactly 30 seconds ahead', 30, 1],
      ['31 seconds ahead', 31, 2],
    ])('sends a mutation signed %s the right number of times', async (_, offset, sent) => {
      const { send } = attachTab(boundClient('a'), { now: () => (serverTime + offset) * 1000 });
      const calls = serve({
        [PASSKEYS]: ({ call }) =>
          call === 1 ? makeErrorResponse('device_binding_proof_invalid', 401, { server_time: serverTime }) : ok(),
      });
      expect((await send('POST', '/me/passkeys', { body: {} })).status).toBe(sent === 2 ? 200 : 401);
      expect(calls).toHaveLength(sent);
    });

    it.each([
      ['a mutation', '/me/passkeys', 1],
      ['a template token', '/client/sessions/sess_a/tokens/custom', 1],
      ['the session tokens route', '/client/sessions/sess_a/tokens', 2],
    ])('answers a nonce challenge on %s only where the edge renews', async (_, path, sent) => {
      const { send } = attachTab(boundClient('a'));
      const calls = serve({
        [`POST ${path}`]: ({ call }) =>
          call === 1 ? makeErrorResponse('device_binding_nonce_required', 401, { nonce: 'fresh_nonce' }) : token(),
      });
      await send('POST', path, { body: {} });
      expect(calls).toHaveLength(sent);
    });
  });

  describe('a terminal binding 401 never signs the user out', () => {
    const proofInvalid = (skew = 0) =>
      makeErrorResponse('device_binding_proof_invalid', 401, { server_time: Math.floor(Date.now() / 1000) + skew });

    it('classifies the last response after both retries are spent', async () => {
      const { calls, unauthenticated } = await loadClerk({
        routes: {
          [tokensOf('sess_base')]: ({ call }) =>
            call === 1
              ? makeErrorResponse('device_binding_nonce_required', 401, { nonce: 'fresh_nonce' })
              : proofInvalid(600 * (call - 1)),
        },
      });
      const { BaseResource } = await import('../resources/Base');
      await expect(
        BaseResource._fetch({ method: 'POST', path: '/client/sessions/sess_base/tokens', body: {} as any }),
      ).rejects.toMatchObject({ status: 401, errors: [{ code: 'device_binding_proof_invalid' }] });

      expect(calls).toEqual(Array(3).fill(tokensOf('sess_base')));
      expect(unauthenticated).not.toHaveBeenCalled();
    });

    const touches: Array<[string, (clerk: Clerk) => Promise<unknown>]> = [
      ['setActive with navigation', clerk => clerk.setActive({ session: 'sess_base', navigate: () => {} })],
      ['setActive without navigation', clerk => clerk.setActive({ session: 'sess_base' })],
    ];

    it.each([
      ['keeps the session on a binding 401', 'device_binding_credential_invalid', 0],
      ['still handles any other 401', 'authentication_invalid', 1],
    ])('%s from the focus touch', async (_, code, handled) => {
      const warn = vi.spyOn(debugLogger, 'warn').mockImplementation(() => {});
      const { calls, unauthenticated } = await loadClerk({
        routes: {
          'POST /client/sessions/sess_base/touch': () => makeErrorResponse(code),
          [tokensOf('sess_base')]: () => makeErrorResponse(code),
        },
      });
      window.dispatchEvent(new Event('focus'));

      await vi.waitFor(() => expect(calls).toContain('POST /client/sessions/sess_base/touch'));
      await vi.waitFor(() =>
        handled
          ? expect(unauthenticated).toHaveBeenCalled()
          : expect(warn).toHaveBeenCalledWith('Session touch on page focus failed', expect.anything(), 'clerk'),
      );
      expect(unauthenticated.mock.calls.length > 0).toBe(handled > 0);
      expect(calls).not.toContain(DISCOVER);
    });

    it.each(touches)('rejects %s on a binding 401 without signing out', async (_, touch) => {
      vi.spyOn(document, 'hasFocus').mockReturnValue(true);
      const { clerk, calls, unauthenticated } = await loadClerk({
        routes: {
          'POST /client/sessions/sess_base/touch': () => makeErrorResponse('device_binding_proof_replayed'),
          [tokensOf('sess_base')]: token,
        },
      });
      await expect(touch(clerk)).rejects.toMatchObject({ errors: [{ code: 'device_binding_proof_replayed' }] });
      expect(calls).toEqual(['POST /client/sessions/sess_base/touch']);
      expect(unauthenticated).not.toHaveBeenCalled();
      expect(clerk.session?.id).toBe('sess_base');
    });

    it.each(touches)('still handles any other 401 from %s', async (_, touch) => {
      vi.spyOn(document, 'hasFocus').mockReturnValue(true);
      const { clerk, unauthenticated } = await loadClerk({
        routes: {
          'POST /client/sessions/sess_base/touch': () => makeErrorResponse('authentication_invalid'),
          [tokensOf('sess_base')]: token,
        },
      });
      await touch(clerk);
      expect(unauthenticated).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['native', 'enforce'],
      ['disabled', 'off'],
    ] as const)(
      'skips handleUnauthenticated on device_binding 401s even for a %s instance, while still handling non-binding 401s',
      async (kind, mode) => {
        const { clerk, calls, unauthenticated } = await loadClerk({
          mode,
          routes: {
            [PASSKEYS]: credentialInvalid,
            'POST /me/other': () => makeErrorResponse('authentication_invalid'),
          },
        });
        if (kind === 'native') {
          clerk.__internal_onBeforeFetch(({ headers }) => {
            headers.set('dpop', 'native_proof');
          });
        }
        const { BaseResource } = await import('../resources/Base');
        await expect(
          BaseResource._fetch({ method: 'POST', path: '/me/passkeys', body: {} as any }),
        ).rejects.toMatchObject({ status: 401 });
        expect(calls).toEqual([PASSKEYS]);
        expect(unauthenticated).not.toHaveBeenCalled();

        await expect(BaseResource._fetch({ method: 'POST', path: '/me/other', body: {} as any })).rejects.toMatchObject(
          { status: 401 },
        );
        expect(unauthenticated).toHaveBeenCalledTimes(1);
      },
    );

    it('auto-resets once on confirm_reset during Clerk.load so the app resolves signed-out without looping', async () => {
      let resetDone = false;
      let resetCalls = 0;
      const calls = serve({
        'GET /environment': () => makeJsonResponse(makeEnvPayload('enforce')),
        'GET /client': () =>
          resetDone
            ? makeJsonResponse({
                response: makeClientPayload({ id: 'client_after_reset', sessionIds: [], deviceBinding: null }),
              })
            : credentialInvalid(),
        [DISCOVER]: discovery({ action: 'confirm_reset' }),
        [RESET]: () => {
          resetCalls++;
          resetDone = true;
          return makeJsonResponse({ object: 'device_binding_reset', reset: true });
        },
      });
      const clerk = new Clerk(PUBLISHABLE_KEY);
      await clerk.load();
      expect(resetCalls).toBe(1);
      expect(clerk.client?.id).toBe('client_after_reset');
      expect(clerk.session).toBeNull();
      expect(count(calls, RESET)).toBe(1);

      // Even if reset fails to clear the 401, Clerk.load caps confirm_reset auto-reset to once per load
      Client.clearInstance();
      (Environment as unknown as { instance: Environment | undefined }).instance = undefined;
      let stuckResetCalls = 0;
      serve({
        'GET /environment': () => makeJsonResponse(makeEnvPayload('enforce')),
        'GET /client': () => credentialInvalid(),
        [DISCOVER]: discovery({ action: 'confirm_reset' }),
        [RESET]: () => {
          stuckResetCalls++;
          return makeJsonResponse({ object: 'device_binding_reset', reset: true });
        },
      });
      const stuckClerk = new Clerk(PUBLISHABLE_KEY);
      await expect(stuckClerk.load()).rejects.toMatchObject({ status: 401 });
      expect(stuckResetCalls).toBe(1);
    });

    it('keeps replaced when discover resumes an unknown session on the same clientId and never replays mutations', async () => {
      const { tab, send } = attachTab(boundClient('a', ['sess_old'], 'sess_old'), {
        getSessionId: () => 'sess_old',
        applyClient: () => {},
      });
      const calls = serve({
        [PASSKEYS]: credentialInvalid,
        'POST /me/second': credentialInvalid,
        [tokensOf('sess_old')]: () => makeErrorResponse('resource_not_found', 404),
        [DISCOVER]: discovery({ action: 'resume', session_id: 'sess_unknown_other_tab' }),
        [tokensOf('sess_unknown_other_tab')]: token,
        'GET /client': () =>
          makeJsonResponse({
            response: makeClientPayload({
              id: 'client_a',
              sessionIds: ['sess_unknown_other_tab'],
              deviceBinding: { key: 'enrolled', frontend_api_key: false },
            }),
          }),
      });

      const first = await send('POST', '/me/passkeys', { body: {} });
      expect(first.status).toBe(401);
      expect(count(calls, PASSKEYS)).toBe(1);
      expect(count(calls, tokensOf('sess_unknown_other_tab'))).toBe(1);
      expect(count(calls, 'GET /client')).toBe(1);

      // A second mutation dispatched before the client updated must not see a bumped renewal generation
      tab.client = boundClient('a', ['sess_old'], 'sess_old');
      const second = await send('POST', '/me/second', { body: {} });
      expect(second.status).toBe(401);
      expect(count(calls, 'POST /me/second')).toBe(1);
    });

    it('never replays a staggered second mutation after the first resumes an unknown session and refreshes the same client', async () => {
      const delayedSecond = gate();
      const { tab, send } = attachTab(boundClient('a', ['sess_old'], 'sess_old'), {
        getSessionId: () => tab.client?.lastActiveSessionId ?? undefined,
        applyClient: data => {
          tab.client = boundClient(
            'a',
            data.sessions.map(s => s.id),
            data.last_active_session_id,
          );
        },
      });
      const calls = serve({
        [PASSKEYS]: credentialInvalid,
        'POST /me/second': async ({ call }) => {
          if (call === 1) {
            await delayedSecond.opened;
            return credentialInvalid();
          }
          return ok();
        },
        [tokensOf('sess_old')]: () => makeErrorResponse('resource_not_found', 404),
        [DISCOVER]: discovery({ action: 'resume', session_id: 'sess_unknown_b' }),
        [tokensOf('sess_unknown_b')]: token,
        'GET /client': () =>
          makeJsonResponse({
            response: makeClientPayload({
              id: 'client_a',
              sessionIds: ['sess_unknown_b'],
              deviceBinding: { key: 'enrolled', frontend_api_key: false },
            }),
          }),
      });

      const firstReq = send('POST', '/me/passkeys', { body: {} });
      const secondReq = send('POST', '/me/second', { body: {} });

      expect((await firstReq).status).toBe(401);
      expect(tab.client?.signedInSessions.map(s => s.id)).toEqual(['sess_unknown_b']);

      delayedSecond.open();
      expect((await secondReq).status).toBe(401);
      expect(count(calls, PASSKEYS)).toBe(1);
      expect(count(calls, 'POST /me/second')).toBe(1);
    });

    it('does not navigate for a precomputed recovery approval if mode switches to observe while loadKeyJkt is pending', async () => {
      let enforced = true;
      const navigate = vi.fn();
      const { send } = attachTab(boundClient('a', ['sess_a'], 'sess_a'), {
        isEnrollmentEnabled: () => enforced,
        navigate,
      });
      setWindowUrl('https://admin.example.com/dashboard');
      const holdDigest = gate();
      const origDigest = crypto.subtle.digest.bind(crypto.subtle);
      let firstDigest = true;
      vi.spyOn(crypto.subtle, 'digest').mockImplementation(async (...args) => {
        if (firstDigest) {
          firstDigest = false;
          enforced = false;
          await holdDigest.opened;
        }
        return origDigest(...args);
      });
      serve({
        [PASSKEYS]: keyMismatch,
        [DISCOVER]: discovery(APPROVE),
      });

      const pending = send('POST', '/me/passkeys', { body: {} });
      await vi.waitFor(() => expect(enforced).toBe(false));
      holdDigest.open();

      expect((await pending).status).toBe(401);
      expect(navigate).not.toHaveBeenCalled();
    });
  });
});
