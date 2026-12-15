import type { ClientResource } from '@clerk/shared/types';

import type { BrowserDeviceEnrollmentController } from './browserDeviceEnrollment';
import {
  type FapiClient,
  type FapiFetchAttempt,
  type FapiRequestInit,
  type FapiResponse,
  registerPostBeforeFetch,
} from './fapiClient';

export const DEVICE_BINDING_QUERY_PARAM = '__clerk_dpop';
export const DEVICE_BINDING_NONE_QUERY_PARAM = '__clerk_dpop_none';
export const DEVICE_BINDING_NONE_VALUE = '1';
export const DEVICE_BINDING_DB_NAME = '__clerk_device_binding';
export const DEVICE_BINDING_STORE_NAME = 'keys';
export const DEVICE_BINDING_LOCK_PREFIX = '__clerk_device_binding:';
export const DEVICE_BINDING_NONCE_STORAGE_PREFIX = '__clerk_device_binding_nonce:';
export const DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX = '__clerk_device_binding_enrollment:';

const DEVICE_BINDING_DB_VERSION = 1;
const ECDSA_KEY_GEN_PARAMS: EcKeyGenParams = { name: 'ECDSA', namedCurve: 'P-384' };
const ECDSA_SIGN_PARAMS: EcdsaParams = { name: 'ECDSA', hash: 'SHA-384' };

export type BrowserDevicePublicJwk = {
  readonly kty: 'EC';
  readonly crv: 'P-384';
  readonly x: string;
  readonly y: string;
};

export type BrowserDeviceKeyRecord = {
  readonly privateKey: CryptoKey;
  readonly publicJwk: BrowserDevicePublicJwk;
  readonly createdAt: number;
};

export type CannotProveReason =
  | 'crypto_unavailable'
  | 'storage_unavailable'
  | 'key_generation_failed'
  | 'key_storage_failed'
  | 'sign_failed';

export type BrowserDeviceSignerState =
  | { readonly status: 'uninitialized' }
  | { readonly status: 'loading'; readonly promise: Promise<BrowserDeviceSignerSettledState> }
  | { readonly status: 'ready'; readonly key: BrowserDeviceKeyRecord }
  | { readonly status: 'cannot_prove'; readonly reason: CannotProveReason };

export type BrowserDeviceSignerSettledState = Extract<
  BrowserDeviceSignerState,
  { readonly status: 'ready' | 'cannot_prove' }
>;

export type BrowserDeviceProofInput = {
  readonly method: 'GET' | 'POST';
  readonly url: URL;
  readonly nonce?: string;
  readonly timeMs: number;
};

export type BrowserDeviceProofAttachment =
  | { readonly kind: 'proof'; readonly proof: string }
  | { readonly kind: 'cannot_prove'; readonly reason: CannotProveReason };

export type BrowserDeviceBindingOptions = {
  frontendApi: string;
  isEnabled: () => boolean;
  now?: () => number;
  navigate?: (url: URL) => void;
  onEnrolled?: () => void;
};

type MemoryNonceEntry = {
  readonly nonce: string;
  readonly supersededStorageValue: string | null | undefined;
};

const memoryNonceStore = new Map<string, MemoryNonceEntry>();
const inProcessLocks = new Map<string, Promise<unknown>>();
let cachedTextEncoder: TextEncoder | undefined;

// Constructed lazily inside the guarded signing path so non-browser bundles without TextEncoder load cleanly.
function getTextEncoder(): TextEncoder {
  return (cachedTextEncoder ??= new TextEncoder());
}

export function __internal_resetBrowserDeviceBindingStorage(): void {
  memoryNonceStore.clear();
}

export function isBrowserDeviceBindingRuntime(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    return typeof navigator === 'undefined' || navigator.product !== 'ReactNative';
  } catch {
    return false;
  }
}

function getSubtleCrypto(): SubtleCrypto | null {
  try {
    return globalThis.crypto?.subtle ?? null;
  } catch {
    return null;
  }
}

