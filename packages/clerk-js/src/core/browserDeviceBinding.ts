import { isUnauthenticatedError } from '@clerk/shared/error';
import type { ClientJSON, ClientResource } from '@clerk/shared/types';
import { noop, timeLimit } from '@clerk/shared/utils';

import { callbackName, TICKET_PARAM } from './browserDeviceCallback';
import type { BrowserDeviceEnrollmentController } from './browserDeviceEnrollment';
import {
  type BrowserDeviceKeyRecord,
  type BrowserDeviceProofInput,
  type BrowserDevicePublicJwk,
  type BrowserDeviceSignerSettledState,
  type BrowserDeviceSignerState,
  type CannotProveReason,
  DEVICE_BINDING_DB_NAME,
  DEVICE_BINDING_LOCK_PREFIX,
  DEVICE_BINDING_NONE_QUERY_PARAM,
  DEVICE_BINDING_NONE_VALUE,
  DEVICE_BINDING_QUERY_PARAM,
  DEVICE_BINDING_STORE_NAME,
  failCannotProve,
  insertKeyRecordIfAbsent,
  KEY_LIMIT_MS,
  loadOrCreateKey,
  readExistingKeyRecord,
  readKeyRecord,
  signBrowserDeviceProof,
  tryGlobal,
  withNamedLock,
} from './browserDeviceKey';
import { type FapiClient, type FapiFetchAttempt, type FapiRequestInit, registerFetchRecovery } from './fapiClient';

export {
  type BrowserDeviceKeyRecord,
  type BrowserDeviceProofInput,
  type BrowserDevicePublicJwk,
  type BrowserDeviceSignerSettledState,
  type BrowserDeviceSignerState,
  type CannotProveReason,
  DEVICE_BINDING_DB_NAME,
  DEVICE_BINDING_LOCK_PREFIX,
  DEVICE_BINDING_NONE_QUERY_PARAM,
  DEVICE_BINDING_NONE_VALUE,
  DEVICE_BINDING_QUERY_PARAM,
  DEVICE_BINDING_STORE_NAME,
  signBrowserDeviceProof,
};

export const DEVICE_BINDING_NONCE_STORAGE_PREFIX = '__clerk_device_binding_nonce:';
export const DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX = '__clerk_device_binding_enrollment:';

const STORE_LIMIT_MS = 1_000;
const NEEDS_STORED_KEY_RE =
  /^\/client\/(?:sign_(?:in|up)s|device_binding\/(?:discover|keys)|sessions\/[^/]+\/(tokens))\b/;
const KEY_REPLACED = {
  code: 'device_binding_key_mismatch',
  message: 'Device key mismatch',
  long_message: 'Your sign-in changed in another tab. Try again.',
};

const refuseReplacedKey = () =>
  ({
    ok: false,
    status: 401,
    statusText: '',
    headers: new Headers(),
    json: () => Promise.resolve({ errors: [KEY_REPLACED] }),
  }) as unknown as Response;

export type BrowserDeviceProofAttachment =
  | { readonly kind: 'proof'; readonly proof: string }
  | { readonly kind: 'cannot_prove'; readonly reason: CannotProveReason };

export type BrowserDeviceDispatch = {
  readonly key: BrowserDeviceKeyRecord;
  readonly clientId: string | undefined;
  readonly bound: boolean | undefined;
  readonly sessionId: string | undefined;
  readonly signedAt: number;
  readonly generation: number;
};

export type BrowserDeviceRecoveryOutcome =
  | { readonly next: 'stop' }
  | { readonly next: 'retry'; readonly dispatch: BrowserDeviceDispatch | null };

export type BrowserDeviceBindingOptions = {
  frontendApi: string;
  isEnabled: () => boolean;
  isEnrollmentEnabled?: () => boolean;
  now?: () => number;
  navigate?: (url: URL, options?: { replace?: boolean }) => void;
  onEnrolled?: () => void;
  applyClient?: (data: ClientJSON) => void;
  onReset?: () => Promise<unknown>;
  getClient?: () => ClientResource | null | undefined;
  getSessionId?: () => string | undefined;
  getCookieSuffix?: () => string | undefined;
  deadline?: () => number;
  callbackHref?: string | null;
};

type MemoryNonceEntry = {
  readonly nonce: string;
  readonly prev: string | null | undefined;
};

const memoryNonceStore = new Map<string, MemoryNonceEntry>();

export const browserDevice401s = new WeakSet<object>();

export const isSignedOutError = (e: any): boolean => isUnauthenticatedError(e) && !browserDevice401s.has(e);

