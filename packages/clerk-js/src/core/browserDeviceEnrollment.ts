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
import { callbackName, TICKET_PARAM } from './browserDeviceCallback';
import { type BrowserDeviceKeyRecord, DEVICE_BINDING_LOCK_PREFIX, withNamedLock } from './browserDeviceKey';
import type { FapiClient, FapiFetchAttempt, FapiRequestInit, FapiSendGuard } from './fapiClient';

const DEVICE_BINDING_PATH_BASE = '/client/device_binding/';
export const DEVICE_BINDING_DISCOVER_PATH = `${DEVICE_BINDING_PATH_BASE}discover`;
export const DEVICE_BINDING_APPROVE_PATH = `${DEVICE_BINDING_PATH_BASE}approve`;
export const DEVICE_BINDING_KEYS_PATH = `${DEVICE_BINDING_PATH_BASE}keys`;
export const DEVICE_BINDING_RESET_PATH = `${DEVICE_BINDING_PATH_BASE}reset`;

const STORAGE_PREFIX = '__clerk_device_binding_enrollment:';
const KEY_RELINK_COOKIE = '__clerk_key_relink';
const KEY_PARAM_PREFIX = '__clerk_key_';
const STATE_PARAM = `${KEY_PARAM_PREFIX}state`;
const CODE_PARAM = `${KEY_PARAM_PREFIX}code`;
const ERROR_PARAM = `${KEY_PARAM_PREFIX}error`;
const CODE_CREDENTIAL_INVALID = 'device_binding_credential_invalid';
const CODE_NONCE_REQUIRED = 'device_binding_nonce_required';
const CODE_PROOF_INVALID = 'device_binding_proof_invalid';
const CODE_KEY_MISMATCH = 'device_binding_key_mismatch';
const RETRY_NONCE = 1;
const RETRY_SKEW = 2;
const RETRY_CLIENT = 4;
const PROOF_MAX_AGE_SEC = 300;
const PROOF_MAX_AHEAD_SEC = 30;
const ENROLLMENT_STATE_TTL_MS = 120_000;
const MAX_RETURN_PATH_BYTES = 2048;
const REQUEST_LIMIT_MS = 10_000;
const LOCK_LIMIT_MS = 5_000;
const HOLD_OFF_MS = 5_000;
const HOLD_OFF_MAX_MS = 300_000;
const IDLE_GAP_MS = 15_000;
const SAFE_TOKEN_RE = /^[A-Za-z0-9._~-]{1,512}$/;
const IPV4_RE = /^\d+(?:\.\d+){3}$/;
const APPROVE_URL_RE = /^https:\/\/[^\s/?#@\\]+(\/[^\s?#\\]+)$/i;
const PHASES = /^(?:awaiting_(?:sponsor|approval)|redeeming|completed|failed)$/;
const TOKENS_PATH_RE = /^\/client\/sessions\/[^/]+\/tokens\/?$/;
const SIGN_IN_PATH_RE = /^\/client\/sign_(?:ins|ups)\/?$/;
const SESSION_PATH_RE = /^\/client\/sessions\/([^/]+)(?:\/|$)/;
const INTERNAL_RECOVERY = Symbol();

export type BrowserDeviceDiscoveryResult =
  | { readonly action: 'resume'; readonly sessionId: string }
  | { readonly action: 'approve'; readonly approveUrl: URL }
  | { readonly action: 'sponsor'; readonly sponsorOrigin: string; readonly ticket?: string }
  | { readonly action: 'return'; readonly redirectUrl: string }
  | { readonly action: 'reset' }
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
  readonly hasHistoryState?: boolean;
  readonly historyState?: unknown;
  readonly phase: BrowserDeviceEnrollmentPhase;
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
  getSessionId?: () => string | undefined;
  getCookieSuffix?: () => string | undefined;
  setNonce?: (nonce?: string) => void;
  isCurrent?: (dispatch: BrowserDeviceDispatch) => boolean;
  isCallback?: boolean;
  takeCodeCallback?: () => string | null;
  deadline?: () => number;
};

export type BrowserDeviceEnrollmentController = {
  start: (initialHref?: string | null, allowNullClient?: boolean) => Promise<boolean>;
  onClientUpdate: (client: ClientResource | null | undefined) => Promise<void>;
  recover: (
    dispatch: BrowserDeviceDispatch,
    attempt: FapiFetchAttempt,
    response: Response,
    request: FapiRequestInit,
  ) => Promise<BrowserDeviceRecoveryOutcome>;
  clearRelink: () => void;
};

type ClientWork = 'renewed' | 'replaced' | 'reset' | 'stopped';

type HoldOff = { readonly evidence: string; readonly asks: number; readonly until: number; seenAt: number };

const STOP: BrowserDeviceRecoveryOutcome = { next: 'stop' };
const UNAVAILABLE: BrowserDeviceDiscoveryResult = { action: 'unavailable' };
const DISCOVERY_FAIL: BrowserDeviceDiscoveryResponse = { ok: false, result: UNAVAILABLE };
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const tryOr = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

const bytesToBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const safeDecode = (raw: string, plusAsSpace: boolean): string =>
  tryOr(() => decodeURIComponent(plusAsSpace ? raw.replace(/\+/g, ' ') : raw), '');
const UNFAITHFUL = Symbol();

