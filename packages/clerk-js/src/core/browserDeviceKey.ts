export const DEVICE_BINDING_QUERY_PARAM = '__clerk_dpop';
export const DEVICE_BINDING_NONE_QUERY_PARAM = '__clerk_dpop_none';
export const DEVICE_BINDING_NONE_VALUE = '1';
export const DEVICE_BINDING_DB_NAME = '__clerk_device_binding';
export const DEVICE_BINDING_STORE_NAME = 'keys';
export const DEVICE_BINDING_LOCK_PREFIX = '__clerk_device_binding:';
export const KEY_LIMIT_MS = 5_000;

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

const inProcessLocks = new Map<string, Promise<unknown>>();
let cachedTextEncoder: TextEncoder | undefined;

export function getTextEncoder(): TextEncoder {
  return (cachedTextEncoder ??= new TextEncoder());
}

export function tryGlobal<T>(fn: () => T | undefined): T | null {
  try {
    return fn() ?? null;
  } catch {
    return null;
  }
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return globalThis.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function jsonToBase64Url(value: unknown): string {
  return bytesToBase64Url(getTextEncoder().encode(JSON.stringify(value)));
}

function generateJti(): string {
  return typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : bytesToBase64Url(globalThis.crypto.getRandomValues(new Uint8Array(16)));
}

function toPublicJwk(v: unknown): BrowserDevicePublicJwk | null {
  const j = v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  return j?.kty === 'EC' &&
    j.crv === 'P-384' &&
    typeof j.x === 'string' &&
    j.x &&
    typeof j.y === 'string' &&
    j.y &&
    !('d' in j)
    ? { kty: 'EC', crv: 'P-384', x: j.x, y: j.y }
    : null;
}

function toKeyRecord(v: unknown): BrowserDeviceKeyRecord | null {
  const r = v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  const publicJwk = r && toPublicJwk(r.publicJwk);
  return publicJwk && r.privateKey && typeof r.privateKey === 'object' && Number.isFinite(r.createdAt)
    ? { privateKey: r.privateKey as CryptoKey, publicJwk, createdAt: r.createdAt as number }
    : null;
}

async function withKeyStore<T>(
  idb: IDBFactory,
  mode: IDBTransactionMode,
  signal: AbortSignal | undefined,
  fn: (store: IDBObjectStore, tx: IDBTransaction, resolve: (v: T) => void, reject: (e?: unknown) => void) => void,
): Promise<T> {
  if (signal?.aborted) {
    throw new Error();
  }
  let db: IDBDatabase | undefined;
  let cancel: (() => void) | undefined;
  let finished = false;
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = idb.open(DEVICE_BINDING_DB_NAME, DEVICE_BINDING_DB_VERSION);
      let tx: IDBTransaction | undefined;
      cancel = () => {
        tryGlobal(() => (tx ?? req.transaction)?.abort());
        reject(new Error());
      };
      signal?.addEventListener('abort', cancel);
      req.onupgradeneeded = () => {
        if (finished) {
          req.transaction?.abort();
        } else if (!req.result.objectStoreNames.contains(DEVICE_BINDING_STORE_NAME)) {
          req.result.createObjectStore(DEVICE_BINDING_STORE_NAME);
        }
      };
      req.onsuccess = () => {
        const openDb = req.result;
        if (finished) {
          openDb.close();
          return;
        }
        db = openDb;
        openDb.onversionchange = () => openDb.close();
        try {
          tx = openDb.transaction(DEVICE_BINDING_STORE_NAME, mode);
          fn(tx.objectStore(DEVICE_BINDING_STORE_NAME), tx, resolve, reject);
        } catch {
          reject(new Error());
        }
      };
      req.onerror = () => reject(req.error ?? new Error());
      req.onblocked = () => reject(new Error());
    });
  } finally {
    finished = true;
    if (cancel) {
      signal?.removeEventListener('abort', cancel);
    }
    db?.close();
  }
}