export function __internal_resetBrowserDeviceBindingStorage(): void {
  memoryNonceStore.clear();
}

export function isBrowserDeviceBindingRuntime(): boolean {
  return Boolean(tryGlobal(() => window && document && navigator?.product !== 'ReactNative'));
}

export function captureDeviceBindingCallback(strip = true): string | null {
  const cleanHref = (href: string) => {
    const u = new URL(href);
    const clean = (raw: string) => {
      const parts = raw
        .slice(1)
        .split('&')
        .filter(p => !callbackName(p, raw[0] === '?'));
      return parts.length ? raw[0] + parts.join('&') : '';
    };
    const s = u.search && clean(u.search);
    const h = u.hash && clean(u.hash);
    return s === u.search && h === u.hash ? null : u.pathname + s + h;
  };
  return tryGlobal(() => {
    const href = window.location.href;
    const rel = cleanHref(href);
    if (rel === null) {
      return undefined;
    }
    if (!strip) {
      return href;
    }
    return (
      tryGlobal(() => {
        window.history.replaceState(window.history.state, '', rel);
        return cleanHref(window.location.href) === null && href;
      }) || ''
    );
  });
}

export function guardDeviceBindingReferrer(fapiClient: FapiClient, active: () => unknown): void {
  fapiClient.onBeforeRequest(req => {
    if (!req.referrerPolicy && active()) {
      req.referrerPolicy = 'origin';
    }
  });
}

const setProofParam = (url: URL, proof?: string): void => {
  const p = url.searchParams;
  p.delete(proof ? DEVICE_BINDING_NONE_QUERY_PARAM : DEVICE_BINDING_QUERY_PARAM);
  p.set(proof ? DEVICE_BINDING_QUERY_PARAM : DEVICE_BINDING_NONE_QUERY_PARAM, proof ?? DEVICE_BINDING_NONE_VALUE);
};

export function applyBrowserDeviceProofAttachment(url: URL, attachment: BrowserDeviceProofAttachment): void {
  setProofParam(url, attachment.kind === 'proof' ? attachment.proof : undefined);
}

const getStoredNonce = (k: string): string | null | undefined => {
  try {
    return localStorage.getItem(k);
  } catch {
    return undefined;
  }
};

const setNonce = (k: string, raw?: string): void => {
  memoryNonceStore.delete(k);
  if (!raw) {
    tryGlobal(() => localStorage.removeItem(k));
  } else if (!tryGlobal(() => (localStorage.setItem(k, raw), 1))) {
    memoryNonceStore.set(k, { nonce: raw, prev: getStoredNonce(k) });
  }
};

export class BrowserDeviceBindingSigner {
  state: BrowserDeviceSignerState = { status: 'uninitialized' };
  #existingKeyPromise: Promise<BrowserDeviceKeyRecord | null> | null = null;
  nativeObserved = false;
  clockOffsetMs = 0;
  generation = 0;
  pending: Promise<void> | null = null;
  handoffNavigating = false;
  onClientUpdate: (client: ClientResource | null | undefined) => void = () => {};
  readonly #frontendApi: string;
  readonly now: () => number;

  constructor(frontendApi: string, options?: { now?: () => number }) {
    this.#frontendApi = frontendApi;
    this.now = options?.now ?? Date.now;
  }

  loadExistingKey(): Promise<BrowserDeviceKeyRecord | null> {
    const s = this.state;
    if (s.status === 'loading') {
      return s.promise.then(r => (r.status === 'ready' ? r.key : null));
    }
    if (s.status === 'ready') {
      return Promise.resolve(s.key);
    }
    this.#existingKeyPromise ??= timeLimit(readExistingKeyRecord(this.#frontendApi), KEY_LIMIT_MS)
      .then(key => {
        if (key && this.state === s) {
          this.state = { status: 'ready', key };
        }
        return this.state.status === 'ready' ? this.state.key : null;
      })
      .finally(() => {
        this.#existingKeyPromise = null;
      });
    return this.#existingKeyPromise.catch(() => null);
  }