function getIndexedDB(): IDBFactory | null {
  try {
    return globalThis.indexedDB ?? null;
  } catch {
    return null;
  }
}

function localStorageOrNull(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return globalThis.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function jsonToBase64Url(value: unknown): string {
  return bytesToBase64Url(getTextEncoder().encode(JSON.stringify(value)));
}

function generateJti(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function toPublicJwk(value: unknown): BrowserDevicePublicJwk | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const jwk = value as Record<string, unknown>;
  if (
    jwk.kty !== 'EC' ||
    jwk.crv !== 'P-384' ||
    typeof jwk.x !== 'string' ||
    jwk.x.length === 0 ||
    typeof jwk.y !== 'string' ||
    jwk.y.length === 0 ||
    'd' in jwk
  ) {
    return null;
  }
  return { kty: 'EC', crv: 'P-384', x: jwk.x, y: jwk.y };
}

function toKeyRecord(value: unknown): BrowserDeviceKeyRecord | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const raw = value as Record<string, unknown>;
  const publicJwk = toPublicJwk(raw.publicJwk);
  if (
    !publicJwk ||
    !raw.privateKey ||
    typeof raw.privateKey !== 'object' ||
    typeof raw.createdAt !== 'number' ||
    !Number.isFinite(raw.createdAt)
  ) {
    return null;
  }
  return {
    privateKey: raw.privateKey as CryptoKey,
    publicJwk,
    createdAt: raw.createdAt,
  };
}

function openKeyDatabase(idb: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = idb.open(DEVICE_BINDING_DB_NAME, DEVICE_BINDING_DB_VERSION);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('idb_open_failed'));
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DEVICE_BINDING_STORE_NAME)) {
        db.createObjectStore(DEVICE_BINDING_STORE_NAME);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('idb_open_failed'));
    request.onblocked = () => reject(new Error('idb_blocked'));
  });
}

async function readKeyRecord(idb: IDBFactory, frontendApi: string): Promise<BrowserDeviceKeyRecord | null> {
  const db = await openKeyDatabase(idb);
  try {
    return await new Promise<BrowserDeviceKeyRecord | null>((resolve, reject) => {
      const tx = db.transaction(DEVICE_BINDING_STORE_NAME, 'readonly');
      const store = tx.objectStore(DEVICE_BINDING_STORE_NAME);
      const req = store.get(frontendApi);
      req.onsuccess = () => resolve(toKeyRecord(req.result));
      req.onerror = () => reject(req.error ?? new Error('idb_read_failed'));
      tx.onabort = () => reject(tx.error ?? new Error('idb_read_aborted'));
    });
  } finally {
    db.close();
  }
}

async function insertKeyRecordIfAbsent(
  idb: IDBFactory,
  frontendApi: string,
  record: BrowserDeviceKeyRecord,
): Promise<boolean> {
  const db = await openKeyDatabase(idb);
  try {
    return await new Promise<boolean>((resolve, reject) => {
      let settled = false;
      const finish = (cb: () => void) => {
        if (!settled) {
          settled = true;
          cb();
        }
      };
      const tx = db.transaction(DEVICE_BINDING_STORE_NAME, 'readwrite');
      const store = tx.objectStore(DEVICE_BINDING_STORE_NAME);
      const req = store.add(record, frontendApi);
      const handleError = (err: DOMException | Error | null, event?: Event) => {
        if (err?.name === 'ConstraintError') {
          event?.preventDefault?.();
          event?.stopPropagation?.();
          finish(() => resolve(false));
          return;
        }
        finish(() => reject(err ?? new Error('idb_write_failed')));
      };
      req.onerror = event => handleError(req.error ?? tx.error, event);
      tx.oncomplete = () => finish(() => resolve(true));
      tx.onerror = event => handleError(tx.error ?? req.error, event);
      tx.onabort = event => handleError(tx.error ?? req.error ?? new Error('idb_write_aborted'), event);
    });
  } finally {
    db.close();
  }
}

