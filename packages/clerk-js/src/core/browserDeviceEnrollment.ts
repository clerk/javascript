import { createCookieHandler } from '@clerk/shared/cookie';
import type { ClientJSON, ClientResource } from '@clerk/shared/types';
import { timeLimit } from '@clerk/shared/utils';

import { getCookieDomain } from './auth/getCookieDomain';
import type {
  BrowserDeviceBindingSigner,
  BrowserDeviceDispatch,
  BrowserDevicePublicJwk,
  BrowserDeviceRecoveryOutcome,
} from './browserDeviceBinding';
import {
  bytesToB64Url,
  DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX,
  HANDOFF_CODE_PARAM,
  OAUTH_HANDOFF_PARAM,
  OAUTH_HANDOFF_STATE_PARAM,
  parseDeviceBindingCallback,
  safeDecode,
  stripDeviceBindingCallbackUrl,
  TICKET_PARAM,
  tryCall,
} from './browserDeviceCallback';
import { type BrowserDeviceKeyRecord, KEY_LIMIT_MS } from './browserDeviceKey';
import type { FapiClient, FapiFetchAttempt, FapiRequestInit, FapiSendGuard } from './fapiClient';

const DEVICE_BINDING_PATH_BASE = '/client/device_binding/';
export const DEVICE_BINDING_DISCOVER_PATH = `${DEVICE_BINDING_PATH_BASE}discover`;
export const DEVICE_BINDING_APPROVE_PATH = `${DEVICE_BINDING_PATH_BASE}approve`;
export const DEVICE_BINDING_COMPLETE_PATH = `${DEVICE_BINDING_PATH_BASE}complete`;
export const DEVICE_BINDING_KEYS_PATH = `${DEVICE_BINDING_PATH_BASE}keys`;
export const DEVICE_BINDING_RESET_PATH = `${DEVICE_BINDING_PATH_BASE}reset`;

const KEY_RELINK_COOKIE = '__clerk_key_relink';
const STATE_PARAM = '__clerk_key_state';
const CODE_PARAM = '__clerk_key_code';
const ERROR_PARAM = '__clerk_key_error';
const MAX_RETURN_PATH_BYTES = 2048;
const SAFE_TOKEN_RE = /^[A-Za-z0-9._~-]{1,512}$/;
const IPV4_RE = /^\d+(?:\.\d+){3}$/;
const APPROVE_URL_RE = /^https:\/\/([^\s/?#@%\\]+)(\/[^\s?#\\]+)$/i;
const INVALID_APPROVE_PATH_RE = /\/\/|%(?:2f|5c)|%(?![\da-f]{2})/i;
const PHASES = /^(?:awaiting_(?:sponsor|approval)|redeeming|completed|failed)$/;
const FAILED_STATE_TTL_MS = 120_000;
const MAX_CONSECUTIVE_FAILURES = 3;
const REDEEMING_STATE_TTL_MS = 30_000;
const INTERNAL_RECOVERY = Symbol();

export type BrowserDeviceDiscoveryResult =
  | { readonly action: 'resume'; readonly sessionId: string }
  | { readonly action: 'approve'; readonly approveUrl: URL }
  | { readonly action: 'sponsor'; readonly sponsorOrigin: string; readonly ticket?: string }
  | { readonly action: 'return'; readonly redirectUrl: string }
  | { readonly action: 'reset' }
  | { readonly action: 'confirm_reset' }
  | { readonly action: 'unavailable' };

export type BrowserDeviceDiscoveryResponse = {
  readonly ok: boolean;
  readonly result: BrowserDeviceDiscoveryResult;
  readonly status?: number;
  readonly errorCode?: string;
};

export type BrowserDeviceDiscoveryParams = {
  state?: string;
  returnPath?: string;
  ticket?: string;
  requestingOrigin?: string;
  requireExistingKey?: boolean;
  isEnabled?: () => boolean;
  signal?: AbortSignal;
};

export type BrowserDeviceEnrollmentPhase =
  | 'awaiting_sponsor'
  | 'awaiting_approval'
  | 'redeeming'
  | 'completed'
  | 'failed';

export type BrowserDeviceEnrollmentTabState = {
  readonly state: string;
  readonly origin: string;
  readonly jkt: string;
  readonly returnUrl: string;
  readonly clientId?: string;
  readonly handoff?: true;
  readonly hasHistoryState?: boolean;
  readonly historyState?: unknown;
  readonly phase: BrowserDeviceEnrollmentPhase;
  readonly failures?: number;
  readonly createdAt: number;
  readonly expiresAt: number;
};

export type BrowserDeviceEnrollmentOptions = {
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
  setNonce?: (nonce?: string) => void;
  isCurrent?: (dispatch: BrowserDeviceDispatch) => boolean;
  isCallback?: boolean;
  takeCodeCallback?: () => string | null;
  deadline?: () => number;
};

export type BrowserDeviceEnrollmentController = {
  prepareOAuthHandoff: (url: string) => Promise<string>;
  start: (initialHref?: string | null, allowNullClient?: boolean, signal?: AbortSignal) => Promise<boolean>;
  onClientUpdate: (client: ClientResource | null | undefined) => Promise<void>;
  recover: (
    dispatch: BrowserDeviceDispatch,
    attempt: FapiFetchAttempt,
    response: Response,
    request: FapiRequestInit,
  ) => Promise<BrowserDeviceRecoveryOutcome>;
  clearRelink: () => void;
};

type ClientWork = 'renewed' | 'replaced' | 'session_replaced' | 'reset' | 'stopped';
type HoldOff = { readonly evidence: string; readonly asks: number; readonly until: number; seenAt: number };
type RecoveryRequestInit = FapiRequestInit & { [INTERNAL_RECOVERY]?: boolean };

const STOP: BrowserDeviceRecoveryOutcome = { next: 'stop' };
const UNAVAILABLE: BrowserDeviceDiscoveryResult = { action: 'unavailable' };
const DISCOVERY_FAIL: BrowserDeviceDiscoveryResponse = { ok: false, result: UNAVAILABLE };
const t = tryCall;
const parseCb = parseDeviceBindingCallback;
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isTopLevel = (): boolean => Boolean(t(() => window.top === window.self));

const requestOnce = <T>(
  fapiClient: FapiClient,
  init: RecoveryRequestInit,
  sendGuard?: FapiSendGuard,
  recoverable = !sendGuard,
) => {
  const limit = new AbortController();
  init[INTERNAL_RECOVERY] = !recoverable;
  init.signal ??= limit.signal;
  return timeLimit(fapiClient.request<T>(init, { fetchMaxTries: 1, sendGuard }), 10_000, limit);
};

const postDeviceBinding = (
  fapiClient: FapiClient,
  path: string,
  body?: Record<string, string>,
  sendGuard?: FapiSendGuard,
  signal?: AbortSignal,
) =>
  requestOnce<unknown>(
    fapiClient,
    {
      method: 'POST',
      path,
      body: body as unknown as BodyInit,
      credentials: 'include',
      redirect: 'manual',
      cache: 'no-store',
      signal,
    },
    sendGuard,
  );

export function clearKeyRelinkCookies(cookieSuffix?: string): void {
  const raw = t(() => document.cookie);
  if (!raw) {
    return;
  }
  let domain: string | null | undefined;
  for (const name of cookieSuffix ? [`${KEY_RELINK_COOKIE}_${cookieSuffix}`, KEY_RELINK_COOKIE] : [KEY_RELINK_COOKIE]) {
    if (raw.split(';').some(part => part.split('=', 1)[0]?.trim() === name)) {
      domain ??= t(() => getCookieDomain(undefined, undefined, { sameSite: 'Lax', secure: true }));
      const handler = createCookieHandler(name);
      t(() => handler.remove({ path: '/' }));
      if (domain) {
        const d = domain;
        t(() => handler.remove({ domain: d, path: '/' }));
      }
    }
  }
}

const unwrapFapiObject = (payload: unknown): Record<string, unknown> | null => {
  const top = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  return !top
    ? null
    : typeof top.object === 'string'
      ? top
      : top.response && typeof top.response === 'object'
        ? (top.response as Record<string, unknown>)
        : null;
};

export const computeBrowserDeviceKeyJkt = async ({ crv, kty, x, y }: BrowserDevicePublicJwk): Promise<string> =>
  bytesToB64Url(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({ crv, kty, x, y })))),
  );