function extractDeviceBindingCallback(href: string) {
  const url = tryOr(() => new URL(href), null);
  if (!url) {
    return null;
  }
  const qFound: Record<string, string> = {};
  const hFound: Record<string, string> = {};
  let flags = 0;
  const strip = (raw: string, target: Record<string, string>): string => {
    if (raw.length < 2) {
      return raw;
    }
    const isQuery = raw[0] === '?';
    let hit = false;
    const kept = raw
      .slice(1)
      .split('&')
      .filter(part => {
        const eq = part.indexOf('=');
        const key = callbackName(part, isQuery);
        if (key) {
          hit = true;
          if (key !== TICKET_PARAM) {
            flags |= isQuery ? 1 : 2;
          }
          target[key] ??= eq < 0 ? '' : safeDecode(part.slice(eq + 1), isQuery);
          return false;
        }
        return true;
      });
    return hit ? (kept.some(v => isQuery || v) ? `${raw[0]}${kept.join('&')}` : '') : raw;
  };
  const nextSearch = strip(url.search, qFound);
  const nextHash = strip(url.hash, hFound);
  if (hFound[TICKET_PARAM] === undefined && !flags) {
    return null;
  }
  const rel = `${url.pathname}${nextSearch}${nextHash}`;
  const fromHash = Boolean(flags & 2);
  const src = fromHash ? hFound : qFound;
  return [
    rel,
    `${url.origin}${rel}`,
    hFound[TICKET_PARAM] ?? null,
    fromHash,
    src[STATE_PARAM] ?? null,
    src[CODE_PARAM] ?? null,
    src[ERROR_PARAM] ?? null,
  ] as const;
}

type RecoveryRequestInit = FapiRequestInit & { [INTERNAL_RECOVERY]?: boolean };

function requestOnce<T>(
  fapiClient: FapiClient,
  init: RecoveryRequestInit,
  sendGuard?: FapiSendGuard,
  recoverable = !sendGuard,
) {
  const limit = new AbortController();
  init[INTERNAL_RECOVERY] = !recoverable;
  init.signal ??= limit.signal;
  return timeLimit(fapiClient.request<T>(init, { fetchMaxTries: 1, sendGuard }), REQUEST_LIMIT_MS, limit);
}

function postDeviceBinding(
  fapiClient: FapiClient,
  path: string,
  body?: Record<string, string>,
  sendGuard?: FapiSendGuard,
  signal?: AbortSignal,
) {
  const init: RecoveryRequestInit = {
    method: 'POST',
    path,
    body: body as unknown as BodyInit,
    credentials: 'include',
    redirect: 'manual',
    cache: 'no-store',
    signal,
  };
  return requestOnce<unknown>(fapiClient, init, sendGuard);
}

type ParsedFapiError = {
  readonly code: string;
  readonly meta?: Record<string, unknown>;
};

async function parseFapiError(response: Response): Promise<ParsedFapiError | null> {
  try {
    const body = (await (typeof response.clone === 'function' ? response.clone() : response).json()) as {
      errors?: unknown;
    } | null;
    const first = Array.isArray(body?.errors) ? (body.errors[0] as Record<string, unknown> | undefined) : undefined;
    if (!first || typeof first.code !== 'string' || !first.code) {
      return null;
    }
    const meta = first.meta && typeof first.meta === 'object' ? (first.meta as Record<string, unknown>) : undefined;
    return { code: first.code, meta };
  } catch {
    return null;
  }
}

const getPageSite = () => getCookieDomain(undefined, undefined, { sameSite: 'Lax', secure: true });

export function clearKeyRelinkCookies(cookieSuffix?: string): void {
  const raw = tryOr(() => document.cookie, '');
  if (!raw) {
    return;
  }
  const present = new Set(
    raw
      .split(';')
      .map(part => part.split('=', 1)[0]?.trim())
      .filter(Boolean),
  );
  const names = cookieSuffix ? [`${KEY_RELINK_COOKIE}_${cookieSuffix}`, KEY_RELINK_COOKIE] : [KEY_RELINK_COOKIE];
  const matching = names.filter(name => present.has(name));
  if (!matching.length) {
    return;
  }
  const domain = tryOr(getPageSite, '');
  for (const name of matching) {
    const handler = createCookieHandler(name);
    tryOr(() => handler.remove({ path: '/' }), undefined);
    if (domain) {
      tryOr(() => handler.remove({ domain, path: '/' }), undefined);
    }
  }
}

function unwrapFapiObject(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const top = payload as Record<string, unknown>;
  if (typeof top.object === 'string') {
    return top;
  }
  return top.response && typeof top.response === 'object' ? (top.response as Record<string, unknown>) : null;
}

export async function computeBrowserDeviceKeyJkt(jwk: BrowserDevicePublicJwk): Promise<string> {
  const { crv, kty, x, y } = jwk;
  return bytesToBase64Url(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({ crv, kty, x, y })))),
  );
}

const parseApproveUrl = (raw: string): URL | null =>
  tryOr(() => {
    const path = APPROVE_URL_RE.exec(raw)?.[1];
    if (!path?.endsWith(`/v1${DEVICE_BINDING_APPROVE_PATH}`)) {
      return null;
    }
    const url = new URL(raw);
    const { hostname, protocol } = window.location;
    if (
      url.pathname !== path ||
      protocol !== 'https:' ||
      !hostname.includes('.') ||
      hostname.endsWith('.') ||
      IPV4_RE.test(hostname)
    ) {
      return null;
    }
    const tldts = window.tldts;
    if (typeof tldts?.getDomain === 'function') {
      const options = { allowPrivateDomains: true };
      const site = tldts.getDomain(hostname, options);
      return site && site === tldts.getDomain(url.hostname, options) ? url : null;
    }
    const site = getPageSite();
    return site && `.${hostname}`.endsWith(`.${site}`) && `.${url.hostname}`.endsWith(`.${site}`) ? url : null;
  }, null);

function parseDiscoveryResult(payload: unknown, expectTicket: boolean): BrowserDeviceDiscoveryResult {
  const d = unwrapFapiObject(payload);
  if (d?.object !== 'device_binding_discovery') {
    return UNAVAILABLE;
  }
  const { action, session_id: sid, sponsor_origin: so, ticket: tk, redirect_url: ru, approve_url: au } = d;
  if (action === 'resume' && isStr(sid) && !(so || tk || ru)) {
    return { action, sessionId: sid };
  }
  if (action === 'approve' && isStr(au) && Object.keys(d).length === 3) {
    const approveUrl = parseApproveUrl(au);
    return approveUrl ? { action, approveUrl } : UNAVAILABLE;
  }
  if (action === 'reset' && Object.keys(d).length === 2) {
    return { action };
  }
  if (
    action === 'sponsor' &&
    isStr(so) &&
    !(sid || ru) &&
    (expectTicket ? isStr(tk) && SAFE_TOKEN_RE.test(tk) : tk === undefined)
  ) {
    return { action, sponsorOrigin: so, ...(expectTicket ? { ticket: tk as string } : {}) };
  }
  return action === 'return' && isStr(ru) && !(sid || so || tk) ? { action, redirectUrl: ru } : UNAVAILABLE;
}

