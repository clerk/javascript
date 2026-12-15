import type { ClientJSON, ClientResource } from '@clerk/shared/types';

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
import { type FapiClient, type FapiRequestInit, registerPostBeforeFetch } from './fapiClient';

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

const CB_PARAM_RE = /^(?:__|%5f%5f)clerk_key_(?:(ticket)=|(?:state|code|error)(?:=|$))/i;
const CB_HASH_TICKET_RE = /#(?:.*&)?(?:__|%5f%5f)clerk_key_ticket=/i;

export type BrowserDeviceProofAttachment =
  | { readonly kind: 'proof'; readonly proof: string }
  | { readonly kind: 'cannot_prove'; readonly reason: CannotProveReason };

export type BrowserDeviceBindingOptions = {
  frontendApi: string;
  isEnabled: () => boolean;
  now?: () => number;
  navigate?: (url: URL, options?: { replace?: boolean }) => void;
  onEnrolled?: () => void;
  applyClient?: (data: ClientJSON) => void;
  getClient?: () => ClientResource | null | undefined;
  deadline?: () => number;
  callbackHref?: string | null;
};

type MemoryNonceEntry = {
  readonly nonce: string;
  readonly prev: string | null | undefined;
};

const memoryNonceStore = new Map<string, MemoryNonceEntry>();

export function __internal_resetBrowserDeviceBindingStorage(): void {
  memoryNonceStore.clear();
}

export function isBrowserDeviceBindingRuntime(): boolean {
  return Boolean(tryGlobal(() => window && document && navigator?.product !== 'ReactNative'));
}

export function captureDeviceBindingCallback(strip = true): string | null {
  const cleanHref = (href: string) => {
    if (!/clerk_key_/i.test(href)) {
      return null;
    }
    const u = new URL(href);
    const clean = (raw: string) => {
      const isQ = raw[0] === '?';
      const parts = raw.length > 1 ? raw.slice(1).split('&') : [];
      const kept = parts.filter(p => {
        const m = CB_PARAM_RE.exec(p);
        return !(m && (isQ ? !m[1] : p.includes('=')));
      });
      return kept.length === parts.length ? raw : kept.some(v => isQ || v) ? `${raw[0]}${kept.join('&')}` : '';
    };
    const s = clean(u.search);
    const h = clean(u.hash);
    return s === u.search && h === u.hash ? null : `${u.pathname}${s}${h}`;
  };
  return tryGlobal(() => {
    const href = window.location.href;
    const rel = cleanHref(href);
    if (rel === null) {
      return undefined;
    }
    if (strip) {
      try {
        window.history.replaceState(window.history.state, '', rel);
        if (cleanHref(window.location.href) === null) {
          return href;
        }
      } catch {
        return '';
      }
      return '';
    }
    return href;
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

export class BrowserDeviceBindingSigner {
  state: BrowserDeviceSignerState = { status: 'uninitialized' };
  #existingKeyPromise: Promise<BrowserDeviceKeyRecord | null> | null = null;
  nativeObserved = false;
  pending: Promise<void> | null = null;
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

  registerPostBeforeFetch(fapiClient, async (attempt, request) => {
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
          proof = await signBrowserDeviceProof(settled.key, {
            method: attempt.method,
            url: attempt.url,
            nonce,
            timeMs: signer.now(),
          });
        } catch {
          signer.state = failCannotProve('sign_failed');
        }
      }
      setProofParam(attempt.url, proof);
    }
  });

  fapiClient.onAfterResponse((request, response) => {
    if (isEnabled() && browserSignedRequests.has(request) && response?.ok && response.payload) {
      const p = response.payload as unknown as Record<string, unknown>;
      const raw = p.device_binding_nonce ?? (p.response as Record<string, unknown> | undefined)?.device_binding_nonce;
      if (
        typeof raw === 'string' &&
        raw &&
        !tryGlobal(() => {
          localStorage.setItem(nonceKey, raw);
          memoryNonceStore.delete(nonceKey);
          return 1;
        })
      ) {
        memoryNonceStore.set(nonceKey, { nonce: raw, prev: getStoredNonce(nonceKey) });
      }
    }
  });

  if (navigate) {
    let enrollmentPromise: Promise<BrowserDeviceEnrollmentController> | null = null;
    let currentClient: ClientResource | null | undefined;
    const getClient = options.getClient ?? (() => currentClient);
    const isActive = () => isEnabled() && !signer.nativeObserved;
    const runEnrollment = (fn: (controller: BrowserDeviceEnrollmentController) => Promise<void>) =>
      (enrollmentPromise ??= import('./browserDeviceEnrollment').then(m =>
        m.createBrowserDeviceEnrollmentController(fapiClient, signer, {
          ...options,
          navigate,
          getClient,
        }),
      ))
        .then(c => (isActive() ? fn(c) : undefined))
        .catch(() => {});

    const enabled = isEnabled();
    const stripped = enabled ? captureDeviceBindingCallback(true) : null;
    const cleanupFailed = stripped === '';
    const callbackHref = !enabled || cleanupFailed ? null : (stripped ?? options.callbackHref ?? null);
    if (cleanupFailed) {
      guardDeviceBindingReferrer(fapiClient, () => isEnabled() && captureDeviceBindingCallback(false));
    }
    const ticketKeyCheck = callbackHref && CB_HASH_TICKET_RE.test(callbackHref) ? signer.loadExistingKey() : null;
    let pendingCb = Boolean(callbackHref);

    signer.onClientUpdate = client => {
      currentClient = client;
      if (!isActive() || !client) {
        return;
      }
      const binding = client.deviceBinding;
      if (!binding) {
        pendingCb = false;
        tryGlobal(() => sessionStorage.removeItem(`${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${frontendApi}`));
        return;
      }
      if (callbackHref || cleanupFailed) {
        if (pendingCb) {
          pendingCb = false;
          void (ticketKeyCheck ?? Promise.resolve(true)).then(ok => {
            if (ok && isActive() && getClient()?.deviceBinding) {
              void runEnrollment(c => c.start(callbackHref));
            }
          });
        }
        return;
      }
      if (
        client.signedInSessions.length &&
        (binding.key === 'unknown' || (binding.key === 'none' && options.applyClient))
      ) {
        const pending = runEnrollment(c => c.onClientUpdate(client));
        if (binding.key === 'none') {
          signer.pending = pending;
        }
      }
    };
  }

  return signer;
}
