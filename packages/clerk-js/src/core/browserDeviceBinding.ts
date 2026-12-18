import type { ClientJSON, ClientResource } from '@clerk/shared/types';
import { noop, timeLimit } from '@clerk/shared/utils';

import {
  browserDevice401s,
  captureDeviceBindingCallback,
  DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX,
  guardDeviceBindingReferrer,
  type InternalFetchHooks,
  isBrowserDeviceBindingRuntime,
  isSignedOutError,
  parseDeviceBindingCallback,
  registerFetchRecovery,
  takeDeviceBindingCallback,
  TICKET_PARAM,
} from './browserDeviceCallback';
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
  withDeviceKeyLock,
} from './browserDeviceKey';
import type { FapiClient, FapiFetchAttempt, FapiRequestInit } from './fapiClient';

export {
  browserDevice401s,
  captureDeviceBindingCallback,
  DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX,
  guardDeviceBindingReferrer,
  isBrowserDeviceBindingRuntime,
  isSignedOutError,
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

const NEEDS_STORED_KEY_RE =
  /^\/client\/(?:sign_(?:in|up)s|device_binding\/(?:discover|keys)|sessions\/[^/]+\/(tokens))\b/;
const KEY_REPLACED = {
  code: 'device_binding_key_mismatch',
  message: 'Device key mismatch',
  long_message: 'Your sign-in changed in another tab. Try again.',
};

export type BrowserDeviceProofAttachment =
  | { readonly kind: 'proof'; readonly proof: string }
  | { readonly kind: 'cannot_prove'; readonly reason: CannotProveReason };

export type BrowserDeviceDispatch = {
  readonly key: BrowserDeviceKeyRecord;
  readonly clientId: string | undefined;
  readonly bound: boolean | undefined;
  readonly sessionId: string | undefined;
  readonly sessionIds: readonly string[] | undefined;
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
  getHomeUrl?: () => string | undefined;
  getLoadId?: () => number;
  getSessionId?: () => string | undefined;
  getCookieSuffix?: () => string | undefined;
  deadline?: () => number;
  callbackHref?: string | null;
  cleanupFailed?: boolean;
  hooks?: InternalFetchHooks;
};

const memoryNonceStore = new Map<string, { readonly nonce: string; readonly prev: string | null | undefined }>();

export function __internal_resetBrowserDeviceBindingStorage(): void {
  memoryNonceStore.clear();
}

const setProofParam = (url: URL, proof?: string): void => {
  const p = url.searchParams;
  p.delete(proof ? DEVICE_BINDING_NONE_QUERY_PARAM : DEVICE_BINDING_QUERY_PARAM);
  p.set(proof ? DEVICE_BINDING_QUERY_PARAM : DEVICE_BINDING_NONE_QUERY_PARAM, proof ?? DEVICE_BINDING_NONE_VALUE);
};

export const applyBrowserDeviceProofAttachment = (url: URL, attachment: BrowserDeviceProofAttachment): void =>
  setProofParam(url, attachment.kind === 'proof' ? attachment.proof : undefined);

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
  #storageRetryAt = 0;
  #storageFailures = 0;
  nativeObserved = false;
  clockOffsetMs = 0;
  generation = 0;
  pending: Promise<void> | null = null;
  handoffNavigating = false;
  prepareOAuthHandoff: (url: string) => Promise<string> = async url => url;
  onClientUpdate: (client: ClientResource | null | undefined) => void = noop;
  readonly #frontendApi: string;
  readonly #storageNow: () => number;
  readonly now: () => number;

  constructor(frontendApi: string, options?: { now?: () => number }) {
    this.#frontendApi = frontendApi;
    this.now = options?.now ?? Date.now;
    this.#storageNow = options?.now ?? (() => Date.now());
  }

  #noteStorageFailure(): void {
    this.#storageFailures++;
    this.#storageRetryAt = this.#storageNow() + Math.min(5_000 * 2 ** (this.#storageFailures - 1), 60_000);
  }

  #resetStorageBackoff(): void {
    this.#storageFailures = 0;
    this.#storageRetryAt = 0;
  }

  loadExistingKey(): Promise<BrowserDeviceKeyRecord | null> {
    const s = this.state;
    if (s.status === 'loading') {
      return s.promise.then(r => (r.status === 'ready' ? r.key : null));
    }
    if (s.status === 'ready') {
      return Promise.resolve(s.key);
    }
    if (this.#storageNow() < this.#storageRetryAt) {
      return Promise.resolve(null);
    }
    this.#existingKeyPromise ??= timeLimit(readExistingKeyRecord(this.#frontendApi), KEY_LIMIT_MS)
      .then(key => {
        if (key && this.state === s) {
          this.state = { status: 'ready', key };
          this.#resetStorageBackoff();
        }
        return this.state.status === 'ready' ? this.state.key : null;
      })
      .catch(() => {
        this.#noteStorageFailure();
        return null;
      })
      .finally(() => {
        this.#existingKeyPromise = null;
      });
    return this.#existingKeyPromise;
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
    if (this.#storageNow() < this.#storageRetryAt) {
      return Promise.resolve(s.status === 'cannot_prove' && s.reason === 'key_storage_failed' ? s : unavailable());
    }
    if (existingOnly) {
      return this.loadExistingKey().then(key => (key ? { status: 'ready', key } : unavailable()));
    }
    if (this.#existingKeyPromise) {
      return timeLimit(
        this.#existingKeyPromise.then(() => this.ensureKey()),
        KEY_LIMIT_MS,
      ).catch(unavailable);
    }
    const promise: Promise<BrowserDeviceSignerSettledState> = loadOrCreateKey(this.#frontendApi, this.now)
      .catch(unavailable)
      .then(settled => {
        if (settled.status === 'ready') {
          this.#resetStorageBackoff();
        } else if (settled.reason === 'storage_unavailable' || settled.reason === 'key_storage_failed') {
          this.#noteStorageFailure();
        }
        if (this.state === loading) {
          this.state = settled;
        }
        return settled;
      });
    const loading = { status: 'loading', promise } as const;
    return (this.state = loading).promise;
  }

  async storedKey(held: BrowserDeviceKeyRecord, lock?: AbortController): Promise<BrowserDeviceKeyRecord | null> {
    const read = (signal: AbortSignal) => readKeyRecord(indexedDB, this.#frontendApi, signal);
    const restore = async ({ signal }: AbortController) =>
      (await insertKeyRecordIfAbsent(indexedDB, this.#frontendApi, held, signal)) ? held : await read(signal);
    try {
      const controller = lock ?? new AbortController();
      return (
        (await timeLimit(read(controller.signal), 1_000, controller)) ??
        (lock ? await restore(lock) : await this.withLock(restore))
      );
    } catch {
      return null;
    }
  }

  withLock<T>(
    run: (controller: AbortController) => Promise<T>,
    options?: { workTimeoutMs?: number },
  ): Promise<T | null> {
    return withDeviceKeyLock(this.#frontendApi, run, options);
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
  const isEnforced = () =>
    (options.isEnrollmentEnabled ? options.isEnrollmentEnabled() : isEnabled()) && !signer.nativeObserved;
  let callbackHref: string | null = null;
  let cleanupFailed = false;
  let isHandoff = false;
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
      sessionIds: signedIn?.map(s => s.id),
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
          takeCodeCallback: () => {
            if (!pendingCb || ticketKeyCheck) {
              return null;
            }
            const href = callbackHref;
            pendingCb = false;
            callbackHref = null;
            return href;
          },
        }),
      )
      .catch(err => {
        controllerPromise = null;
        throw err;
      }))
      .then(c => (isActive() ? fn(c) : fallback))
      .catch(() => fallback);

  signer.prepareOAuthHandoff = url =>
    isEnforced() ? runController(c => c.prepareOAuthHandoff(url), url) : Promise.resolve(url);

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
              return {
                ok: false,
                status: 401,
                statusText: '',
                headers: new Headers(),
                json: () => Promise.resolve({ errors: [KEY_REPLACED] }),
              } as unknown as Response;
            }
            settled = await signer.ensureKey();
          }
        }
        const timeMs = signer.now() + signer.clockOffsetMs;
        let proof: string | undefined;
        if (settled.status === 'ready') {
          const valid = getStoredNonce(nonceKey) || undefined;
          const fb = memoryNonceStore.get(nonceKey);
          const nonce =
            fb && (!valid || fb.prev === undefined || valid === fb.prev)
              ? fb.nonce
              : (fb && memoryNonceStore.delete(nonceKey), valid);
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
    options.hooks,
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
    ({ callbackHref, cleanupFailed } =
      options.cleanupFailed !== undefined
        ? {
            callbackHref: options.cleanupFailed ? null : (options.callbackHref ?? null),
            cleanupFailed: options.cleanupFailed,
          }
        : takeDeviceBindingCallback(fapiClient, isEnforced, options.callbackHref));
    const parsedCb = callbackHref ? parseDeviceBindingCallback(callbackHref) : null;
    ticketKeyCheck = parsedCb?.h[TICKET_PARAM] !== undefined ? signer.loadExistingKey() : null;
    isHandoff = Boolean(parsedCb?.handoff && isEnforced());
    pendingCb = Boolean(callbackHref && !isHandoff);
    if (callbackHref && isHandoff) {
      const href = callbackHref;
      signer.pending = runController(c => c.start(href), false)
        .catch(() => false)
        .finally(() => {
          if (!signer.handoffNavigating) {
            isHandoff = false;
            callbackHref = null;
          }
        })
        .then(noop);
    }
  }

  signer.onClientUpdate = client => {
    currentClient = client;
    if (!isActive() || !client) {
      return;
    }
    if (tryGlobal(() => document.cookie.includes('__clerk_key_relink'))) {
      void runController(c => c.clearRelink(), undefined);
    }
    if (isHandoff) {
      return;
    }
    const binding = client.deviceBinding;
    if (!binding) {
      pendingCb = false;
      ticketKeyCheck = null;
      if (!cleanupFailed) {
        callbackHref = null;
      }
      tryGlobal(() => {
        const key = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${frontendApi}`;
        const raw = sessionStorage.getItem(key);
        if (!raw) {
          return;
        }
        const keep = tryGlobal(() => {
          const parsed = JSON.parse(raw) as { handoff?: unknown; phase?: unknown; expiresAt?: unknown };
          return (
            parsed?.handoff === true && parsed.phase === 'awaiting_approval' && Number(parsed.expiresAt) >= signer.now()
          );
        });
        if (!keep) {
          sessionStorage.removeItem(key);
        }
      });
      return;
    }
    if (!navigate) {
      return;
    }
    if (callbackHref || cleanupFailed) {
      if (pendingCb) {
        pendingCb = false;
        const href = callbackHref;
        const check = ticketKeyCheck;
        const ac = new AbortController();
        const p = (check ?? Promise.resolve(true)).then(ok =>
          ok && isEnforced() && getClient()?.deviceBinding
            ? runController(c => c.start(href, false, ac.signal), undefined)
            : undefined,
        );
        signer.pending = timeLimit(p, KEY_LIMIT_MS, ac)
          .finally(() => {
            if (check) {
              ticketKeyCheck = null;
            }
            if (!signer.handoffNavigating) {
              callbackHref = null;
            }
          })
          .then(noop, noop);
      }
      return;
    }
    if (
      client.signedInSessions.length &&
      ((binding.key === 'unknown' && isEnforced()) || (binding.key === 'none' && options.applyClient))
    ) {
      const pending = runController(c => c.onClientUpdate(client), undefined);
      if (binding.key === 'none') {
        signer.pending = timeLimit(pending, KEY_LIMIT_MS).catch(noop);
      }
    }
  };

  return signer;
}