async function withInProcessLock<T>(lockName: string, fn: () => Promise<T>): Promise<T> {
  const previous = inProcessLocks.get(lockName) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => {
    release = resolve;
  });
  const chained = previous.then(() => current);
  inProcessLocks.set(lockName, chained);
  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (inProcessLocks.get(lockName) === chained) {
      inProcessLocks.delete(lockName);
    }
  }
}

async function withNamedLock<T>(lockName: string, fn: () => Promise<T>): Promise<T> {
  let locks: LockManager | undefined;
  try {
    locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  } catch {
    locks = undefined;
  }
  if (typeof locks?.request === 'function') {
    let acquired = false;
    try {
      return await locks.request(lockName, () => {
        acquired = true;
        return fn();
      });
    } catch (err) {
      if (acquired) {
        throw err;
      }
      // Fall back to in-process serialization when Web Locks rejects (e.g. opaque origin).
    }
  }
  return withInProcessLock(lockName, fn);
}

async function readExistingKey(frontendApi: string): Promise<BrowserDeviceKeyRecord | null> {
  const subtle = getSubtleCrypto();
  const idb = getIndexedDB();
  if (!subtle || typeof subtle.sign !== 'function' || !idb || typeof idb.open !== 'function') {
    return null;
  }
  try {
    return await readKeyRecord(idb, frontendApi);
  } catch {
    return null;
  }
}

async function loadOrCreateKey(frontendApi: string, now: () => number): Promise<BrowserDeviceSignerSettledState> {
  const subtle = getSubtleCrypto();
  if (!subtle || typeof subtle.generateKey !== 'function' || typeof subtle.sign !== 'function') {
    return { status: 'cannot_prove', reason: 'crypto_unavailable' };
  }

  const idb = getIndexedDB();
  if (!idb || typeof idb.open !== 'function') {
    return { status: 'cannot_prove', reason: 'storage_unavailable' };
  }

  try {
    const existing = await readKeyRecord(idb, frontendApi);
    if (existing) {
      return { status: 'ready', key: existing };
    }
  } catch {
    return { status: 'cannot_prove', reason: 'storage_unavailable' };
  }

  const lockName = `${DEVICE_BINDING_LOCK_PREFIX}${frontendApi}`;
  return withNamedLock<BrowserDeviceSignerSettledState>(lockName, async () => {
    try {
      const existing = await readKeyRecord(idb, frontendApi);
      if (existing) {
        return { status: 'ready', key: existing };
      }
    } catch {
      return { status: 'cannot_prove', reason: 'storage_unavailable' };
    }

    let keyPair: CryptoKeyPair;
    let publicJwk: BrowserDevicePublicJwk | null;
    try {
      keyPair = await subtle.generateKey(ECDSA_KEY_GEN_PARAMS, false, ['sign', 'verify']);
      const exported = await subtle.exportKey('jwk', keyPair.publicKey);
      publicJwk = toPublicJwk(exported);
    } catch {
      return { status: 'cannot_prove', reason: 'key_generation_failed' };
    }

    if (!publicJwk || !keyPair.privateKey) {
      return { status: 'cannot_prove', reason: 'key_generation_failed' };
    }

    const record: BrowserDeviceKeyRecord = {
      privateKey: keyPair.privateKey,
      publicJwk,
      createdAt: now(),
    };

    let inserted: boolean;
    try {
      inserted = await insertKeyRecordIfAbsent(idb, frontendApi, record);
    } catch {
      return { status: 'cannot_prove', reason: 'key_storage_failed' };
    }

    if (inserted) {
      return { status: 'ready', key: record };
    }

    try {
      const winner = await readKeyRecord(idb, frontendApi);
      if (winner) {
        return { status: 'ready', key: winner };
      }
    } catch {
      return { status: 'cannot_prove', reason: 'storage_unavailable' };
    }

    return { status: 'cannot_prove', reason: 'key_storage_failed' };
  });
}