export function readKeyRecord(
  idb: IDBFactory,
  frontendApi: string,
  signal?: AbortSignal,
): Promise<BrowserDeviceKeyRecord | null> {
  return withKeyStore(idb, 'readonly', signal, (store, tx, resolve, reject) => {
    const req = store.get(frontendApi);
    req.onsuccess = () => resolve(toKeyRecord(req.result));
    req.onerror = () => reject(req.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function insertKeyRecordIfAbsent(
  idb: IDBFactory,
  frontendApi: string,
  record: BrowserDeviceKeyRecord,
  signal?: AbortSignal,
): Promise<boolean> {
  return withKeyStore(idb, 'readwrite', signal, (store, tx, resolve, reject) => {
    const req = store.add(record, frontendApi);
    const onErr = (err: DOMException | Error | null, ev?: Event) => {
      if (err?.name === 'ConstraintError') {
        ev?.preventDefault?.();
        ev?.stopPropagation?.();
        resolve(false);
      } else {
        reject(err);
      }
    };
    req.onerror = ev => onErr(req.error ?? tx.error, ev);
    tx.oncomplete = () => resolve(true);
    tx.onerror = tx.onabort = ev => onErr(tx.error ?? req.error, ev);
  });
}

async function withNamedLock<T>(lockName: string, fn: () => Promise<T>): Promise<T> {
  const locks = tryGlobal(() => globalThis.navigator?.locks);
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
    }
  }
  const previous = inProcessLocks.get(lockName) ?? Promise.resolve();
  let release!: () => void;
  const chained = previous.then(
    () =>
      new Promise<void>(resolve => {
        release = resolve;
      }),
  );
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

export async function withDeviceKeyLock<T>(
  frontendApi: string,
  run: (controller: AbortController) => Promise<T>,
  options?: {
    timeoutMs?: number;
    workTimeoutMs?: number;
    beforeLock?: (signal: AbortSignal) => Promise<T | null>;
  },
): Promise<T | null> {
  const controller = new AbortController();
  let expire!: () => void;
  const timedOut = new Promise<null>(resolve => {
    expire = () => {
      controller.abort();
      resolve(null);
    };
  });
  let timer = setTimeout(expire, options?.timeoutMs ?? KEY_LIMIT_MS);
  const locked = () =>
    withNamedLock(`${DEVICE_BINDING_LOCK_PREFIX}${frontendApi}`, () => {
      if (controller.signal.aborted) {
        return Promise.resolve(null);
      }
      if (options?.workTimeoutMs !== undefined) {
        clearTimeout(timer);
        timer = setTimeout(expire, options.workTimeoutMs);
      }
      return Promise.race([run(controller), timedOut]);
    });
  try {
    const beforeLock = options?.beforeLock;
    const work = beforeLock ? (async () => (await beforeLock(controller.signal)) ?? (await locked()))() : locked();
    return await Promise.race([work, timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

export const failCannotProve = (reason: CannotProveReason): BrowserDeviceSignerSettledState => ({
  status: 'cannot_prove',
  reason,
});

export function readExistingKeyRecord(frontendApi: string): Promise<BrowserDeviceKeyRecord | null> {
  const idb = tryGlobal(() =>
    typeof globalThis.crypto?.subtle?.sign === 'function' ? globalThis.indexedDB : undefined,
  );
  return idb?.open ? readKeyRecord(idb, frontendApi).catch(() => null) : Promise.resolve(null);
}

export async function loadOrCreateKey(
  frontendApi: string,
  now: () => number,
  timeoutMs = KEY_LIMIT_MS,
): Promise<BrowserDeviceSignerSettledState> {
  const subtle = tryGlobal(() => globalThis.crypto?.subtle);
  if (!subtle?.generateKey || !subtle.sign) {
    return failCannotProve('crypto_unavailable');
  }
  const idb = tryGlobal(() => globalThis.indexedDB);
  if (!idb?.open) {
    return failCannotProve('storage_unavailable');
  }

  const unavailable = failCannotProve('storage_unavailable');
  const tryRead = async (signal: AbortSignal): Promise<BrowserDeviceSignerSettledState | null> => {
    try {
      const existing = await readKeyRecord(idb, frontendApi, signal);
      return existing ? { status: 'ready', key: existing } : null;
    } catch {
      return unavailable;
    }
  };

  const create = async ({ signal }: AbortController): Promise<BrowserDeviceSignerSettledState> => {
    const inside = await tryRead(signal);
    if (inside) {
      return inside;
    }

    let record: BrowserDeviceKeyRecord;
    try {
      const keyPair = await subtle.generateKey(ECDSA_KEY_GEN_PARAMS, false, ['sign', 'verify']);
      if (signal.aborted) {
        return unavailable;
      }
      const publicJwk = toPublicJwk(await subtle.exportKey('jwk', keyPair.publicKey));
      if (!publicJwk || !keyPair.privateKey) {
        return failCannotProve('key_generation_failed');
      }
      record = { privateKey: keyPair.privateKey, publicJwk, createdAt: now() };
    } catch {
      return failCannotProve('key_generation_failed');
    }

    try {
      if (await insertKeyRecordIfAbsent(idb, frontendApi, record, signal)) {
        return { status: 'ready', key: record };
      }
    } catch {
      return failCannotProve('key_storage_failed');
    }

    return (await tryRead(signal)) ?? failCannotProve('key_storage_failed');
  };

  return (await withDeviceKeyLock(frontendApi, create, { timeoutMs, beforeLock: tryRead })) ?? unavailable;
}

export function redactDeviceBindingSecrets(value: string, proofs?: ReadonlySet<string>): string {
  let result = value
    .replace(/([?#])(?:(?:__clerk_dpop|__clerk_key_\w+)=[^&\s#'")\]}>]*&)+/g, '$1')
    .replace(/([?&#])?(?:__clerk_dpop|__clerk_key_\w+)(?:=|%3D)[^&\s#'")\]}>]*/gi, (_, p) => (p ? '' : '[REDACTED]'));
  if (proofs) {
    for (const proof of proofs) {
      if (proof) {
        result = result.split(proof).join('[REDACTED]');
      }
    }
  }
  return result;
}

export async function signBrowserDeviceProof(
  key: BrowserDeviceKeyRecord,
  input: BrowserDeviceProofInput,
): Promise<string> {
  const subtle = tryGlobal(() => globalThis.crypto?.subtle);
  if (!subtle) {
    throw new Error('crypto_unavailable');
  }
  const { kty, crv, x, y } = key.publicJwk;
  const signingInput = `${jsonToBase64Url({ typ: 'dpop+jwt', alg: 'ES384', jwk: { kty, crv, x, y } })}.${jsonToBase64Url(
    {
      jti: generateJti(),
      htm: input.method,
      htu: `${input.url.origin}${input.url.pathname}`,
      iat: Math.floor(input.timeMs / 1000),
      ...(input.nonce ? { nonce: input.nonce } : {}),
    },
  )}`;
  return `${signingInput}.${bytesToBase64Url(new Uint8Array(await subtle.sign(ECDSA_SIGN_PARAMS, key.privateKey, getTextEncoder().encode(signingInput))))}`;
}