function parseApproveUrl(raw: string): URL | null {
  const [, authority, path] = APPROVE_URL_RE.exec(raw) ?? [];
  const url =
    path?.endsWith(`/v1${DEVICE_BINDING_APPROVE_PATH}`) &&
    !authority.endsWith(':') &&
    !INVALID_APPROVE_PATH_RE.test(path)
      ? t(() => new URL(raw))
      : null;
  const { hostname, protocol } = window.location;
  return url?.pathname === path && protocol === 'https:' && !hostname.endsWith('.') && !url.hostname.endsWith('.')
    ? url
    : null;
}

const utf8ByteLength = (value: string): number => {
  if (typeof TextEncoder === 'function') {
    return new TextEncoder().encode(value).length;
  }
  try {
    return encodeURIComponent(value).replace(/%[\da-f]{2}/gi, '_').length;
  } catch {
    return value.length * 3;
  }
};
export async function discoverBrowserDeviceBinding(
  fapiClient: FapiClient,
  signer: BrowserDeviceBindingSigner,
  params: BrowserDeviceDiscoveryParams = {},
): Promise<BrowserDeviceDiscoveryResponse> {
  const active = () => (!params.isEnabled || params.isEnabled()) && !signer.nativeObserved && !params.signal?.aborted;
  const mustExist = params.requireExistingKey ?? Boolean(params.ticket);
  if (
    !active() ||
    (mustExist ? !(await signer.loadExistingKey()) : (await signer.ensureKey()).status !== 'ready') ||
    !active()
  ) {
    return DISCOVERY_FAIL;
  }

  const body: Record<string, string> = {};
  if (params.ticket !== undefined) {
    const o = params.requestingOrigin;
    if (
      !SAFE_TOKEN_RE.test(params.ticket) ||
      (o !== undefined &&
        !t(() => {
          const u = new URL(o);
          return u.protocol === 'https:' && u.origin === o && !u.username && !u.password;
        }))
    ) {
      return DISCOVERY_FAIL;
    }
    body.ticket = params.ticket;
    if (o !== undefined) {
      body.requesting_origin = o;
    }
  } else if (params.state !== undefined) {
    if (!SAFE_TOKEN_RE.test(params.state)) {
      return DISCOVERY_FAIL;
    }
    body[STATE_PARAM] = params.state;
    if (
      params.returnPath &&
      params.returnPath.startsWith('/') &&
      !INVALID_APPROVE_PATH_RE.test(params.returnPath) &&
      !params.returnPath.includes('\\') &&
      utf8ByteLength(params.returnPath) <= MAX_RETURN_PATH_BYTES
    ) {
      body.return_path = params.returnPath;
    }
  }

  try {
    const res = await postDeviceBinding(fapiClient, DEVICE_BINDING_DISCOVER_PATH, body, active, params.signal);
    if (!active()) {
      return DISCOVERY_FAIL;
    }
    if (!res.ok || res.status !== 200) {
      return { ok: false, status: res.status, errorCode: res.payload?.errors?.[0]?.code, result: UNAVAILABLE };
    }
    const d = unwrapFapiObject(res.payload);
    let result: BrowserDeviceDiscoveryResult = UNAVAILABLE;
    if (d?.object === 'device_binding_discovery') {
      const { action, session_id: sid, sponsor_origin: so, ticket: tk, redirect_url: ru, approve_url: au } = d;
      const n = Object.keys(d).length;
      if (action === 'resume' && isStr(sid) && !(so || tk || ru)) {
        result = { action, sessionId: sid };
      } else if (action === 'approve' && isStr(au) && n === 3) {
        const approveUrl = parseApproveUrl(au);
        if (approveUrl) {
          result = { action, approveUrl };
        }
      } else if ((action === 'reset' || action === 'confirm_reset') && n === 2) {
        result = { action };
      } else if (
        action === 'sponsor' &&
        isStr(so) &&
        !(sid || ru) &&
        (params.state !== undefined ? isStr(tk) && SAFE_TOKEN_RE.test(tk) : tk === undefined)
      ) {
        result = { action, sponsorOrigin: so, ...(params.state !== undefined ? { ticket: tk as string } : {}) };
      } else if (action === 'return' && isStr(ru) && !(sid || so || tk)) {
        result = { action, redirectUrl: ru };
      }
    }
    return { ok: true, status: 200, result };
  } catch {
    return DISCOVERY_FAIL;
  }
}

function isJsonFaithful(v: unknown, seen = new Set()): boolean {
  const t = typeof v;
  if (v === null || t === 'boolean' || t === 'string') {
    return true;
  }
  if (t === 'number') {
    return Number.isFinite(v) && !Object.is(v, -0);
  }
  if (t !== 'object' || seen.has(v) || Object.getOwnPropertySymbols(v).length) {
    return false;
  }
  seen.add(v);
  const ok = Array.isArray(v)
    ? Object.keys(v).length === v.length && v.every((x, i) => i in v && isJsonFaithful(x, seen))
    : Object.getPrototypeOf(v) === Object.prototype &&
      typeof (v as { toJSON?: unknown }).toJSON !== 'function' &&
      Object.values(Object.getOwnPropertyDescriptors(v)).every(d =>
        Boolean(d.enumerable && 'value' in d && isJsonFaithful(d.value, seen)),
      );
  seen.delete(v);
  return ok;
}

const captureHistoryState = () =>
  t(() =>
    typeof window.history?.replaceState === 'function' &&
    (window.history.state === undefined || isJsonFaithful(window.history.state))
      ? { v: window.history.state }
      : undefined,
  );