export function createBrowserDeviceNonceStore(frontendApi: string) {
  const storageKey = `${DEVICE_BINDING_NONCE_STORAGE_PREFIX}${frontendApi}`;

  function readStorageValue(): { ok: boolean; value: string | null } {
    try {
      const storage = localStorageOrNull();
      if (!storage) {
        return { ok: false, value: null };
      }
      return { ok: true, value: storage.getItem(storageKey) };
    } catch {
      return { ok: false, value: null };
    }
  }

  function read(): string | undefined {
    const stored = readStorageValue();
    const fallback = memoryNonceStore.get(storageKey);

    if (fallback) {
      // Prefer the newer in-memory nonce while localStorage still holds the stale value from before the failed write.
      if (
        stored.ok &&
        typeof stored.value === 'string' &&
        stored.value.length > 0 &&
        fallback.supersededStorageValue !== undefined &&
        stored.value !== fallback.supersededStorageValue
      ) {
        memoryNonceStore.delete(storageKey);
        return stored.value;
      }
      return fallback.nonce;
    }

    return stored.ok && typeof stored.value === 'string' && stored.value.length > 0 ? stored.value : undefined;
  }

  function write(nonce: string): void {
    if (!nonce) {
      return;
    }
    try {
      const storage = localStorageOrNull();
      if (storage) {
        storage.setItem(storageKey, nonce);
        memoryNonceStore.delete(storageKey);
        return;
      }
    } catch {
      // Blocked or full storage falls back to in-memory map.
    }
    const stored = readStorageValue();
    memoryNonceStore.set(storageKey, {
      nonce,
      supersededStorageValue: stored.ok ? stored.value : undefined,
    });
  }

  return { storageKey, read, write };
}

