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
  return tryGlobal(() => {
    const href = window.location.href;
    if (!/clerk_key_/i.test(href)) {
      return undefined;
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
    if (s === u.search && h === u.hash) {
      return undefined;
    }
    if (strip) {
      tryGlobal(() => window.history.replaceState(window.history.state, '', `${u.pathname}${s}${h}`));
    }
    return href;
  });
}

export function createBrowserDeviceNonceStore(frontendApi: string) {
  const storageKey = `${DEVICE_BINDING_NONCE_STORAGE_PREFIX}${frontendApi}`;
  const getStored = (): string | null | undefined => {
    try {
      return localStorage.getItem(storageKey);
    } catch {
      return undefined;
    }
  };

  return {
    storageKey,
    read(): string | undefined {
      const valid = getStored() || undefined;
      const fb = memoryNonceStore.get(storageKey);
      if (fb) {
        if (!valid || fb.prev === undefined || valid === fb.prev) {
          return fb.nonce;
        }
        memoryNonceStore.delete(storageKey);
      }
      return valid;
    },
    write(nonce: string): void {
      if (
        nonce &&
        !tryGlobal(() => {
          localStorage.setItem(storageKey, nonce);
          memoryNonceStore.delete(storageKey);
          return 1;
        })
      ) {
        memoryNonceStore.set(storageKey, { nonce, prev: getStored() });
      }
    },
  };
}

export function applyBrowserDeviceProofAttachment(url: URL, attachment: BrowserDeviceProofAttachment): void {
  const p = url.searchParams;
  const isProof = attachment.kind === 'proof';
  p.delete(isProof ? DEVICE_BINDING_NONE_QUERY_PARAM : DEVICE_BINDING_QUERY_PARAM);
  p.set(
    isProof ? DEVICE_BINDING_QUERY_PARAM : DEVICE_BINDING_NONE_QUERY_PARAM,
    isProof ? attachment.proof : DEVICE_BINDING_NONE_VALUE,
  );
}

export class BrowserDeviceBindingSigner {
  #state: BrowserDeviceSignerState = { status: 'uninitialized' };
  #existingKeyPromise: Promise<BrowserDeviceKeyRecord | null> | null = null;
  nativeObserved = false;
  pending: Promise<void> | null = null;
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
      return Promise.resolve(
        s.status === 'ready'
          ? s.key
          : s.status === 'loading'
            ? s.promise.then(r => (r.status === 'ready' ? r.key : null))
            : null,
      );
    }
    return (this.#existingKeyPromise ??= readExistingKeyRecord(this.#frontendApi)
      .then(key => (key ? ((this.#state = { status: 'ready', key }), key) : null))
      .finally(() => {
        this.#existingKeyPromise = null;
      }));
  }

  ensureKey(): Promise<BrowserDeviceSignerSettledState> {
    const s = this.#state;
    if (s.status !== 'uninitialized') {
      return s.status === 'loading' ? s.promise : Promise.resolve(s);
    }
    const load = () => loadOrCreateKey(this.#frontendApi, this.now);
    const pending = this.#existingKeyPromise;
    const promise = (pending ? pending.then(key => (key ? ({ status: 'ready', key } as const) : load())) : load())
      .catch(() => failCannotProve('storage_unavailable'))
      .then(settled => (this.#state = settled));
    this.#state = { status: 'loading', promise };
    return promise;
  }

  recordNonce(nonce: string): void {
    this.#nonceStore.write(nonce);
  }

  async applyToAttempt(attempt: FapiFetchAttempt): Promise<void> {
    if (isNativeDeviceBindingAttempt(attempt)) {
      return;
    }
    const settled = await this.ensureKey();
    let att: BrowserDeviceProofAttachment;
    if (settled.status === 'cannot_prove') {
      att = { kind: 'cannot_prove', reason: settled.reason };
    } else {
      try {
        att = {
          kind: 'proof',
          proof: await signBrowserDeviceProof(settled.key, {
            method: attempt.method,
            url: attempt.url,
            nonce: this.#nonceStore.read(),
            timeMs: this.now(),
          }),
        };
      } catch {
        this.#state = failCannotProve('sign_failed');
        att = { kind: 'cannot_prove', reason: 'sign_failed' };
      }
    }
    applyBrowserDeviceProofAttachment(attempt.url, att);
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
    } else if (options.isEnabled()) {
      browserSignedRequests.add(request);
      await signer.applyToAttempt(attempt);
    }
  });

  fapiClient.onAfterResponse((request, response) => {
    if (options.isEnabled() && browserSignedRequests.has(request) && response?.ok && response.payload) {
      tryGlobal(() => {
        const p = response.payload as unknown as Record<string, unknown>;
        const raw = p.device_binding_nonce ?? (p.response as Record<string, unknown> | undefined)?.device_binding_nonce;
        if (typeof raw === 'string' && raw) {
          signer.recordNonce(raw);
        }
      });
    }
  });

  if (options.navigate) {
    const { navigate } = options;
    let enrollmentPromise: Promise<BrowserDeviceEnrollmentController> | null = null;
    let currentClient: ClientResource | null | undefined;
    const getClient = options.getClient ?? (() => currentClient);
    const isActive = () => options.isEnabled() && !signer.nativeObserved;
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

    const callbackHref = options.isEnabled()
      ? (captureDeviceBindingCallback(true) ?? options.callbackHref ?? null)
      : null;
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
        tryGlobal(() => sessionStorage.removeItem(`${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${options.frontendApi}`));
        return;
      }
      if (callbackHref) {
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