const parseSiteUrl = (raw: string, fapiUrl: URL, currentUrl: URL): URL | null =>
  t(() => {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    return u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      (!u.port || u.port === currentUrl.port || u.port === fapiUrl.port) &&
      host &&
      host !== 'localhost' &&
      !host.includes(':') &&
      !IPV4_RE.test(host) &&
      host.includes('.') &&
      !host.endsWith('.')
      ? u
      : undefined;
  });

export function createBrowserDeviceEnrollmentController(
  fapiClient: FapiClient,
  signer: BrowserDeviceBindingSigner,
  options: BrowserDeviceEnrollmentOptions,
): BrowserDeviceEnrollmentController {
  const { frontendApi, isEnabled, navigate } = options;
  const storageKey = `${DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX}${frontendApi}`;
  const now = options.now ?? signer.now;
  const discover = (p?: BrowserDeviceDiscoveryParams) =>
    discoverBrowserDeviceBinding(fapiClient, signer, { requireExistingKey: true, isEnabled, ...p });
  const attempted = new Map<string, number>();
  const consecutiveFailures = new Map<string, number>();
  const classifiedClients = new Set<string>();
  const spentRetries = new WeakMap<FapiRequestInit, number>();
  const renewals = new Map<string | undefined, { readonly generation: number; readonly sessionId: string }>();
  const clientWork = new Map<string, Promise<ClientWork>>();
  let holdOff: HoldOff | undefined;
  let latestClient: ClientResource | null | undefined;
  let lastConfirmResetLoadId = 0;
  let started = false;
  let inFlight = false;
  let suppressAutoEnrollment = false;

  const isActive = () => isEnabled() && !signer.nativeObserved;
  const isEnforced = () =>
    (options.isEnrollmentEnabled ? options.isEnrollmentEnabled() : isEnabled()) && !signer.nativeObserved;
  const isCurrent = (dispatch: BrowserDeviceDispatch) => Boolean(options.isCurrent?.(dispatch));
  const getClient = () => (options.getClient ? options.getClient() : latestClient);
  const getCurUrl = () => t(() => new URL(window.location.href));
  const getFapiUrl = () =>
    t(() => {
      const u = fapiClient.buildUrl({ method: 'GET', path: DEVICE_BINDING_DISCOVER_PATH });
      return u.protocol === 'https:' ? u : undefined;
    });
  const checkSponsor = (raw: string, fapiUrl: URL, cur: URL) => {
    const u = parseSiteUrl(raw, fapiUrl, cur);
    return u && raw === u.origin && u.origin !== cur.origin ? u.origin : null;
  };

  const readState = () =>
    t(() => {
      const raw = sessionStorage.getItem(storageKey);
      if (!raw) {
        return undefined;
      }
      const {
        state,
        origin,
        jkt,
        returnUrl,
        clientId,
        handoff,
        hasHistoryState,
        historyState,
        phase,
        failures,
        createdAt,
        expiresAt,
      } = JSON.parse(raw) as Record<string, unknown>;
      return [state, origin, jkt, returnUrl, phase].every(isStr) &&
        SAFE_TOKEN_RE.test(state as string) &&
        Number.isFinite(createdAt) &&
        Number.isFinite(expiresAt) &&
        PHASES.test(phase as string) &&
        (handoff === undefined || handoff === true) &&
        (hasHistoryState === undefined || typeof hasHistoryState === 'boolean') &&
        (failures === undefined || (typeof failures === 'number' && Number.isInteger(failures) && failures > 0))
        ? ({
            state,
            origin,
            jkt,
            returnUrl,
            ...(isStr(clientId) ? { clientId } : {}),
            ...(handoff === true ? { handoff: true } : {}),
            ...(hasHistoryState
              ? { hasHistoryState: true, ...(historyState !== undefined ? { historyState } : {}) }
              : {}),
            phase,
            ...(typeof failures === 'number' ? { failures } : {}),
            createdAt,
            expiresAt,
          } as BrowserDeviceEnrollmentTabState)
        : undefined;
    });

  const writeState = (value: BrowserDeviceEnrollmentTabState) =>
    Boolean(
      t(() => {
        const s = JSON.stringify(value);
        sessionStorage.setItem(storageKey, s);
        return sessionStorage.getItem(storageKey) === s;
      }),
    );

  const removeState = () => Boolean(t(() => (sessionStorage.removeItem(storageKey), 1)));

  const replaceUrl = (rel: string, origin: string, hasState?: boolean, nextState?: unknown) =>
    Boolean(
      t(
        () =>
          window.location.origin === origin &&
          (window.history.replaceState(hasState ? nextState : window.history.state, '', rel), 1),
      ),
    );

  const markFailed = (stored: BrowserDeviceEnrollmentTabState) => {
    const failures = (stored.failures ?? 0) + 1;
    const expiresAt = now() + FAILED_STATE_TTL_MS * 2 ** Math.min(failures - 1, MAX_CONSECUTIVE_FAILURES - 1);
    writeState({ ...stored, phase: 'failed', failures, expiresAt });
    return { failures, expiresAt };
  };

  const finishAndRestore = (
    stored: BrowserDeviceEnrollmentTabState,
    phase: BrowserDeviceEnrollmentPhase = 'failed',
    persist = true,
  ): boolean => {
    if (persist) {
      if (phase === 'failed') {
        markFailed(stored);
      } else {
        const { failures: _, ...rest } = stored;
        writeState({ ...rest, phase });
        if (phase === 'completed') {
          attempted.clear();
          consecutiveFailures.clear();
        }
      }
    }
    return Boolean(
      t(() => {
        const p = new URL(stored.returnUrl);
        if (p.origin !== window.location.origin) {
          return;
        }
        const cleaned = stripDeviceBindingCallbackUrl(p.href);
        const target = new URL(cleaned ? cleaned.cleanUrl : p.href);
        if (target.origin !== window.location.origin || target.pathname.startsWith('//')) {
          return;
        }
        if (navigate && (target.pathname !== window.location.pathname || target.search !== window.location.search)) {
          signer.handoffNavigating = true;
          if (!t(() => (navigate(target, { replace: true }), 1))) {
            signer.handoffNavigating = false;
            return;
          }
          return 1;
        }
        replaceUrl(
          `${target.pathname}${target.search}${target.hash}`,
          target.origin,
          stored.hasHistoryState,
          stored.historyState,
        );
        return;
      }),
    );
  };

  const isLiveState = (expected: BrowserDeviceEnrollmentTabState) =>
    JSON.stringify(readState()) === JSON.stringify(expected);

  const isStoredClientMismatch = (stored: BrowserDeviceEnrollmentTabState) => {
    const cur = getClient();
    return Boolean(cur && (!cur.deviceBinding || (stored.clientId && cur.id !== stored.clientId)));
  };

  const hasBoundClient = (id?: string, key?: 'none' | 'unknown' | '!enrolled', requireSession = true) => {
    const cur = getClient();
    return Boolean(
      cur?.deviceBinding &&
      (!requireSession || cur.signedInSessions.length > 0) &&
      (id === undefined || (cur.id || '') === id) &&
      (!key || (key === '!enrolled' ? cur.deviceBinding.key !== 'enrolled' : cur.deviceBinding.key === key)),
    );
  };

  const loadKeyJkt = async (create?: boolean): Promise<[BrowserDeviceKeyRecord, string] | null> => {
    const key = create
      ? await signer.ensureKey().then(s => (s.status === 'ready' ? s.key : null))
      : await signer.loadExistingKey();
    const jkt = key && (await computeBrowserDeviceKeyJkt(key.publicJwk).catch(() => null));
    return key && jkt ? [key, jkt] : null;
  };

  const refreshClient = (
    canApply: (data: ClientJSON) => boolean,
    signal?: AbortSignal,
    sendGuard?: FapiSendGuard,
    recoverable?: boolean,
  ) => {
    const apply = options.applyClient;
    return apply
      ? requestOnce<ClientJSON>(fapiClient, { method: 'GET', path: '/client', signal }, sendGuard, recoverable)
          .then(res => {
            const data = (res.ok && !signal?.aborted && (res.payload?.response ?? res.payload)) as ClientJSON | false;
            if (data && canApply(data)) {
              apply(data);
            }
          })
          .catch(() => {})
      : Promise.resolve();
  };

  const evidenceFor = (key: BrowserDeviceKeyRecord): string => {
    const client = getClient();
    const uat = t(() => document.cookie.split(/; */).filter(c => c.startsWith('__client_uat'))) ?? [];
    return [
      client?.id,
      options.getSessionId?.(),
      client?.lastActiveSessionId,
      key.publicJwk.x,
      signer.generation,
      ...uat,
    ].join();
  };

  const isHeldOff = (evidence: string): boolean => {
    const seenAt = now();
    if (holdOff?.evidence !== evidence || Math.abs(seenAt - holdOff.seenAt) > 15_000) {
      holdOff = undefined;
      return false;
    }
    holdOff.seenAt = seenAt;
    return seenAt < holdOff.until;
  };

  const holdOffNext = (evidence: string, { status }: BrowserDeviceDiscoveryResponse): void => {
    const asks = holdOff?.asks ?? 0;
    const seenAt = now();
    holdOff = {
      evidence,
      asks: asks + 1,
      until: seenAt + (asks || (status !== undefined && status < 500) ? Math.min(5_000 * 3 ** asks, 300_000) : 0),
      seenAt,
    };
  };

  const saveTab = (
    phase: BrowserDeviceEnrollmentPhase,
    state: string,
    url: URL,
    jkt: string,
    hist: { v: unknown },
    clientId?: string,
    handoff?: true,
    failures?: number,
  ): BrowserDeviceEnrollmentTabState | null => {
    const ts = now();
    const tab: BrowserDeviceEnrollmentTabState = {
      state,
      origin: url.origin,
      jkt,
      returnUrl: stripDeviceBindingCallbackUrl(url.href)?.cleanUrl ?? url.href,
      ...(clientId ? { clientId } : {}),
      ...(handoff ? { handoff: true } : {}),
      hasHistoryState: true,
      ...(hist.v !== undefined ? { historyState: hist.v } : {}),
      phase,
      ...(failures ? { failures } : {}),
      createdAt: ts,
      expiresAt: ts + 120_000,
    };
    return writeState(tab) ? tab : null;
  };

  async function handleCodeRedemption(
    expectedPhase: 'awaiting_sponsor' | 'awaiting_approval',
    stateParam: string | null,
    codeParam: string | null,
    errorParam: string | null,
    allowNullClient = false,
    handoff = false,
    signal?: AbortSignal,
  ): Promise<boolean> {
    if (signal?.aborted || !stateParam || !SAFE_TOKEN_RE.test(stateParam) || !isEnforced()) {
      return false;
    }
    const currentUrl = getCurUrl();
    const stored = readState();
    const clientId = getClient()?.id;
    const active = () => isEnforced() && getClient()?.id === clientId && getCurUrl()?.origin === currentUrl?.origin;
    const canRedeem = (s: BrowserDeviceEnrollmentTabState) =>
      !signal?.aborted &&
      (handoff
        ? active() && isTopLevel()
        : isEnforced() &&
          (allowNullClient || Boolean(getClient())) &&
          (!isStoredClientMismatch(s) || (removeState(), false)));
    if (!currentUrl || !stored || stored.state !== stateParam || !canRedeem(stored)) {
      return false;
    }
    if (
      stored.phase !== expectedPhase ||
      stored.origin !== currentUrl.origin ||
      now() > stored.expiresAt ||
      errorParam !== null ||
      !codeParam ||
      !SAFE_TOKEN_RE.test(codeParam)
    ) {
      finishAndRestore(stored, 'failed', stored.phase === expectedPhase);
      return false;
    }
    const loaded = await loadKeyJkt();
    if (!canRedeem(stored) || !isLiveState(stored)) {
      return false;
    }
    if (now() > stored.expiresAt || loaded?.[1] !== stored.jkt) {
      finishAndRestore(stored);
      return false;
    }
    if (getClient()?.deviceBinding?.key === 'enrolled') {
      finishAndRestore(stored, 'completed');
      return true;
    }
    const redeeming: BrowserDeviceEnrollmentTabState = {
      ...stored,
      phase: 'redeeming',
      expiresAt: Math.min(stored.expiresAt, now() + REDEEMING_STATE_TTL_MS),
    };
    if (!writeState(redeeming)) {
      return false;
    }

    let enrolled = false;
    try {
      const response = await postDeviceBinding(
        fapiClient,
        DEVICE_BINDING_KEYS_PATH,
        handoff ? { handoff_code: codeParam, [STATE_PARAM]: stateParam } : { code: codeParam },
        handoff
          ? () => !signal?.aborted && active() && isLiveState(redeeming) && now() <= redeeming.expiresAt
          : signal
            ? () => !signal.aborted
            : undefined,
        signal,
      );
      const data = response.ok && response.status === 200 ? unwrapFapiObject(response.payload) : null;
      enrolled =
        data?.object === 'device_binding_key' &&
        data.enrolled === true &&
        (data.jkt === undefined || data.jkt === stored.jkt) &&
        (data.origin === undefined || data.origin === currentUrl.origin);
    } catch {
      enrolled = false;
    }

    if (!canRedeem(stored) || !isLiveState(redeeming)) {
      return false;
    }
    const ok = enrolled && now() <= redeeming.expiresAt;
    if (ok) {
      clearKeyRelinkCookies(options.getCookieSuffix?.());
    }
    const navigated = finishAndRestore(stored, ok ? 'completed' : 'failed');
    if (ok) {
      if (handoff) {
        if (!navigated) {
          await refreshClient(data => active() && Boolean(data.device_binding), undefined, active);
        }
      } else if (!allowNullClient) {
        const before = getClient();
        const id = stored.clientId ?? (before?.id || '');
        const hadSessions = Boolean(before?.signedInSessions.length);
        if (options.onEnrolled) {
          void options.onEnrolled();
        } else if (!navigated) {
          void refreshClient(() => isActive() && hasBoundClient(id, '!enrolled', hadSessions));
        }
      }
    }
    return ok;
  }

  async function start(initialHref?: string | null, allowNullClient = false, signal?: AbortSignal): Promise<boolean> {
    if (started || !isEnforced()) {
      return false;
    }
    started = true;

    const curUrl = getCurUrl();
    const href = initialHref ?? curUrl?.href;
    const parsed = href ? parseCb(href) : null;
    if (!parsed) {
      if (!initialHref && curUrl) {
        const cleaned = stripDeviceBindingCallbackUrl(curUrl.href);
        if (cleaned) {
          replaceUrl(cleaned.rel, curUrl.origin);
        }
      }
      return false;
    }
    suppressAutoEnrollment = true;
    if (!initialHref && (!curUrl || !replaceUrl(parsed.rel, curUrl.origin) || parseCb(window.location.href))) {
      return false;
    }

    const src = parsed.fromHash ? parsed.h : parsed.q;
    const ticket = parsed.h[TICKET_PARAM] ?? null;
    const oauthReceipt = parsed.q[OAUTH_HANDOFF_PARAM] ?? null;
    const handoffCode = parsed.q[HANDOFF_CODE_PARAM] ?? null;

    inFlight = true;
    try {
      if (oauthReceipt !== null) {
        const liveUrl = getCurUrl();
        const startingClient = getClient()?.id;
        const active = () => isEnforced() && getClient()?.id === startingClient && getCurUrl()?.href === liveUrl?.href;
        const hist =
          navigate && liveUrl && SAFE_TOKEN_RE.test(oauthReceipt) && isTopLevel() ? captureHistoryState() : null;
        const state = hist ? t(() => bytesToB64Url(crypto.getRandomValues(new Uint8Array(24)))) : null;
        const loaded = state ? await loadKeyJkt(true) : null;
        if (navigate && liveUrl && hist && state && loaded && active()) {
          const res = await postDeviceBinding(
            fapiClient,
            DEVICE_BINDING_DISCOVER_PATH,
            { oauth_handoff: oauthReceipt, [STATE_PARAM]: state },
            active,
          ).catch(() => null);
          const data = res?.ok ? unwrapFapiObject(res.payload) : null;
          const raw = data?.action === 'approve' && isStr(data.approve_url) ? data.approve_url : '';
          const url = raw && parseApproveUrl(raw.split('?', 1)[0]) ? t(() => new URL(raw)) : null;
          const sp = url?.searchParams;
          const redir = sp ? t(() => new URL(sp.get('redirect_url') || '')) : null;
          if (
            active() &&
            url &&
            sp &&
            !url.hash &&
            [...sp].length === 4 &&
            redir?.origin === liveUrl.origin &&
            redir.pathname === liveUrl.pathname &&
            sp.get(STATE_PARAM) === state &&
            sp.get('jkt') === loaded[1] &&
            SAFE_TOKEN_RE.test(sp.get('__clerk_key_handoff') || '') &&
            saveTab('awaiting_approval', state, liveUrl, loaded[1], hist, undefined, true)
          ) {
            signer.handoffNavigating = true;
            if (!t(() => (navigate(url, { replace: true }), 1))) {
              signer.handoffNavigating = false;
              removeState();
            }
          }
        }
        return false;
      }
      if (ticket !== null) {
        const fapiUrl = getFapiUrl();
        const startClientId = getClient()?.id;
        if (
          navigate &&
          !signal?.aborted &&
          SAFE_TOKEN_RE.test(ticket) &&
          isEnforced() &&
          isTopLevel() &&
          curUrl?.protocol === 'https:' &&
          fapiUrl &&
          startClientId &&
          hasBoundClient(startClientId)
        ) {
          const res = await discover({ ticket, signal, isEnabled: isEnforced });
          if (
            res.ok &&
            res.result.action === 'return' &&
            !signal?.aborted &&
            isEnforced() &&
            isTopLevel() &&
            hasBoundClient(startClientId)
          ) {
            const u = parseSiteUrl(res.result.redirectUrl, fapiUrl, curUrl);
            if (u) {
              const p =
                u.origin !== curUrl.origin &&
                u.pathname.startsWith('/') &&
                !INVALID_APPROVE_PATH_RE.test(u.pathname) &&
                !u.search &&
                u.hash.slice(1).split('&').length === 2
                  ? parseCb(u.href)
                  : null;
              const hasCode = SAFE_TOKEN_RE.test(p?.h[CODE_PARAM] || '');
              const hasError = SAFE_TOKEN_RE.test(p?.h[ERROR_PARAM] || '');
              const isAppReturn =
                p?.rel === u.pathname && SAFE_TOKEN_RE.test(p.h[STATE_PARAM] || '') && hasCode !== hasError;
              const isFapiComplete =
                u.pathname.endsWith(`/v1${DEVICE_BINDING_COMPLETE_PATH}`) &&
                !INVALID_APPROVE_PATH_RE.test(u.pathname) &&
                !u.hash &&
                u.search.slice(1).split('&').length === 2 &&
                SAFE_TOKEN_RE.test(u.searchParams.get(STATE_PARAM) || '') &&
                SAFE_TOKEN_RE.test(u.searchParams.get(CODE_PARAM) || '');
              if (isAppReturn || isFapiComplete) {
                signer.handoffNavigating = true;
                if (!t(() => (navigate(u, { replace: true }), 1))) {
                  signer.handoffNavigating = false;
                }
              }
            }
          }
        }
        return false;
      }
      return await handleCodeRedemption(
        parsed.fromHash ? 'awaiting_sponsor' : 'awaiting_approval',
        src[STATE_PARAM] ?? null,
        handoffCode ?? src[CODE_PARAM] ?? null,
        src[ERROR_PARAM] ?? null,
        allowNullClient,
        handoffCode !== null,
        signal,
      );
    } finally {
      inFlight = false;
      const live = readState();
      if (!signer.handoffNavigating && live?.phase !== 'awaiting_sponsor' && live?.phase !== 'awaiting_approval') {
        suppressAutoEnrollment = false;
      }
    }
  }

  async function onClientUpdate(client: ClientResource | null | undefined): Promise<void> {
    latestClient = client;
    if (!isActive() || !client) {
      return;
    }
    const binding = client.deviceBinding;
    if (!binding) {
      const stored = readState();
      if (stored && !(stored.handoff && stored.phase === 'awaiting_approval' && now() <= stored.expiresAt)) {
        removeState();
      }
      consecutiveFailures.clear();
      return;
    }
    if (!client.signedInSessions.length || inFlight) {
      return;
    }
    const startId = client.id || '';
    if (binding.key === 'none') {
      const deadline = options.deadline?.();
      const timeoutMs = Math.min(5_000, deadline ? deadline - Date.now() : 5_000);
      if (!options.applyClient || classifiedClients.has(startId) || timeoutMs <= 0) {
        return;
      }
      classifiedClients.add(startId);
      const ac = new AbortController();
      const canClassify = () => !ac.signal.aborted && isActive() && hasBoundClient(startId, 'none');
      await timeLimit(
        signer
          .ensureKey()
          .then(s => (s.status === 'ready' && canClassify() ? refreshClient(canClassify, ac.signal) : undefined)),
        timeoutMs,
        ac,
      ).catch(() => {});
      return;
    }
    if (suppressAutoEnrollment || binding.key !== 'unknown' || !isEnforced()) {
      return;
    }
    const stillEligible = () => isEnforced() && !suppressAutoEnrollment && hasBoundClient(startId, 'unknown');
    const key = await signer.loadExistingKey();
    if (key && (await signer.isReplaced(key))) {
      await refreshClient(stillEligible, undefined, stillEligible, true);
      return;
    }
    await tryStartEnrollment(startId, stillEligible);
  }

  async function tryStartEnrollment(
    startClientId: string,
    stillEligible: () => boolean,
    precomputed?: Extract<BrowserDeviceDiscoveryResult, { action: 'approve' | 'sponsor' }>,
  ): Promise<void> {
    const currentUrl = getCurUrl();
    const fapiUrl = getFapiUrl();
    if (
      !navigate ||
      !isEnforced() ||
      !isTopLevel() ||
      suppressAutoEnrollment ||
      inFlight ||
      (precomputed && options.isCallback) ||
      currentUrl?.protocol !== 'https:' ||
      !fapiUrl
    ) {
      return;
    }
    const loaded = await loadKeyJkt();
    const evidence = loaded && evidenceFor(loaded[0]);
    const jkt = loaded?.[1];
    const attemptKey = `${startClientId}:${jkt}`;
    const attemptedUntil = attempted.get(attemptKey);
    if (
      !jkt ||
      !evidence ||
      inFlight ||
      !isEnforced() ||
      !stillEligible() ||
      (!precomputed && isHeldOff(evidence)) ||
      (attemptedUntil !== undefined && now() <= attemptedUntil)
    ) {
      return;
    }
    if (attemptedUntil !== undefined) {
      attempted.delete(attemptKey);
    }
    const stored = readState();
    const awaiting = stored?.phase === 'awaiting_sponsor' || stored?.phase === 'awaiting_approval';
    const interrupted = awaiting || stored?.phase === 'redeeming';
    const exhausted = stored?.phase === 'failed' && (stored.failures ?? 0) >= MAX_CONSECUTIVE_FAILURES;
    const hasExpiry = interrupted || (stored?.phase === 'failed' && !exhausted);
    const sameTabContext = Boolean(
      stored &&
      !stored.handoff &&
      stored.origin === currentUrl.origin &&
      stored.jkt === jkt &&
      (!stored.clientId || !startClientId || stored.clientId === startClientId),
    );
    if (sameTabContext && stored && (!hasExpiry || now() <= stored.expiresAt)) {
      if (awaiting) {
        const { failures, expiresAt } = markFailed(stored);
        consecutiveFailures.set(attemptKey, failures);
        attempted.set(attemptKey, failures >= MAX_CONSECUTIVE_FAILURES ? Infinity : expiresAt);
      }
      return;
    }
    const storedPriorFailures =
      sameTabContext && stored
        ? stored.phase === 'failed'
          ? (stored.failures ?? 1)
          : interrupted
            ? (stored.failures ?? 0) + 1
            : (stored.failures ?? 0)
        : 0;
    const priorFailures = Math.max(storedPriorFailures, consecutiveFailures.get(attemptKey) ?? 0);
    if (priorFailures >= MAX_CONSECUTIVE_FAILURES) {
      if (sameTabContext && stored) {
        markFailed({ ...stored, failures: priorFailures - 1 });
      }
      consecutiveFailures.set(attemptKey, priorFailures);
      attempted.set(attemptKey, Infinity);
      return;
    }
    if (priorFailures > 0) {
      consecutiveFailures.set(attemptKey, priorFailures);
    }
    const expectedPreState = sameTabContext && stored ? stored : null;
    if ((!expectedPreState && stored && !removeState()) || !t(() => sessionStorage) || !captureHistoryState()) {
      return;
    }

    inFlight = true;
    try {
      let actionResult = precomputed;
      if (!actionResult) {
        const initial = await discover({ isEnabled: isEnforced });
        const stateUnchanged = expectedPreState ? isLiveState(expectedPreState) : readState() === null;
        if (initial.result.action === 'unavailable') {
          holdOffNext(evidence, initial);
        }
        if (
          !isEnforced() ||
          !stillEligible() ||
          !initial.ok ||
          (initial.result.action !== 'approve' && initial.result.action !== 'sponsor') ||
          !stateUnchanged
        ) {
          if (priorFailures > 0 && stateUnchanged && (!initial.ok || initial.result.action === 'unavailable')) {
            const nextFailures = priorFailures + 1;
            const expiresAt = expectedPreState
              ? markFailed({ ...expectedPreState, failures: priorFailures }).expiresAt
              : now() + FAILED_STATE_TTL_MS * 2 ** Math.min(nextFailures - 1, MAX_CONSECUTIVE_FAILURES - 1);
            consecutiveFailures.set(attemptKey, nextFailures);
            attempted.set(attemptKey, nextFailures >= MAX_CONSECUTIVE_FAILURES ? Infinity : expiresAt);
          }
          return;
        }
        actionResult = initial.result;
      }

      const liveUrl = getCurUrl();
      const liveHist = captureHistoryState();
      const state = t(() => bytesToB64Url(crypto.getRandomValues(new Uint8Array(24))));
      if (
        !isEnforced() ||
        !liveUrl ||
        liveUrl.origin !== currentUrl.origin ||
        !liveHist ||
        !state ||
        (actionResult.action === 'sponsor' && !checkSponsor(actionResult.sponsorOrigin, fapiUrl, liveUrl))
      ) {
        return;
      }
      const tabState = saveTab(
        actionResult.action === 'approve' ? 'awaiting_approval' : 'awaiting_sponsor',
        state,
        liveUrl,
        jkt,
        liveHist,
        startClientId,
        undefined,
        priorFailures || undefined,
      );
      if (!tabState) {
        return;
      }
      attempted.set(attemptKey, tabState.expiresAt);
      const fail = () => {
        const { failures, expiresAt } = markFailed(tabState);
        consecutiveFailures.set(attemptKey, failures);
        attempted.set(attemptKey, failures >= MAX_CONSECUTIVE_FAILURES ? Infinity : expiresAt);
      };
      if (actionResult.action === 'approve') {
        const { approveUrl } = actionResult;
        if (!isEnforced()) {
          removeState();
          return;
        }
        signer.handoffNavigating = true;
        if (
          !t(() => {
            approveUrl.searchParams.set('jkt', jkt);
            approveUrl.searchParams.set('redirect_url', `${liveUrl.origin}${liveUrl.pathname}`);
            approveUrl.searchParams.set(STATE_PARAM, state);
            navigate(approveUrl);
            return 1;
          })
        ) {
          signer.handoffNavigating = false;
          fail();
        }
        return;
      }

      const ticketRes = await discover({ state, returnPath: liveUrl.pathname, isEnabled: isEnforced });
      if (!isLiveState(tabState)) {
        return;
      }
      if (!isEnforced() || !stillEligible()) {
        if (isActive() && isStoredClientMismatch(tabState)) {
          removeState();
        }
        return;
      }
      if (now() > tabState.expiresAt) {
        fail();
        return;
      }
      const navUrl = getCurUrl();
      if (navUrl?.origin !== tabState.origin) {
        return;
      }
      const r = ticketRes.ok && ticketRes.result.action === 'sponsor' ? ticketRes.result : null;
      const ticket = r?.ticket;
      const validatedSponsor = ticket ? checkSponsor(r.sponsorOrigin, fapiUrl, navUrl) : null;
      if (!validatedSponsor || !ticket) {
        fail();
        return;
      }
      if (!isEnforced()) {
        return;
      }
      const rawHome = options.getHomeUrl?.();
      const home = rawHome ? t(() => new URL(rawHome)) : null;
      const sponsorBase =
        home &&
        home.origin === validatedSponsor &&
        !home.username &&
        !home.password &&
        home.pathname.startsWith('/') &&
        !INVALID_APPROVE_PATH_RE.test(home.pathname)
          ? `${validatedSponsor}${home.pathname}`
          : `${validatedSponsor}/`;
      signer.handoffNavigating = true;
      if (
        !t(() => {
          navigate(new URL(`${sponsorBase}#${TICKET_PARAM}=${encodeURIComponent(ticket)}`));
          return 1;
        })
      ) {
        signer.handoffNavigating = false;
        fail();
      }
    } finally {
      inFlight = false;
    }
  }

  async function renew(
    dispatch: BrowserDeviceDispatch,
    sessionId: string,
    recordRenewal = true,
  ): Promise<ClientWork | 'undecided'> {
    const res = await postDeviceBinding(
      fapiClient,
      `/client/sessions/${encodeURIComponent(sessionId)}/tokens`,
      {},
      () => isCurrent(dispatch),
    ).catch(() => null);
    if (res?.ok && res.status === 200) {
      const nextGen = ++signer.generation;
      if (recordRenewal) {
        renewals.set(dispatch.clientId, { generation: nextGen, sessionId });
      }
      if (isCurrent(dispatch)) {
        clearRelink();
      }
      return 'renewed';
    }
    const code = res?.payload?.errors?.[0]?.code;
    return res?.status === 404 ||
      res?.status === 400 ||
      (res?.status === 401 && (code === 'device_binding_key_mismatch' || !code?.startsWith('device_binding_')))
      ? 'undecided'
      : 'stopped';
  }

  const holdsKey = ({ key }: BrowserDeviceDispatch) =>
    signer.state.status === 'ready' && signer.state.key.publicJwk.x === key.publicJwk.x;

  async function reset(dispatch: BrowserDeviceDispatch, evidence: string, isClientGet: boolean): Promise<ClientWork> {
    const sendGuard = () => isCurrent(dispatch);
    const work = await signer
      .withLock<ClientWork>(
        async limit => {
          const { signal } = limit;
          const replaced = await signer.isReplaced(dispatch.key, limit);
          if (replaced === null || signal.aborted) {
            return 'stopped';
          }
          if (replaced || evidenceFor(dispatch.key) !== evidence) {
            return 'replaced';
          }
          const res = await postDeviceBinding(fapiClient, DEVICE_BINDING_RESET_PATH, undefined, sendGuard, signal);
          const data = res.ok && res.status === 200 ? unwrapFapiObject(res.payload) : null;
          if (signal.aborted || data?.object !== 'device_binding_reset' || data.reset !== true) {
            return 'stopped';
          }
          signer.generation++;
          return 'reset';
        },
        { workTimeoutMs: 5_000 },
      )
      .catch(() => null);
    if (work !== 'reset' || !sendGuard()) {
      return work === 'replaced' ? work : 'stopped';
    }
    options.setNonce?.();
    removeState();
    consecutiveFailures.clear();
    clearRelink();
    void options.onReset?.().catch(() => {});
    if (!isClientGet) {
      await refreshClient(client => !client.device_binding && sendGuard(), undefined, sendGuard);
    }
    return 'reset';
  }

  async function settleClient(
    dispatch: BrowserDeviceDispatch,
    sessionId: string | undefined,
    keyRefused: boolean,
    isClientGet: boolean,
    parentSignal?: AbortSignal | null,
  ): Promise<ClientWork> {
    const callback = isClientGet && options.takeCodeCallback?.();
    if (callback) {
      const ac = new AbortController();
      const onParentAbort = () => ac.abort();
      if (parentSignal?.aborted) {
        ac.abort();
      } else {
        parentSignal?.addEventListener('abort', onParentAbort, { once: true });
      }
      try {
        return (await timeLimit(start(callback, true, ac.signal), KEY_LIMIT_MS, ac).catch(() => false))
          ? 'renewed'
          : 'stopped';
      } finally {
        parentSignal?.removeEventListener('abort', onParentAbort);
      }
    }
    if (sessionId && !keyRefused) {
      const work = await renew(dispatch, sessionId);
      if (work !== 'undecided') {
        return work;
      }
    }
    const held = await signer.loadExistingKey();
    if (!held || !isCurrent(dispatch)) {
      return 'stopped';
    }
    if (!holdsKey(dispatch) || (await signer.isReplaced(held))) {
      return 'replaced';
    }
    const evidence = evidenceFor(held);
    if (isHeldOff(evidence)) {
      return 'stopped';
    }
    const answer = await discover({ isEnabled: () => isCurrent(dispatch) && holdsKey(dispatch) });
    let work: ClientWork = 'stopped';
    const { result } = answer;
    if (!holdsKey(dispatch)) {
      work = 'replaced';
    } else if (result.action === 'resume') {
      if (sessionId !== result.sessionId) {
        const client = getClient();
        const knownSession = dispatch.sessionIds
          ? dispatch.sessionIds.includes(result.sessionId)
          : !client || client.signedInSessions.some(s => s.id === result.sessionId);
        if ((await renew(dispatch, result.sessionId, knownSession)) === 'renewed') {
          work = knownSession ? 'renewed' : 'session_replaced';
        }
      }
    } else if (result.action === 'reset') {
      work = await reset(dispatch, evidence, isClientGet);
    } else if (result.action === 'confirm_reset') {
      const loadId = options.getLoadId ? options.getLoadId() : !getClient() ? 1 : 0;
      if (isClientGet && loadId > 0 && loadId !== lastConfirmResetLoadId) {
        lastConfirmResetLoadId = loadId;
        work = await reset(dispatch, evidence, isClientGet);
      }
    } else if (result.action === 'approve' || result.action === 'sponsor') {
      if (await signer.isReplaced(dispatch.key)) {
        work = 'replaced';
      } else {
        await tryStartEnrollment(
          dispatch.clientId || '',
          () => isEnforced() && isCurrent(dispatch) && !suppressAutoEnrollment,
          result,
        );
      }
    }
    if (work === 'stopped' || work === 'reset') {
      holdOffNext(work === 'reset' ? evidenceFor(held) : evidence, answer);
    } else {
      holdOff = undefined;
    }
    return work;
  }

  const share = (key: string, run: () => Promise<ClientWork>) => {
    let work = clientWork.get(key);
    if (!work) {
      work = run().finally(() => clientWork.delete(key));
      clientWork.set(key, work);
    }
    return work;
  };

  async function recover(
    dispatch: BrowserDeviceDispatch,
    attempt: FapiFetchAttempt,
    response: Response,
    request: FapiRequestInit,
  ): Promise<BrowserDeviceRecoveryOutcome> {
    const first = await (typeof response.clone === 'function' ? response.clone() : response)
      .json()
      .then((b: { errors?: Array<Record<string, unknown>> } | null) => (Array.isArray(b?.errors) ? b.errors[0] : null))
      .catch(() => null);
    const code = isStr(first?.code) ? first.code : undefined;
    const meta = first?.meta && typeof first.meta === 'object' ? (first.meta as Record<string, unknown>) : undefined;
    if (!isCurrent(dispatch)) {
      return STOP;
    }
    const path = request.path || '';
    const isTokens = attempt.method === 'POST' && /^\/client\/sessions\/[^/]+\/tokens\/?$/.test(path);
    const isClientGet = attempt.method === 'GET' && path === '/client';
    const internal = (request as RecoveryRequestInit)[INTERNAL_RECOVERY];
    const spent = spentRetries.get(request) ?? 0;
    const retry = (kind: number, signedFor: BrowserDeviceDispatch | null = dispatch): BrowserDeviceRecoveryOutcome => (
      spentRetries.set(request, spent | kind),
      { next: 'retry', dispatch: signedFor }
    );

    if (code === 'device_binding_nonce_required') {
      if (spent & 1 || !isTokens || !isStr(meta?.nonce)) {
        return STOP;
      }
      options.setNonce?.(meta.nonce);
      return retry(1);
    }
    if (code === 'device_binding_proof_invalid') {
      const serverTime = meta?.server_time as number;
      const age = serverTime - dispatch.signedAt;
      if (spent & 2 || !Number.isSafeInteger(serverTime) || serverTime <= 0 || (age <= 300 && age >= -30)) {
        return STOP;
      }
      signer.clockOffsetMs = serverTime * 1000 - signer.now();
      return retry(2);
    }

    const keyRefused = code === 'device_binding_key_mismatch';
    if (
      !(keyRefused || (code === 'device_binding_credential_invalid' && !isTokens)) ||
      spent & 4 ||
      dispatch.bound === false ||
      path.startsWith(DEVICE_BINDING_PATH_BASE) ||
      internal
    ) {
      return STOP;
    }
    if (/^\/client\/sign_(?:ins|ups)\/?$/.test(path)) {
      holdOff = undefined;
    }
    const inPath = path.match(/^\/client\/sessions\/([^/]+)(?:\/|$)/)?.[1];
    const sessionId =
      (inPath && safeDecode(inPath, false)) ||
      request.sessionId ||
      attempt.url.searchParams.get('_clerk_session_id') ||
      dispatch.sessionId;
    const lastRenewal = renewals.get(dispatch.clientId);
    const renewedForDispatch =
      !keyRefused &&
      lastRenewal !== undefined &&
      lastRenewal.generation > dispatch.generation &&
      (!dispatch.sessionIds || dispatch.sessionIds.includes(lastRenewal.sessionId));
    let work: ClientWork = renewedForDispatch
      ? 'renewed'
      : await share(
          `${dispatch.clientId}:${sessionId}:${dispatch.sessionIds?.join(',') ?? ''}:${dispatch.key.publicJwk.x}`,
          () => settleClient(dispatch, sessionId, keyRefused, isClientGet, request.signal),
        );
    if ((work === 'replaced' || work === 'session_replaced') && internal === undefined && getClient()) {
      const sessionReplaced = work === 'session_replaced';
      work = await share(`${dispatch.clientId}:${sessionReplaced ? 'session' : 'key'}`, async () => {
        let clientId: string | undefined;
        const stillCurrent = () => isCurrent(dispatch);
        await refreshClient(client => ((clientId = client.id), stillCurrent()), undefined, stillCurrent, true);
        return !sessionReplaced && clientId && clientId === dispatch.clientId ? 'renewed' : 'replaced';
      });
    }
    if (work === 'stopped' || (work !== 'renewed' && !isClientGet)) {
      return STOP;
    }
    const replaced = work === 'replaced' || work === 'session_replaced';
    return retry(replaced || !holdsKey(dispatch) ? 0 : 4, replaced ? null : dispatch);
  }

  const clearRelink = () => {
    if (isActive()) {
      clearKeyRelinkCookies(options.getCookieSuffix?.());
    }
  };

  async function prepareOAuthHandoff(raw: string): Promise<string> {
    const current = getCurUrl();
    const returnUrl = raw && current ? t(() => new URL(raw, current)) : null;
    if (
      !current ||
      returnUrl?.origin !== current.origin ||
      current.protocol !== 'https:' ||
      !isTopLevel() ||
      !isEnforced() ||
      getClient()?.signedInSessions.length
    ) {
      return raw;
    }
    const loaded = await loadKeyJkt(true);
    const state = t(() => bytesToB64Url(crypto.getRandomValues(new Uint8Array(24))));
    const ts = now();
    if (
      !loaded ||
      !state ||
      !isEnforced() ||
      getCurUrl()?.href !== current.href ||
      !writeState({
        state,
        origin: current.origin,
        jkt: loaded[1],
        returnUrl: returnUrl.href,
        handoff: true,
        phase: 'awaiting_approval',
        createdAt: ts,
        expiresAt: ts + 600_000,
      })
    ) {
      return raw;
    }
    returnUrl.search += `${returnUrl.search ? '&' : '?'}${OAUTH_HANDOFF_STATE_PARAM}=${state}`;
    return returnUrl.href;
  }

  return { prepareOAuthHandoff, start, onClientUpdate, recover, clearRelink };
}
