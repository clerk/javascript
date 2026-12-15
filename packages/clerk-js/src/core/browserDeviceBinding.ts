import type { ClientResource } from '@clerk/shared/types';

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

const CB_QUERY_RE = /^(?:__clerk_key_|%5f%5fclerk_key_)(?:state|code|error)(?:=|$)/i;
const CB_TICKET_RE = /(?:^|[&#])(?:__clerk_key_|%5f%5fclerk_key_)ticket=/i;

export type BrowserDeviceProofAttachment =
  | { readonly kind: 'proof'; readonly proof: string }
  | { readonly kind: 'cannot_prove'; readonly reason: CannotProveReason };

export type BrowserDeviceBindingOptions = {
  frontendApi: string;
  isEnabled: () => boolean;
  now?: () => number;
  navigate?: (url: URL, options?: { replace?: boolean }) => void;
  onEnrolled?: () => void;
  refreshClient?: () => Promise<void>;
  getClient?: () => ClientResource | null | undefined;
  initialCallbackHref?: string | null;
};

type MemoryNonceEntry = {
  readonly nonce: string;
  readonly supersededStorageValue: string | null | undefined;
};

const memoryNonceStore = new Map<string, MemoryNonceEntry>();

export function __internal_resetBrowserDeviceBindingStorage(): void {
  memoryNonceStore.clear();
}

export function isBrowserDeviceBindingRuntime(): boolean {
  return Boolean(
    tryGlobal(
      () =>
        typeof window !== 'undefined' &&
        typeof document !== 'undefined' &&
        globalThis.navigator?.product !== 'ReactNative',
    ),
  );
}

export function captureDeviceBindingCallback(): string | null {
  return tryGlobal(() => {
    const href = typeof window !== 'undefined' ? window.location?.href : '';
    if (!href || (!href.includes('__clerk_key_') && !href.includes('%5'))) {
      return undefined;
    }
    const u = new URL(href);
    const clean = (raw: string, pfx: string, isQ: boolean) => {
      const parts = raw.length > 1 ? raw.slice(1).split('&') : [];
      const kept = parts.filter(
        p => !(isQ ? CB_QUERY_RE.test(p) : p.includes('=') && (CB_QUERY_RE.test(p) || CB_TICKET_RE.test(p))),
      );
      return kept.length === parts.length ? raw : kept.some(v => isQ || v) ? `${pfx}${kept.join('&')}` : '';
    };
    const s = clean(u.search, '?', true);
    const h = clean(u.hash, '#', false);
    if (s === u.search && h === u.hash) {
      return undefined;
    }
    tryGlobal(() => window.history?.replaceState?.(window.history.state, '', `${u.pathname}${s}${h}`));
    return href;
  });
}

export function createBrowserDeviceNonceStore(frontendApi: string) {
  const storageKey = `${DEVICE_BINDING_NONCE_STORAGE_PREFIX}${frontendApi}`;
  const getStored = (): string | null | undefined => {
    try {
      return globalThis.localStorage?.getItem(storageKey);
    } catch {
      return undefined;
    }
  };

  return {
    storageKey,
    read(): string | undefined {
      const valid = getStored() || undefined;
      const fb = memoryNonceStore.get(storageKey);
      if (!fb) {
        return valid;
      }
      if (valid && fb.supersededStorageValue !== undefined && valid !== fb.supersededStorageValue) {
        memoryNonceStore.delete(storageKey);
        return valid;
      }
      return fb.nonce;
    },
    write(nonce: string): void {
      if (!nonce) {
        return;
      }
      if (
        tryGlobal(() => {
          const s = globalThis.localStorage;
          if (!s) {
            return false;
          }
          s.setItem(storageKey, nonce);
          memoryNonceStore.delete(storageKey);
          return true;
        })
      ) {
        return;
      }
      memoryNonceStore.set(storageKey, { nonce, supersededStorageValue: getStored() });
    },
  };
}

export function applyBrowserDeviceProofAttachment(url: URL, attachment: BrowserDeviceProofAttachment): void {
  const isProof = attachment.kind === 'proof';
  url.searchParams.delete(isProof ? DEVICE_BINDING_NONE_QUERY_PARAM : DEVICE_BINDING_QUERY_PARAM);
  url.searchParams.set(
    isProof ? DEVICE_BINDING_QUERY_PARAM : DEVICE_BINDING_NONE_QUERY_PARAM,
    isProof ? attachment.proof : DEVICE_BINDING_NONE_VALUE,
  );
}

export class BrowserDeviceBindingSigner {
  #state: BrowserDeviceSignerState = { status: 'uninitialized' };
  #existingKeyPromise: Promise<BrowserDeviceKeyRecord | null> | null = null;
  nativeObserved = false;
  pendingClassification: Promise<void> | null = null;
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
    const pendingExisting = this.#existingKeyPromise;
    const promise = (
      pendingExisting
        ? pendingExisting.then(key =>
            key ? ({ status: 'ready', key } as const) : loadOrCreateKey(this.#frontendApi, this.now),
          )
        : loadOrCreateKey(this.#frontendApi, this.now)
    )
      .catch(() => failCannotProve('storage_unavailable'))
      .then(settled => (this.#state = settled));
    this.#state = { status: 'loading', promise };
    return promise;
  }

  readNonce(): string | undefined {
    return this.#nonceStore.read();
  }

  recordNonce(nonce: string): void {
    this.#nonceStore.write(nonce);
  }

  async prepareAttachment(method: 'GET' | 'POST', url: URL): Promise<BrowserDeviceProofAttachment> {
    const settled = await this.ensureKey();
    if (settled.status === 'cannot_prove') {
      return { kind: 'cannot_prove', reason: settled.reason };
    }
    try {
      return {
        kind: 'proof',
        proof: await signBrowserDeviceProof(settled.key, {
          method,
          url,
          nonce: this.#nonceStore.read(),
          timeMs: this.now(),
        }),
      };
    } catch {
      this.#state = failCannotProve('sign_failed');
      return { kind: 'cannot_prove', reason: 'sign_failed' };
    }
  }

  async applyToAttempt(attempt: FapiFetchAttempt): Promise<void> {
    if (isNativeDeviceBindingAttempt(attempt)) {
      return;
    }
    applyBrowserDeviceProofAttachment(attempt.url, await this.prepareAttachment(attempt.method, attempt.url));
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
    if (!options.isEnabled() || !browserSignedRequests.has(request) || !response?.ok || !response.payload) {
      return;
    }
    try {
      const p = response.payload as unknown as Record<string, unknown>;
      const raw = p.device_binding_nonce ?? (p.response as Record<string, unknown> | undefined)?.device_binding_nonce;
      if (typeof raw === 'string' && raw) {
        signer.recordNonce(raw);
      }
    } catch {
      return;
    }
  });

  if (options.navigate) {
    const { navigate } = options;
    let enrollmentPromise: Promise<BrowserDeviceEnrollmentController> | null = null;
    let currentClient = options.getClient?.();
    const getClient = () => options.getClient?.() ?? currentClient;
    const isActive = () => options.isEnabled() && !signer.nativeObserved;
    const runEnrollment = (fn: (controller: BrowserDeviceEnrollmentController) => Promise<void>) =>
      (enrollmentPromise ??= import('./browserDeviceEnrollment').then(m =>
        m.createBrowserDeviceEnrollmentController(fapiClient, signer, { ...options, navigate, getClient }),
      ))
        .then(c => (isActive() ? fn(c) : undefined))
        .catch(() => {});

    const callbackHref = options.initialCallbackHref ?? captureDeviceBindingCallback();
    if (callbackHref) {
      void (CB_TICKET_RE.test(callbackHref) ? signer.loadExistingKey() : Promise.resolve(true)).then(ok => {
        if (ok && isActive()) {
          void runEnrollment(c => c.start(callbackHref));
        }
      });
    }

    signer.onClientUpdate = client => {
      currentClient = client;
      if (!isActive() || !client) {
        return;
      }
      const binding = client.deviceBinding;
      if (!binding) {
        if (
          tryGlobal(() =>
            globalThis.sessionStorage?.getItem(`${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${options.frontendApi}`),
          )
        ) {
          void runEnrollment(c => c.onClientUpdate(client));
        }
        return;
      }
      if (callbackHref || client.signedInSessions.length === 0) {
        return;
      }
      if (binding.key === 'unknown' || (binding.key === 'none' && options.refreshClient)) {
        const pending = runEnrollment(c => c.onClientUpdate(client));
        if (binding.key === 'none') {
          signer.pendingClassification = pending;
        }
      }
    };
  }

  return signer;
}