  ensureKey(existingOnly = false): Promise<BrowserDeviceSignerSettledState> {
    const s = this.state;
    if (s.status === 'loading') {
      return s.promise;
    }
    if (s.status === 'ready' || (s.status === 'cannot_prove' && s.reason === 'crypto_unavailable')) {
      return Promise.resolve(s);
    }
    const unavailable = () => failCannotProve('storage_unavailable');
    if (existingOnly) {
      return this.loadExistingKey().then(key => (key ? { status: 'ready', key } : unavailable()));
    }
    if (this.#existingKeyPromise) {
      return timeLimit(
        this.#existingKeyPromise.then(() => this.ensureKey()),
        KEY_LIMIT_MS,
      ).catch(unavailable);
    }
    const promise = loadOrCreateKey(this.#frontendApi, this.now)
      .catch(unavailable)
      .then(settled => {
        if (this.state === loading) {
          this.state = settled;
        }
        return settled;
      });
    const loading = { status: 'loading', promise } as const;
    this.state = loading;
    return promise;
  }

  async storedKey(held: BrowserDeviceKeyRecord, lock?: AbortController): Promise<BrowserDeviceKeyRecord | null> {
    const controller = lock ?? new AbortController();
    const { signal } = controller;
    const read = () => readKeyRecord(indexedDB, this.#frontendApi, signal);
    const restore = async () =>
      (await insertKeyRecordIfAbsent(indexedDB, this.#frontendApi, held, signal)) ? held : await read();
    try {
      const key = await timeLimit(read(), STORE_LIMIT_MS, controller);
      if (key) {
        return key;
      }
      return lock
        ? await restore()
        : await timeLimit(
            withNamedLock(`${DEVICE_BINDING_LOCK_PREFIX}${this.#frontendApi}`, restore),
            KEY_LIMIT_MS,
            controller,
          );
    } catch {
      return null;
    }
  }

  async isReplaced(held: BrowserDeviceKeyRecord, lock?: AbortController): Promise<boolean | null> {
    const key = await this.storedKey(held, lock);
    if (!key) {
      return null;
    }
    if (key.publicJwk.x === held.publicJwk.x) {
      return false;
    }
    this.state = { status: 'ready', key };
    return true;
  }
}

export function attachBrowserDeviceBinding(
  fapiClient: FapiClient,
  options: BrowserDeviceBindingOptions,
): BrowserDeviceBindingSigner {
  const { frontendApi, isEnabled, navigate } = options;
  const signer = new BrowserDeviceBindingSigner(frontendApi, { now: options.now });
  const nonceKey = `${DEVICE_BINDING_NONCE_STORAGE_PREFIX}${frontendApi}`;
  const browserRequests = new WeakSet<FapiRequestInit>();
  const dispatches = new WeakMap<FapiFetchAttempt, BrowserDeviceDispatch>();
  let controllerPromise: Promise<BrowserDeviceEnrollmentController> | null = null;
  let currentClient: ClientResource | null | undefined;
  const getClient = options.getClient ?? (() => currentClient);
  const isActive = () => isEnabled() && !signer.nativeObserved;
  let callbackHref: string | null = null;
  let cleanupFailed = false;
  let pendingCb = false;
  let ticketKeyCheck: Promise<BrowserDeviceKeyRecord | null> | null = null;

  const captureDispatch = (key: BrowserDeviceKeyRecord, signedAt: number): BrowserDeviceDispatch => {
    const client = getClient();
    const signedIn = client?.signedInSessions;
    return {
      key,
      clientId: client?.id || undefined,
      bound: client ? Boolean(client.deviceBinding) : undefined,
      sessionId:
        options.getSessionId?.() ||
        client?.lastActiveSessionId ||
        (signedIn?.length === 1 ? signedIn[0].id : undefined),
      signedAt,
      generation: signer.generation,
    };
  };

  const isCurrent = (dispatch: BrowserDeviceDispatch): boolean => {
    const { clientId, bound } = captureDispatch(dispatch.key, 0);
    return isActive() && clientId === dispatch.clientId && bound === dispatch.bound;
  };

  const runController = <T>(fn: (controller: BrowserDeviceEnrollmentController) => T | Promise<T>, fallback: T) =>
    (controllerPromise ??= import('./browserDeviceEnrollment')
      .then(m =>
        m.createBrowserDeviceEnrollmentController(fapiClient, signer, {
          ...options,
          getClient,
          setNonce: raw => setNonce(nonceKey, raw),
          isCurrent,
          isCallback: Boolean(callbackHref || cleanupFailed),
          takeCodeCallback: () => (pendingCb && !ticketKeyCheck ? ((pendingCb = false), callbackHref) : null),
        }),
      )
      .catch(err => {
        controllerPromise = null;
        throw err;
      }))
      .then(c => (isActive() ? fn(c) : fallback))
      .catch(() => fallback);

  registerFetchRecovery(
    fapiClient,
    async (attempt, request) => {
      if (attempt.headers.has('dpop') || attempt.url.searchParams.get('_is_native') === '1') {
        signer.nativeObserved = true;
      } else if (isEnabled()) {
        browserRequests.add(request);
        let settled = await signer.ensureKey(Boolean(ticketKeyCheck));
        const needsStored = attempt.method === 'POST' && request.path?.match(NEEDS_STORED_KEY_RE);
        if (needsStored && settled.status === 'ready') {
          const { key } = settled;
          if (needsStored[1]) {
            await signer.storedKey(key);
          } else if (await signer.isReplaced(key)) {
            const client = getClient();
            if (client?.deviceBinding && client.signedInSessions.length) {
              dispatches.set(attempt, captureDispatch(key, 0));
              return refuseReplacedKey();
            }
            settled = await signer.ensureKey();
          }
        }
        const timeMs = signer.now() + signer.clockOffsetMs;
        let proof: string | undefined;
        if (settled.status === 'ready') {
          const valid = getStoredNonce(nonceKey) || undefined;
          const fb = memoryNonceStore.get(nonceKey);
          let nonce = valid;
          if (fb) {
            if (!valid || fb.prev === undefined || valid === fb.prev) {
              nonce = fb.nonce;
            } else {
              memoryNonceStore.delete(nonceKey);
            }
          }
          try {
            proof = await signBrowserDeviceProof(settled.key, {
              method: attempt.method,
              url: attempt.url,
              nonce,
              timeMs,
            });
          } catch {
            signer.state = failCannotProve('sign_failed');
          }
        }
        setProofParam(attempt.url, proof);
        if (proof && settled.status === 'ready') {
          dispatches.set(attempt, captureDispatch(settled.key, Math.floor(timeMs / 1000)));
        }
      }
      return undefined;
    },
    async (attempt, response, request, canRetry) => {
      if (response.status !== 401 || !isActive() || !browserRequests.has(request)) {
        return;
      }
      browserDevice401s.add(response);
      const dispatch = dispatches.get(attempt);
      const outcome =
        dispatch && canRetry && (await runController(c => c.recover(dispatch, attempt, response, request), null));
      return outcome && outcome.next === 'retry'
        ? () => (outcome.dispatch ? isCurrent(outcome.dispatch) : isActive())
        : undefined;
    },
  );

  fapiClient.onAfterResponse((request, response) => {
    if (isActive() && browserRequests.has(request) && response?.ok && response.payload) {
      const p = response.payload as unknown as Record<string, unknown>;
      const raw = p.device_binding_nonce ?? (p.response as Record<string, unknown> | undefined)?.device_binding_nonce;
      if (typeof raw === 'string' && raw) {
        setNonce(nonceKey, raw);
      }
    }
  });

  if (navigate) {
    const enabled = isEnabled();
    const stripped = enabled ? captureDeviceBindingCallback(true) : null;
    cleanupFailed = stripped === '';
    callbackHref = !enabled || cleanupFailed ? null : (stripped ?? options.callbackHref ?? null);
    if (cleanupFailed) {
      guardDeviceBindingReferrer(fapiClient, () => isEnforced() && captureDeviceBindingCallback(false));
    }
    ticketKeyCheck =
      callbackHref &&
      new URL(callbackHref).hash
        .slice(1)
        .split('&')
        .some(p => callbackName(p, false) === TICKET_PARAM)
        ? signer.loadExistingKey()
        : null;
    pendingCb = Boolean(callbackHref);
  }

  signer.onClientUpdate = client => {
    currentClient = client;
    if (!isActive() || !client) {
      return;
    }
    if (tryGlobal(() => document.cookie.includes('__clerk_key_relink'))) {
      void runController(c => c.clearRelink(), undefined);
    }
    const binding = client.deviceBinding;
    if (!binding) {
      pendingCb = false;
      tryGlobal(() => sessionStorage.removeItem(`${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${frontendApi}`));
      return;
    }
    if (!navigate) {
      return;
    }
    if (callbackHref || cleanupFailed) {
      if (pendingCb) {
        pendingCb = false;
        void (ticketKeyCheck ?? Promise.resolve(true)).then(ok => {
          if (ok && isActive() && getClient()?.deviceBinding) {
            void runController(c => c.start(callbackHref), undefined);
          }
        });
      }
      return;
    }
    if (
      client.signedInSessions.length &&
      (binding.key === 'unknown' || (binding.key === 'none' && options.applyClient))
    ) {
      const pending = runController(c => c.onClientUpdate(client), undefined);
      if (binding.key === 'none') {
        signer.pending = timeLimit(pending, KEY_LIMIT_MS).catch(noop);
      }
    }
  };

  return signer;
}