const isExactHttpsOrigin = (raw: string): boolean =>
  tryOr(() => {
    const u = new URL(raw);
    return u.protocol === 'https:' && u.origin === raw && !u.username && !u.password;
  }, false);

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
  const active = () => (!params.isEnabled || params.isEnabled()) && !signer.nativeObserved;
  if (!active()) {
    return DISCOVERY_FAIL;
  }
  const mustExist = params.requireExistingKey ?? Boolean(params.ticket);
  if ((mustExist ? !(await signer.loadExistingKey()) : (await signer.ensureKey()).status !== 'ready') || !active()) {
    return DISCOVERY_FAIL;
  }

  const body: Record<string, string> = {};
  if (params.ticket !== undefined) {
    const reqOrigin = params.requestingOrigin;
    if (!SAFE_TOKEN_RE.test(params.ticket) || (reqOrigin !== undefined && !isExactHttpsOrigin(reqOrigin))) {
      return DISCOVERY_FAIL;
    }
    body.ticket = params.ticket;
    if (reqOrigin !== undefined) {
      body.requesting_origin = reqOrigin;
    }
  } else if (params.state !== undefined) {
    if (!SAFE_TOKEN_RE.test(params.state)) {
      return DISCOVERY_FAIL;
    }
    body[STATE_PARAM] = params.state;
    if (
      params.returnPath &&
      params.returnPath.startsWith('/') &&
      !INVALID_PATH_RE.test(params.returnPath) &&
      !params.returnPath.includes('\\') &&
      utf8ByteLength(params.returnPath) <= MAX_RETURN_PATH_BYTES
    ) {
      body.return_path = params.returnPath;
    }
  }

  try {
    const res = await postDeviceBinding(fapiClient, DEVICE_BINDING_DISCOVER_PATH, body, active);
    if (!active()) {
      return DISCOVERY_FAIL;
    }
    if (!res.ok || res.status !== 200) {
      return { ok: false, status: res.status, errorCode: res.payload?.errors?.[0]?.code, result: UNAVAILABLE };
    }
    return { ok: true, status: 200, result: parseDiscoveryResult(res.payload, params.state !== undefined) };
  } catch {
    return DISCOVERY_FAIL;
  }
}

const isTopLevelDocument = (): boolean => tryOr(() => window.top === window.self, false);