export async function signBrowserDeviceProof(
  key: BrowserDeviceKeyRecord,
  input: BrowserDeviceProofInput,
): Promise<string> {
  const subtle = getSubtleCrypto();
  if (!subtle) {
    throw new Error('crypto_unavailable');
  }

  const header = {
    typ: 'dpop+jwt',
    alg: 'ES384',
    jwk: {
      kty: key.publicJwk.kty,
      crv: key.publicJwk.crv,
      x: key.publicJwk.x,
      y: key.publicJwk.y,
    },
  };

  const payload: {
    jti: string;
    htm: 'GET' | 'POST';
    htu: string;
    iat: number;
    nonce?: string;
  } = {
    jti: generateJti(),
    htm: input.method,
    htu: `${input.url.origin}${input.url.pathname}`,
    iat: Math.floor(input.timeMs / 1000),
  };

  if (input.nonce) {
    payload.nonce = input.nonce;
  }

  const signingInput = `${jsonToBase64Url(header)}.${jsonToBase64Url(payload)}`;
  const signature = await subtle.sign(ECDSA_SIGN_PARAMS, key.privateKey, getTextEncoder().encode(signingInput));
  return `${signingInput}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

export function applyBrowserDeviceProofAttachment(url: URL, attachment: BrowserDeviceProofAttachment): void {
  if (attachment.kind === 'proof') {
    url.searchParams.delete(DEVICE_BINDING_NONE_QUERY_PARAM);
    url.searchParams.set(DEVICE_BINDING_QUERY_PARAM, attachment.proof);
    return;
  }
  url.searchParams.delete(DEVICE_BINDING_QUERY_PARAM);
  url.searchParams.set(DEVICE_BINDING_NONE_QUERY_PARAM, DEVICE_BINDING_NONE_VALUE);
}

function extractNonceFromResponse(response: FapiResponse<unknown> | undefined): string | undefined {
  if (!response?.ok || !response.payload || typeof response.payload !== 'object') {
    return undefined;
  }
  const payload = response.payload as unknown as Record<string, unknown>;
  if (typeof payload.device_binding_nonce === 'string' && payload.device_binding_nonce.length > 0) {
    return payload.device_binding_nonce;
  }
  const nested = payload.response;
  if (nested && typeof nested === 'object') {
    const nestedNonce = (nested as Record<string, unknown>).device_binding_nonce;
    if (typeof nestedNonce === 'string' && nestedNonce.length > 0) {
      return nestedNonce;
    }
  }
  return undefined;
}

export class BrowserDeviceBindingSigner {
  #state: BrowserDeviceSignerState = { status: 'uninitialized' };
  #existingKeyPromise: Promise<BrowserDeviceKeyRecord | null> | null = null;
  nativeObserved = false;
  onClientUpdate: (client: ClientResource | null | undefined) => void = () => {};
  readonly #frontendApi: string;
  readonly #nonceStore: ReturnType<typeof createBrowserDeviceNonceStore>;
  readonly now: () => number;

  constructor(frontendApi: string, options?: { now?: () => number }) {
    this.#frontendApi = frontendApi;
    this.#nonceStore = createBrowserDeviceNonceStore(frontendApi);
    this.now = options?.now ?? Date.now;
  }

  get state(): BrowserDeviceSignerState {
    return this.#state;
  }

  loadExistingKey(): Promise<BrowserDeviceKeyRecord | null> {
    const s = this.#state;
    if (s.status !== 'uninitialized') {
      return s.status === 'ready'
        ? Promise.resolve(s.key)
        : s.status === 'loading'
          ? s.promise.then(r => (r.status === 'ready' ? r.key : null))
          : Promise.resolve(null);
    }
    return (this.#existingKeyPromise ??= readExistingKey(this.#frontendApi)
      .then(key => {
        if (key) {
          this.#state = { status: 'ready', key };
        }
        return key;
      })
      .finally(() => {
        this.#existingKeyPromise = null;
      }));
  }

  ensureKey(): Promise<BrowserDeviceSignerSettledState> {
    if (this.#state.status === 'ready' || this.#state.status === 'cannot_prove') {
      return Promise.resolve(this.#state);
    }
    if (this.#state.status === 'loading') {
      return this.#state.promise;
    }

    const pendingExisting = this.#existingKeyPromise;
    const promise = (
      pendingExisting
        ? pendingExisting.then(existing =>
            existing ? ({ status: 'ready', key: existing } as const) : loadOrCreateKey(this.#frontendApi, this.now),
          )
        : loadOrCreateKey(this.#frontendApi, this.now)
    )
      .catch((): BrowserDeviceSignerSettledState => ({ status: 'cannot_prove', reason: 'storage_unavailable' }))
      .then(settled => {
        this.#state = settled;
        return settled;
      });
    this.#state = { status: 'loading', promise };
    return promise;
  }

  readNonce(): string | undefined {
    return this.#nonceStore.read();
  }

  recordNonce(nonce: string): void {
    this.#nonceStore.write(nonce);
  }

  signProof(key: BrowserDeviceKeyRecord, method: 'GET' | 'POST', url: URL): Promise<string> {
    return signBrowserDeviceProof(key, { method, url, timeMs: this.now() });
  }

  async prepareAttachment(method: 'GET' | 'POST', url: URL): Promise<BrowserDeviceProofAttachment> {
    const settled = await this.ensureKey();
    if (settled.status === 'cannot_prove') {
      return { kind: 'cannot_prove', reason: settled.reason };
    }

    const input: BrowserDeviceProofInput = {
      method,
      url,
      nonce: this.#nonceStore.read(),
      timeMs: this.now(),
    };

    try {
      const proof = await signBrowserDeviceProof(settled.key, input);
      return { kind: 'proof', proof };
    } catch {
      this.#state = { status: 'cannot_prove', reason: 'sign_failed' };
      return { kind: 'cannot_prove', reason: 'sign_failed' };
    }
  }

  async applyToAttempt(attempt: FapiFetchAttempt): Promise<void> {
    if (isNativeDeviceBindingAttempt(attempt)) {
      return;
    }
    const attachment = await this.prepareAttachment(attempt.method, attempt.url);
    applyBrowserDeviceProofAttachment(attempt.url, attachment);
  }
}

function isNativeDeviceBindingAttempt(attempt: FapiFetchAttempt): boolean {
  return attempt.headers.has('dpop') || attempt.url.searchParams.get('_is_native') === '1';
}

export function attachBrowserDeviceBinding(
  fapiClient: FapiClient,
  options: BrowserDeviceBindingOptions,
): BrowserDeviceBindingSigner {
  const signer = new BrowserDeviceBindingSigner(options.frontendApi, { now: options.now });
  const browserSignedRequests = new WeakSet<FapiRequestInit>();

  registerPostBeforeFetch(fapiClient, async (attempt, request) => {
    if (isNativeDeviceBindingAttempt(attempt)) {
      signer.nativeObserved = true;
      return;
    }
    if (!options.isEnabled()) {
      return;
    }
    browserSignedRequests.add(request);
    try {
      await signer.applyToAttempt(attempt);
    } catch {
      applyBrowserDeviceProofAttachment(attempt.url, { kind: 'cannot_prove', reason: 'sign_failed' });
    }
  });

  fapiClient.onAfterResponse((request, response) => {
    if (!options.isEnabled() || !browserSignedRequests.has(request)) {
      return;
    }
    try {
      const nonce = extractNonceFromResponse(response);
      if (nonce) {
        signer.recordNonce(nonce);
      }
    } catch {
      // Nonce capture must never interfere with FAPI responses.
    }
  });

  if (options.navigate) {
    const navigate = options.navigate;
    let enrollmentPromise: Promise<BrowserDeviceEnrollmentController> | null = null;
    const runEnrollment = (fn: (controller: BrowserDeviceEnrollmentController) => Promise<void>) => {
      void (enrollmentPromise ??= import('./browserDeviceEnrollment').then(
        ({ createBrowserDeviceEnrollmentController }) =>
          createBrowserDeviceEnrollmentController(fapiClient, signer, {
            frontendApi: options.frontendApi,
            isEnabled: options.isEnabled,
            now: options.now,
            navigate,
            onEnrolled: options.onEnrolled,
          }),
      ))
        .then(fn)
        .catch(() => {});
    };

    const callbackHref = captureDeviceBindingCallback();
    if (callbackHref) {
      if (callbackHref.includes('__clerk_key_ticket=')) {
        void signer.loadExistingKey().then(existingKey => {
          if (existingKey) {
            runEnrollment(c => c.start(callbackHref));
          }
        });
      } else {
        runEnrollment(c => c.start(callbackHref));
      }
    }

    signer.onClientUpdate = client => {
      if (!options.isEnabled() || !client) {
        return;
      }
      const binding = client.deviceBinding;
      if (binding) {
        if (binding.key === 'unknown' && client.signedInSessions.length > 0) {
          runEnrollment(c => c.onClientUpdate(client));
        }
        return;
      }
      try {
        if (globalThis.sessionStorage?.getItem(`${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${options.frontendApi}`)) {
          runEnrollment(c => c.onClientUpdate(client));
        }
      } catch {
        return;
      }
    };
  }

  return signer;
}

function captureDeviceBindingCallback(): string | null {
  try {
    const href = typeof window !== 'undefined' ? window.location?.href : '';
    if (!href.includes('__clerk_key_')) {
      return null;
    }
    const url = new URL(href);
    const prev = `${url.search}${url.hash}`;
    url.hash = url.hash
      .replace(/(?:^#|&)__clerk_key_ticket=[^&]*/g, m => (m[0] === '#' ? '#' : ''))
      .replace(/^#&/, '#')
      .replace(/^#$/, '');
    url.searchParams.delete('__clerk_key_state');
    url.searchParams.delete('__clerk_key_code');
    url.searchParams.delete('__clerk_key_error');
    if (`${url.search}${url.hash}` === prev) {
      return null;
    }
    window.history?.replaceState?.(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    return href;
  } catch {
    return null;
  }
}
