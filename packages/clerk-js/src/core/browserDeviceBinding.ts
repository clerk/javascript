import type { ClientJSON, ClientResource } from '@clerk/shared/types';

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
  loadOrCreateKey,
  readExistingKeyRecord,
  signBrowserDeviceProof,
  tryGlobal,
} from './browserDeviceKey';
import { type FapiClient, type FapiFetchAttempt, type FapiRequestInit, registerPostBeforeFetch } from './fapiClient';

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

export type BrowserDeviceProofAttachment =
  | { readonly kind: 'proof'; readonly proof: string }
  | { readonly kind: 'cannot_prove'; readonly reason: CannotProveReason };

export type BrowserDeviceBindingOptions = {
  frontendApi: string;
  isEnabled: () => boolean;
  isEnrollmentEnabled?: () => boolean;
  now?: () => number;
  navigate?: (url: URL, options?: { replace?: boolean }) => void;
  onEnrolled?: () => void;
  applyClient?: (data: ClientJSON) => void;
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
const handled401s = new WeakSet<object>();

export function handledBrowserDevice401(target: object | null | undefined, code?: string, mark?: boolean): boolean {
  if (!target) {
    return false;
  }
  if (mark) {
    handled401s.add(target);
    return true;
  }
  return handled401s.has(target) && (!code || code.startsWith('device_binding_'));
}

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
  renewalGen = 0;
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
    if (s.status !== 'uninitialized') {
      return s.status === 'loading'
        ? s.promise.then(r => (r.status === 'ready' ? r.key : null))
        : Promise.resolve(s.status === 'ready' ? s.key : null);
    }
    return (this.#existingKeyPromise ??= readExistingKeyRecord(this.#frontendApi)
      .then(key => (key ? ((this.state = { status: 'ready', key }), key) : null))
      .finally(() => {
        this.#existingKeyPromise = null;
      }));
  }

  ensureKey(): Promise<BrowserDeviceSignerSettledState> {
    const s = this.state;
    if (s.status !== 'uninitialized') {
      return s.status === 'loading' ? s.promise : Promise.resolve(s);
    }
    const load = () => loadOrCreateKey(this.#frontendApi, this.now);
    const pending = this.#existingKeyPromise;
    const promise = (pending ? pending.then(key => (key ? ({ status: 'ready', key } as const) : load())) : load())
      .catch(() => failCannotProve('storage_unavailable'))
      .then(settled => (this.state = settled));
    this.state = { status: 'loading', promise };
    return promise;
  }
}

export function attachBrowserDeviceBinding(
  fapiClient: FapiClient,
  options: BrowserDeviceBindingOptions,
): BrowserDeviceBindingSigner {
  const { frontendApi, isEnabled, navigate } = options;
  const signer = new BrowserDeviceBindingSigner(frontendApi, { now: options.now });
  const nonceKey = `${DEVICE_BINDING_NONCE_STORAGE_PREFIX}${frontendApi}`;
  const browserSignedRequests = new WeakSet<FapiRequestInit>();
  const attemptSigned = new WeakMap<FapiFetchAttempt, [number, number]>();
  let controllerPromise: Promise<BrowserDeviceEnrollmentController> | null = null;
  let currentClient: ClientResource | null | undefined;
  const getClient = options.getClient ?? (() => currentClient);
  const isActive = () => isEnabled() && !signer.nativeObserved;
  let callbackHref: string | null = null;
  let cleanupFailed = false;
  let pendingCb = false;

  const runController = <T>(fn: (controller: BrowserDeviceEnrollmentController) => T | Promise<T>, fallback: T) =>
    (controllerPromise ??= import('./browserDeviceEnrollment').then(m =>
      m.createBrowserDeviceEnrollmentController(fapiClient, signer, {
        ...options,
        getClient,
        setNonce: raw => setNonce(nonceKey, raw),
        attemptSigned,
        isCallback: Boolean(callbackHref || cleanupFailed),
        takeCallback: () => (pendingCb ? ((pendingCb = false), callbackHref) : null),
      }),
    ))
      .then(c => (isActive() ? fn(c) : fallback))
      .catch(() => fallback);

  registerPostBeforeFetch(
    fapiClient,
    async (attempt, request) => {
      if (attempt.headers.has('dpop') || attempt.url.searchParams.get('_is_native') === '1') {
        signer.nativeObserved = true;
      } else if (isEnabled()) {
        browserSignedRequests.add(request);
        const settled = await signer.ensureKey();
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
            const rawNow = signer.now();
            const timeMs = rawNow + signer.clockOffsetMs;
            proof = await signBrowserDeviceProof(settled.key, {
              method: attempt.method,
              url: attempt.url,
              nonce,
              timeMs,
            });
            attemptSigned.set(attempt, [Math.floor(timeMs / 1000), signer.renewalGen]);
          } catch {
            signer.state = failCannotProve('sign_failed');
          }
        }
        setProofParam(attempt.url, proof);
      }
    },
    async (attempt, response, request) => {
      if (response.status !== 401 || !isActive() || !browserSignedRequests.has(request)) {
        return false;
      }
      const refetch = await runController(c => c.handleFetch401(attempt, response, request), false);
      if (!refetch) {
        handled401s.add(response);
      }
      return refetch;
    },
  );

  fapiClient.onAfterResponse((request, response) => {
    if (isActive() && browserSignedRequests.has(request) && response?.ok && response.payload) {
      const p = response.payload as unknown as Record<string, unknown>;
      const raw = p.device_binding_nonce ?? (p.response as Record<string, unknown> | undefined)?.device_binding_nonce;
      if (typeof raw === 'string' && raw) {
        setNonce(nonceKey, raw);
      }
    }
  });

  let ticketKeyCheck: Promise<BrowserDeviceKeyRecord | null> | null = null;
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
        signer.pending = pending;
      }
    }
  };

  return signer;
}