function isJsonFaithful(v: unknown, seen: Set<unknown>): boolean {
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

const captureHistoryState = (): unknown =>
  tryOr(() => {
    if (typeof window.history?.replaceState !== 'function') {
      return UNFAITHFUL;
    }
    const state = window.history.state;
    return state === undefined || isJsonFaithful(state, new Set()) ? state : UNFAITHFUL;
  }, UNFAITHFUL);

function isAllowedSiteHost(targetHost: string, fapiHost: string, frontendApi: string, currentHost: string): boolean {
  const host = targetHost.toLowerCase();
  if (!host || host === 'localhost' || host.includes(':') || IPV4_RE.test(host) || !host.includes('.')) {
    return false;
  }
  const fapi = fapiHost.toLowerCase();
  const tldts = window.tldts;
  if (typeof tldts?.getDomain === 'function') {
    const opts = { allowPrivateDomains: false };
    const td = tldts.getDomain(host, opts);
    const fd = tldts.getDomain(fapi, opts);
    if (td && fd) {
      return td === fd;
    }
  }
  const stripClerk = (h: string) => (h.startsWith('clerk.') ? h.slice(6) : '');
  let base = stripClerk(frontendApi.split(':')[0].toLowerCase()) || stripClerk(fapi);
  if (!base) {
    const a = fapi.split('.');
    const cur = currentHost.toLowerCase();
    if (fapi === cur) {
      base = a.length >= 3 ? a.slice(1).join('.') : fapi;
    } else {
      const b = cur.split('.');
      let i = 1;
      while (i <= Math.min(a.length, b.length) && a[a.length - i] === b[b.length - i]) {
        i++;
      }
      base = i > 2 ? a.slice(a.length - i + 1).join('.') : '';
    }
  }
  return Boolean(base && (host === base || host.endsWith(`.${base}`)));
}

const parseSiteUrl = (raw: string, fapiUrl: URL, frontendApi: string, currentUrl: URL): URL | null =>
  tryOr(() => {
    const u = new URL(raw);
    return u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      (!u.port || u.port === currentUrl.port || u.port === fapiUrl.port) &&
      isAllowedSiteHost(u.hostname, fapiUrl.hostname, frontendApi, currentUrl.hostname)
      ? u
      : null;
  }, null);

function validateSponsorOrigin(raw: string, fapiUrl: URL, frontendApi: string, currentUrl: URL): string | null {
  const u = parseSiteUrl(raw, fapiUrl, frontendApi, currentUrl);
  return u && raw === u.origin && u.origin !== currentUrl.origin ? u.origin : null;
}

function validateReturnRedirectUrl(raw: string, fapiUrl: URL, frontendApi: string, currentUrl: URL): URL | null {
  const u = parseSiteUrl(raw, fapiUrl, frontendApi, currentUrl);
  const parts = u && u.hash.length > 1 ? u.hash.slice(1).split('&') : [];
  if (
    !u ||
    u.origin === currentUrl.origin ||
    !u.pathname.startsWith('/') ||
    INVALID_PATH_RE.test(u.pathname) ||
    u.search ||
    parts.length !== 2
  ) {
    return null;
  }
  let mask = 0;
  for (const part of parts) {
    const eq = part.indexOf('=');
    const k = eq > 0 ? safeDecode(part.slice(0, eq), false) : '';
    const bit = k === STATE_PARAM ? 1 : k === CODE_PARAM || k === ERROR_PARAM ? 2 : 0;
    if (!bit || mask & bit || !SAFE_TOKEN_RE.test(safeDecode(part.slice(eq + 1), false))) {
      return null;
    }
    mask |= bit;
  }
  return mask === 3 ? u : null;
}

const parseTabState = (raw: string): BrowserDeviceEnrollmentTabState | null => {
  const { state, origin, jkt, returnUrl, clientId, hasHistoryState, historyState, phase, createdAt, expiresAt } =
    JSON.parse(raw) as Record<string, unknown>;
  return [state, origin, jkt, returnUrl, phase].every(isStr) &&
    SAFE_TOKEN_RE.test(state as string) &&
    Number.isFinite(createdAt) &&
    Number.isFinite(expiresAt) &&
    PHASES.test(phase as string) &&
    (hasHistoryState === undefined || typeof hasHistoryState === 'boolean')
    ? {
        state: state as string,
        origin: origin as string,
        jkt: jkt as string,
        returnUrl: returnUrl as string,
        ...(isStr(clientId) ? { clientId } : {}),
        ...(hasHistoryState ? { hasHistoryState: true, ...(historyState !== undefined ? { historyState } : {}) } : {}),
        phase: phase as BrowserDeviceEnrollmentPhase,
        createdAt: createdAt as number,
        expiresAt: expiresAt as number,
      }
    : null;
};

export function createBrowserDeviceEnrollmentController(
  fapiClient: FapiClient,
  signer: BrowserDeviceBindingSigner,
  options: BrowserDeviceEnrollmentOptions,
): BrowserDeviceEnrollmentController {
  const { frontendApi, isEnabled, navigate } = options;
  const storageKey = `${STORAGE_PREFIX}${frontendApi}`;
  const now = options.now ?? signer.now;
  const discover = (p?: BrowserDeviceDiscoveryParams) =>
    discoverBrowserDeviceBinding(fapiClient, signer, { requireExistingKey: true, isEnabled, ...p });
  const attempted = new Set<string>();
  const classifiedClients = new Set<string>();
  const unprovenKeys = new Set<string>();
  const spentRetries = new WeakMap<FapiRequestInit, number>();
  const renewals = new Map<string | undefined, number>();
  const clientWork = new Map<string, Promise<ClientWork>>();
  let holdOff: HoldOff | undefined;
  let latestClient: ClientResource | null | undefined;
  let started = false;
  let inFlight = false;
  let suppressAutoEnrollment = false;

  const isActive = () => isEnabled() && !signer.nativeObserved;
  const isCurrent = (dispatch: BrowserDeviceDispatch) => Boolean(options.isCurrent?.(dispatch));
  const getCurrentClient = () => (options.getClient ? options.getClient() : latestClient);

  const readState = () =>
    tryOr(() => {
      const raw = sessionStorage.getItem(storageKey);
      return raw ? parseTabState(raw) : null;
    }, null);

  const writeState = (value: BrowserDeviceEnrollmentTabState) =>
    tryOr(() => {
      const serialized = JSON.stringify(value);
      sessionStorage.setItem(storageKey, serialized);
      return sessionStorage.getItem(storageKey) === serialized;
    }, false);

  const removeState = () =>
    tryOr(() => {
      sessionStorage.removeItem(storageKey);
      return true;
    }, false);

  const getCurrentUrl = () => tryOr(() => new URL(window.location.href), null);

  const getFapiUrl = (path: string) =>
    tryOr(() => {
      const url = fapiClient.buildUrl({ method: 'GET', path });
      return url.protocol === 'https:' ? url : null;
    }, null);

  const replaceUrl = (relativeUrl: string, origin: string, hasState?: boolean, nextState?: unknown) =>
    tryOr(() => {
      if (window.location.origin === origin) {
        window.history.replaceState(hasState ? nextState : window.history.state, '', relativeUrl);
        return true;
      }
      return false;
    }, false);

  const restoreReturnUrl = (stored: BrowserDeviceEnrollmentTabState) =>
    tryOr(() => {
      const parsed = new URL(stored.returnUrl);
      if (parsed.origin !== window.location.origin) {
        return;
      }
      const extracted = extractDeviceBindingCallback(parsed.href);
      const target = new URL(extracted ? extracted[1] : parsed.href);
      if (target.origin !== window.location.origin || target.pathname.startsWith('//')) {
        return;
      }
      if (target.pathname !== window.location.pathname || target.search !== window.location.search) {
        signer.handoffNavigating = true;
        if (!tryOr(() => (navigate(target, { replace: true }), true), false)) {
          signer.handoffNavigating = false;
        }
        return;
      }
      replaceUrl(
        `${target.pathname}${target.search}${target.hash}`,
        target.origin,
        stored.hasHistoryState,
        stored.historyState,
      );
    }, undefined);

  const setPhase = (stored: BrowserDeviceEnrollmentTabState, phase: BrowserDeviceEnrollmentPhase = 'failed'): boolean =>
    writeState({ ...stored, phase });

  const finishAndRestore = (
    stored: BrowserDeviceEnrollmentTabState,
    phase: BrowserDeviceEnrollmentPhase = 'failed',
    persist = true,
  ): void => {
    if (persist) {
      setPhase(stored, phase);
    }
    restoreReturnUrl(stored);
  };

  const isLiveState = (expected: BrowserDeviceEnrollmentTabState) =>
    JSON.stringify(readState()) === JSON.stringify(expected);

  const isStoredClientMismatch = (stored: BrowserDeviceEnrollmentTabState): boolean => {
    const cur = getCurrentClient();
    return Boolean(cur && (!cur.deviceBinding || (stored.clientId && cur.id !== stored.clientId)));
  };

  const hasBoundClient = (id?: string, key?: 'none' | 'unknown' | '!enrolled', requireSession = true) => {
    const cur = getCurrentClient();
    return Boolean(
      cur?.deviceBinding &&
      (!requireSession || cur.signedInSessions.length > 0) &&
      (id === undefined || (cur.id || '') === id) &&
      (!key || (key === '!enrolled' ? cur.deviceBinding.key !== 'enrolled' : cur.deviceBinding.key === key)),
    );
  };

  const stillValidForStored = (stored: BrowserDeviceEnrollmentTabState, allowNullClient = false): boolean => {
    const cur = getCurrentClient();
    if (!isActive() || (!allowNullClient && !cur)) {
      return false;
    }
    if (isStoredClientMismatch(stored)) {
      removeState();
      return false;
    }
    return true;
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

  const loadMatchingJkt = async (expectedJkt: string): Promise<string | null> => {
    const key = await signer.loadExistingKey();
    const jkt = key ? await computeBrowserDeviceKeyJkt(key.publicJwk).catch(() => null) : null;
    return jkt === expectedJkt ? jkt : null;
  };

  const withKeyLock = <T>(run: (signal: AbortSignal) => Promise<T>): Promise<T | null> =>
    new Promise(resolve => {
      const limit = new AbortController();
      const expire = () => {
        limit.abort();
        resolve(null);
      };
      const waiting = setTimeout(expire, LOCK_LIMIT_MS);
      void withNamedLock(`${DEVICE_BINDING_LOCK_PREFIX}${frontendApi}`, async () => {
        clearTimeout(waiting);
        if (!limit.signal.aborted) {
          await timeLimit(run(limit.signal), LOCK_LIMIT_MS, limit).then(resolve, expire);
        }
      });
    });

  const evidenceFor = (key: BrowserDeviceKeyRecord): string => {
    const client = getCurrentClient();
    const uat = tryOr(() => document.cookie.split(/; */).filter(c => c.startsWith('__client_uat')), []);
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
    if (holdOff?.evidence !== evidence || Math.abs(seenAt - holdOff.seenAt) > IDLE_GAP_MS) {
      holdOff = undefined;
      return false;
    }
    holdOff.seenAt = seenAt;
    return seenAt < holdOff.until;
  };

  const holdOffNext = (evidence: string, { status }: BrowserDeviceDiscoveryResponse): void => {
    const asks = holdOff?.asks ?? 0;
    const seenAt = now();
    const answered = status !== undefined && status < 500;
    const wait = asks || answered ? Math.min(HOLD_OFF_MS * 3 ** asks, HOLD_OFF_MAX_MS) : 0;
    holdOff = { evidence, asks: asks + 1, until: seenAt + wait, seenAt };
  };

  async function handleSponsorTicket(ticket: string): Promise<void> {
    if (!navigate || !SAFE_TOKEN_RE.test(ticket) || !isActive() || !isTopLevelDocument()) {
      return;
    }
    const currentUrl = getCurrentUrl();
    const fapiUrl = getFapiUrl(DEVICE_BINDING_DISCOVER_PATH);
    if (!currentUrl || currentUrl.protocol !== 'https:' || !fapiUrl) {
      return;
    }
    const startClientId = getCurrentClient()?.id;
    if (!startClientId || !hasBoundClient(startClientId)) {
      return;
    }
    const res = await discover({ ticket, isEnabled: isEnforced });
    if (
      !res.ok ||
      res.result.action !== 'return' ||
      !isEnforced() ||
      !isTopLevelDocument() ||
      !hasBoundClient(startClientId)
    ) {
      return;
    }
    const validatedRedirect = validateReturnRedirectUrl(res.result.redirectUrl, fapiUrl, frontendApi, currentUrl);
    if (validatedRedirect) {
      signer.handoffNavigating = true;
      if (!tryOr(() => (navigate(validatedRedirect, { replace: true }), true), false)) {
        signer.handoffNavigating = false;
      }
    }
  }

  async function handleCodeRedemption(
    expectedPhase: 'awaiting_sponsor' | 'awaiting_approval',
    stateParam: string | null,
    codeParam: string | null,
    errorParam: string | null,
    allowNullClient = false,
  ): Promise<boolean> {
    if (!stateParam || !SAFE_TOKEN_RE.test(stateParam) || !isActive()) {
      return false;
    }
    const currentUrl = getCurrentUrl();
    const stored = readState();
    if (!currentUrl || !stored || stored.state !== stateParam || !stillValidForStored(stored, allowNullClient)) {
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
      if (errorParam === 'unproven' && stored.phase === 'awaiting_approval') {
        if (stored.clientId) {
          unprovenKeys.add(`${stored.clientId}:${stored.jkt}`);
        }
      }
      finishAndRestore(stored, 'failed', stored.phase === expectedPhase);
      return false;
    }
    const jkt = await loadMatchingJkt(stored.jkt);
    if (!stillValidForStored(stored, allowNullClient) || !isLiveState(stored)) {
      return false;
    }
    if (now() > stored.expiresAt || !jkt) {
      finishAndRestore(stored);
      return false;
    }
    if (getCurrentClient()?.deviceBinding?.key === 'enrolled') {
      finishAndRestore(stored, 'completed');
      return true;
    }
    const redeeming: BrowserDeviceEnrollmentTabState = { ...stored, phase: 'redeeming' };
    if (!writeState(redeeming)) {
      return false;
    }

    let enrolled = false;
    try {
      const response = await postDeviceBinding(fapiClient, DEVICE_BINDING_KEYS_PATH, { code: codeParam });
      const data = response.ok && response.status === 200 ? unwrapFapiObject(response.payload) : null;
      enrolled =
        data?.object === 'device_binding_key' &&
        data.enrolled === true &&
        (data.jkt === undefined || data.jkt === stored.jkt) &&
        (data.origin === undefined || data.origin === currentUrl.origin);
    } catch {
      enrolled = false;
    }

    if (!stillValidForStored(stored, allowNullClient) || !isLiveState(redeeming)) {
      return false;
    }
    const ok = enrolled && now() <= redeeming.expiresAt;
    finishAndRestore(stored, ok ? 'completed' : 'failed');
    if (ok) {
      clearKeyRelinkCookies(options.getCookieSuffix?.());
      if (!allowNullClient) {
        const before = getCurrentClient();
        const id = stored.clientId ?? (before?.id || '');
        const hadSessions = Boolean(before?.signedInSessions.length);
        void (options.onEnrolled
          ? options.onEnrolled()
          : refreshClient(() => isActive() && hasBoundClient(id, '!enrolled', hadSessions)));
      }
    }
    return ok;
  }

  async function start(initialHref?: string | null, allowNullClient = false): Promise<boolean> {
    if (started || !isActive()) {
      return false;
    }
    started = true;

    const curUrl = getCurrentUrl();
    const href = initialHref ?? curUrl?.href ?? null;
    const extracted = href ? extractDeviceBindingCallback(href) : null;
    if (!extracted) {
      return false;
    }
    const [rel, , ticket, fromHash, state, code, error] = extracted;
    suppressAutoEnrollment = true;
    if (
      !initialHref &&
      (!curUrl || !replaceUrl(rel, curUrl.origin) || extractDeviceBindingCallback(window.location.href))
    ) {
      return false;
    }

    inFlight = true;
    try {
      if (ticket !== null) {
        await handleSponsorTicket(ticket);
        return false;
      }
      return await handleCodeRedemption(
        fromHash ? 'awaiting_sponsor' : 'awaiting_approval',
        state,
        code,
        error,
        allowNullClient,
      );
    } finally {
      inFlight = false;
    }
  }

  async function onClientUpdate(client: ClientResource | null | undefined): Promise<void> {
    latestClient = client;
    if (!isActive() || !client) {
      return;
    }

    const binding = client.deviceBinding;
    if (!binding) {
      if (readState()) {
        removeState();
      }
      return;
    }

    if (suppressAutoEnrollment || client.signedInSessions.length === 0 || inFlight) {
      return;
    }

    if (binding.key === 'none') {
      const startId = client.id || '';
      const deadline = options.deadline?.();
      const timeoutMs = Math.min(5_000, deadline ? deadline - Date.now() : 5_000);
      if (!options.applyClient || classifiedClients.has(startId) || timeoutMs <= 0) {
        return;
      }
      classifiedClients.add(startId);
      const ac = new AbortController();
      let timer!: ReturnType<typeof setTimeout>;
      const aborted = new Promise<null>(r => {
        timer = setTimeout(() => {
          ac.abort();
          r(null);
        }, timeoutMs);
        (timer as { unref?: () => void }).unref?.();
      });
      const canClassify = () =>
        !ac.signal.aborted && isActive() && !suppressAutoEnrollment && hasBoundClient(startId, 'none');
      try {
        if ((await Promise.race([signer.ensureKey(), aborted]))?.status === 'ready' && canClassify()) {
          await Promise.race([refreshClient(canClassify, ac.signal), aborted]);
        }
      } finally {
        clearTimeout(timer);
      }
      return;
    }

    if (binding.key !== 'unknown' || !isEnforced() || !isTopLevelDocument()) {
      return;
    }

    const startClientId = client.id || '';
    const stillEligible = () => isActive() && !suppressAutoEnrollment && hasBoundClient(startClientId, 'unknown');
    const key = await signer.loadExistingKey();
    if (key && (await signer.isReplaced(key))) {
      await refreshClient(stillEligible, undefined, stillEligible, true);
      return;
    }
    await tryStartEnrollment(startClientId, stillEligible);
  }

  async function tryStartEnrollment(
    startClientId: string,
    stillEligible: () => boolean,
    precomputed?: Extract<BrowserDeviceDiscoveryResult, { action: 'approve' | 'sponsor' }>,
  ): Promise<void> {
    if (!navigate || !isActive() || suppressAutoEnrollment || inFlight || (precomputed && options.isCallback)) {
      return;
    }
    const currentUrl = getCurrentUrl();
    const fapiUrl = getFapiUrl(DEVICE_BINDING_DISCOVER_PATH);
    if (!currentUrl || currentUrl.protocol !== 'https:' || !fapiUrl) {
      return;
    }
    const key = await signer.loadExistingKey();
    const jkt = key && (await computeBrowserDeviceKeyJkt(key.publicJwk).catch(() => null));
    const evidence = key && evidenceFor(key);
    if (!jkt || !evidence || !stillEligible() || (!precomputed && isHeldOff(evidence))) {
      return;
    }
    const attemptKey = `${startClientId}:${jkt}`;
    if (attempted.has(attemptKey)) {
      return;
    }
    attempted.add(attemptKey);

    const stored = readState();
    if (
      stored &&
      stored.origin === currentUrl.origin &&
      stored.jkt === jkt &&
      (!stored.clientId || !startClientId || stored.clientId === startClientId)
    ) {
      if (stored.phase === 'awaiting_sponsor' || stored.phase === 'awaiting_approval') {
        setPhase(stored);
      }
      return;
    }
    if ((stored && !removeState()) || !tryOr(() => sessionStorage, null) || captureHistoryState() === UNFAITHFUL) {
      return;
    }

    inFlight = true;
    try {
      let actionResult = precomputed;
      if (!actionResult) {
        const initial = await discover();
        if (initial.result.action === 'unavailable') {
          holdOffNext(evidence, initial);
        }
        if (
          !stillEligible() ||
          !initial.ok ||
          (initial.result.action !== 'approve' && initial.result.action !== 'sponsor') ||
          readState() !== null
        ) {
          return;
        }
        actionResult = initial.result;
      }

      const liveUrl = getCurrentUrl();
      const liveHistory = captureHistoryState();
      const state = tryOr(() => bytesToBase64Url(crypto.getRandomValues(new Uint8Array(24))), '');
      if (!liveUrl || liveUrl.origin !== currentUrl.origin || liveHistory === UNFAITHFUL || !state) {
        return;
      }
      const extractedReturn = extractDeviceBindingCallback(liveUrl.href);
      const returnUrl = extractedReturn ? extractedReturn[1] : liveUrl.href;
      const ts = now();
      if (
        actionResult.action === 'sponsor' &&
        !validateSponsorOrigin(actionResult.sponsorOrigin, fapiUrl, frontendApi, liveUrl)
      ) {
        return;
      }
      const tabState: BrowserDeviceEnrollmentTabState = {
        state,
        origin: liveUrl.origin,
        jkt,
        returnUrl,
        ...(startClientId ? { clientId: startClientId } : {}),
        hasHistoryState: true,
        ...(liveHistory !== undefined ? { historyState: liveHistory } : {}),
        phase: actionResult.action === 'approve' ? 'awaiting_approval' : 'awaiting_sponsor',
        createdAt: ts,
        expiresAt: ts + ENROLLMENT_STATE_TTL_MS,
      };
      if (!writeState(tabState)) {
        return;
      }
      if (actionResult.action === 'approve') {
        const { approveUrl } = actionResult;
        if (
          !tryOr(() => {
            approveUrl.searchParams.set('jkt', jkt);
            approveUrl.searchParams.set('redirect_url', `${liveUrl.origin}${liveUrl.pathname}`);
            approveUrl.searchParams.set(STATE_PARAM, state);
            navigate(approveUrl);
            return true;
          }, false)
        ) {
          signer.handoffNavigating = false;
          setPhase(tabState);
        }
        return;
      }

      const ticketRes = await discover({ state, returnPath: liveUrl.pathname, isEnabled: isEnforced });
      if (!isLiveState(tabState)) {
        return;
      }
      if (!stillEligible()) {
        if (isActive() && isStoredClientMismatch(tabState)) {
          removeState();
        }
        return;
      }
      if (now() > tabState.expiresAt) {
        setPhase(tabState);
        return;
      }
      const navUrl = getCurrentUrl();
      if (navUrl?.origin !== tabState.origin) {
        return;
      }
      const r = ticketRes.ok && ticketRes.result.action === 'sponsor' ? ticketRes.result : null;
      const validatedSponsor = r?.ticket ? validateSponsorOrigin(r.sponsorOrigin, fapiUrl, frontendApi, navUrl) : null;
      if (!validatedSponsor || !r?.ticket) {
        setPhase(tabState);
        return;
      }
      const rawHome = options.getHomeUrl?.();
      const home = rawHome ? tryOr(() => new URL(rawHome), null) : null;
      const sponsorBase =
        home &&
        home.origin === validatedSponsor &&
        !home.username &&
        !home.password &&
        home.pathname.startsWith('/') &&
        !INVALID_PATH_RE.test(home.pathname)
          ? `${validatedSponsor}${home.pathname}`
          : `${validatedSponsor}/`;
      signer.handoffNavigating = true;
      if (
        !tryOr(() => {
          navigate(new URL(`${sponsorBase}#${TICKET_PARAM}=${encodeURIComponent(r.ticket!)}`));
          return true;
        }, false)
      ) {
        signer.handoffNavigating = false;
        setPhase(tabState);
      }
    } finally {
      inFlight = false;
    }
  }

  const explicitSessionId = (request: FapiRequestInit, attempt: FapiFetchAttempt): string | undefined => {
    const inPath = request.path?.match(SESSION_PATH_RE)?.[1];
    return (
      (inPath && safeDecode(inPath, false)) ||
      request.sessionId ||
      attempt.url.searchParams.get('_clerk_session_id') ||
      undefined
    );
  };

  async function renew(dispatch: BrowserDeviceDispatch, sessionId: string): Promise<ClientWork | 'undecided'> {
    const res = await postDeviceBinding(
      fapiClient,
      `/client/sessions/${encodeURIComponent(sessionId)}/tokens`,
      {},
      () => isCurrent(dispatch),
    ).catch(() => null);
    if (res?.ok && res.status === 200) {
      renewals.set(dispatch.clientId, ++signer.generation);
      if (isCurrent(dispatch)) {
        clearRelink();
      }
      return 'renewed';
    }
    const code = res?.payload?.errors?.[0]?.code;
    return res?.status === 404 ||
      res?.status === 400 ||
      (res?.status === 401 && (code === CODE_KEY_MISMATCH || !code?.startsWith('device_binding_')))
      ? 'undecided'
      : 'stopped';
  }

  const holdsKey = ({ key }: BrowserDeviceDispatch): boolean =>
    signer.state.status === 'ready' && signer.state.key.publicJwk.x === key.publicJwk.x;

  async function loadCurrentClient(dispatch: BrowserDeviceDispatch): Promise<ClientWork> {
    let clientId: string | undefined;
    const stillCurrent = () => isCurrent(dispatch);
    const canApply = (client: ClientJSON) => {
      clientId = client.id;
      return stillCurrent();
    };
    await refreshClient(canApply, undefined, stillCurrent, true);
    return clientId && clientId === dispatch.clientId ? 'renewed' : 'replaced';
  }

  async function reset(dispatch: BrowserDeviceDispatch, evidence: string, isClientGet: boolean): Promise<ClientWork> {
    const sendGuard = () => isCurrent(dispatch);
    const work = await withKeyLock<ClientWork>(async signal => {
      const replaced = await signer.isReplaced(dispatch.key, true);
      if (replaced === null) {
        return 'stopped';
      }
      if (replaced || evidenceFor(dispatch.key) !== evidence) {
        return 'replaced';
      }
      const res = await postDeviceBinding(fapiClient, DEVICE_BINDING_RESET_PATH, undefined, sendGuard, signal);
      const data = res.ok && res.status === 200 ? unwrapFapiObject(res.payload) : null;
      if (data?.object !== 'device_binding_reset' || data.reset !== true) {
        return 'stopped';
      }
      signer.generation++;
      return 'reset';
    });
    if (work !== 'reset' || !sendGuard()) {
      return work === 'replaced' ? work : 'stopped';
    }
    options.setNonce?.();
    removeState();
    clearRelink();
    void options.onReset?.().catch(() => {});
    if (!isClientGet) {
      await refreshClient(client => !client.device_binding && sendGuard(), undefined, sendGuard);
    }
    return 'reset';
  }

  async function followDiscovery(
    dispatch: BrowserDeviceDispatch,
    sessionId: string | undefined,
    result: BrowserDeviceDiscoveryResult,
    evidence: string,
    isClientGet: boolean,
  ): Promise<ClientWork> {
    if (!holdsKey(dispatch)) {
      return 'replaced';
    }
    if (result.action === 'resume') {
      if (sessionId === result.sessionId || (await renew(dispatch, result.sessionId)) !== 'renewed') {
        return 'stopped';
      }
      const client = getCurrentClient();
      return !client || client.signedInSessions.some(s => s.id === result.sessionId) ? 'renewed' : 'replaced';
    }
    const jkt = await computeBrowserDeviceKeyJkt(dispatch.key.publicJwk);
    if (result.action === 'reset' || (result.action === 'approve' && unprovenKeys.has(`${dispatch.clientId}:${jkt}`))) {
      return reset(dispatch, evidence, isClientGet);
    }
    if (result.action === 'approve' || result.action === 'sponsor') {
      if (await signer.isReplaced(dispatch.key)) {
        return 'replaced';
      }
      await tryStartEnrollment(dispatch.clientId || '', () => isCurrent(dispatch) && !suppressAutoEnrollment, result);
    }
    return 'stopped';
  }

  async function settleClient(
    dispatch: BrowserDeviceDispatch,
    sessionId: string | undefined,
    keyRefused: boolean,
    isClientGet: boolean,
  ): Promise<ClientWork> {
    const callback = isClientGet && options.takeCodeCallback?.();
    if (callback) {
      return (await start(callback, true)) ? 'renewed' : 'stopped';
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
    const work = await followDiscovery(
      dispatch,
      keyRefused ? undefined : sessionId,
      answer.result,
      evidence,
      isClientGet,
    );
    if (work === 'stopped') {
      holdOffNext(evidence, answer);
    } else if (work === 'reset') {
      holdOffNext(evidenceFor(held), answer);
    } else {
      holdOff = undefined;
    }
    return work;
  }

  function share(key: string, run: () => Promise<ClientWork>): Promise<ClientWork> {
    let work = clientWork.get(key);
    if (!work) {
      work = run().finally(() => clientWork.delete(key));
      clientWork.set(key, work);
    }
    return work;
  }

  function shareClientWork(
    dispatch: BrowserDeviceDispatch,
    sessionId: string | undefined,
    keyRefused: boolean,
    isClientGet: boolean,
  ): Promise<ClientWork> {
    if (!keyRefused && (renewals.get(dispatch.clientId) ?? 0) > dispatch.generation) {
      return Promise.resolve('renewed');
    }
    return share(`${dispatch.clientId}:${sessionId}:${dispatch.key.publicJwk.x}`, () =>
      settleClient(dispatch, sessionId, keyRefused, isClientGet),
    );
  }

  async function recover(
    dispatch: BrowserDeviceDispatch,
    attempt: FapiFetchAttempt,
    response: Response,
    request: FapiRequestInit,
  ): Promise<BrowserDeviceRecoveryOutcome> {
    const { code, meta } = (await parseFapiError(response)) ?? {};
    if (!isCurrent(dispatch)) {
      return STOP;
    }
    const path = request.path || '';
    const isTokens = attempt.method === 'POST' && TOKENS_PATH_RE.test(path);
    const isClientGet = attempt.method === 'GET' && path === '/client';
    const internal = (request as RecoveryRequestInit)[INTERNAL_RECOVERY];
    const spent = spentRetries.get(request) ?? 0;
    const retry = (kind: number, signedFor: BrowserDeviceDispatch | null = dispatch): BrowserDeviceRecoveryOutcome => {
      spentRetries.set(request, spent | kind);
      return { next: 'retry', dispatch: signedFor };
    };

    if (code === CODE_NONCE_REQUIRED) {
      const nonce = meta?.nonce;
      if (spent & RETRY_NONCE || !isTokens || !isStr(nonce)) {
        return STOP;
      }
      options.setNonce?.(nonce);
      return retry(RETRY_NONCE);
    }

    if (code === CODE_PROOF_INVALID) {
      const serverTime = meta?.server_time as number;
      if (spent & RETRY_SKEW || !Number.isSafeInteger(serverTime) || serverTime <= 0) {
        return STOP;
      }
      const age = serverTime - dispatch.signedAt;
      if (age <= PROOF_MAX_AGE_SEC && age >= -PROOF_MAX_AHEAD_SEC) {
        return STOP;
      }
      signer.clockOffsetMs = serverTime * 1000 - signer.now();
      return retry(RETRY_SKEW);
    }

    const keyRefused = code === CODE_KEY_MISMATCH;
    if (
      !(keyRefused || (code === CODE_CREDENTIAL_INVALID && !isTokens)) ||
      spent & RETRY_CLIENT ||
      dispatch.bound === false ||
      path.startsWith(DEVICE_BINDING_PATH_BASE) ||
      internal
    ) {
      return STOP;
    }
    if (SIGN_IN_PATH_RE.test(path)) {
      holdOff = undefined;
    }
    const sessionId = explicitSessionId(request, attempt) ?? dispatch.sessionId;
    let work = await shareClientWork(dispatch, sessionId, keyRefused, isClientGet);
    if (work === 'replaced' && internal === undefined && getCurrentClient()) {
      work = await share(`${dispatch.clientId}`, () => loadCurrentClient(dispatch));
    }
    if (work === 'stopped' || (work !== 'renewed' && !isClientGet)) {
      return STOP;
    }
    const replaced = work === 'replaced';
    return retry(replaced || !holdsKey(dispatch) ? 0 : RETRY_CLIENT, replaced ? null : dispatch);
  }

  function clearRelink(): void {
    if (!isActive()) {
      return;
    }
    clearKeyRelinkCookies(options.getCookieSuffix?.());
  }

  return { start, onClientUpdate, recover, clearRelink };
}
