import type { ClientJSON, ClientResource } from '@clerk/shared/types';

import type { BrowserDeviceBindingSigner, BrowserDevicePublicJwk } from './browserDeviceBinding';
import { callbackName, TICKET_PARAM } from './browserDeviceCallback';
import type { FapiClient } from './fapiClient';

const DEVICE_BINDING_PATH_BASE = '/client/device_binding/';
export const DEVICE_BINDING_DISCOVER_PATH = `${DEVICE_BINDING_PATH_BASE}discover`;
export const DEVICE_BINDING_APPROVE_PATH = `${DEVICE_BINDING_PATH_BASE}approve`;
export const DEVICE_BINDING_KEYS_PATH = `${DEVICE_BINDING_PATH_BASE}keys`;

const STORAGE_PREFIX = '__clerk_device_binding_enrollment:';
const KEY_PARAM_PREFIX = '__clerk_key_';
const STATE_PARAM = `${KEY_PARAM_PREFIX}state`;
const CODE_PARAM = `${KEY_PARAM_PREFIX}code`;
const ERROR_PARAM = `${KEY_PARAM_PREFIX}error`;
const ENROLLMENT_STATE_TTL_MS = 120_000;
const MAX_RETURN_PATH_BYTES = 2048;
const SAFE_TOKEN_RE = /^[A-Za-z0-9._~-]{1,512}$/;
const IPV4_RE = /^\d+(?:\.\d+){3}$/;
const INVALID_PATH_RE = /\/\/|%(?:2f|5c)|%(?![\da-f]{2})/i;
const PHASES = /^(?:awaiting_(?:sponsor|approval)|redeeming|completed|failed)$/;

export type BrowserDeviceDiscoveryResult =
  | { readonly action: 'resume'; readonly sessionId: string }
  | { readonly action: 'approve' }
  | { readonly action: 'sponsor'; readonly sponsorOrigin: string; readonly ticket?: string }
  | { readonly action: 'return'; readonly redirectUrl: string }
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
  navigate: (url: URL, options?: { replace?: boolean }) => void;
  onEnrolled?: () => void;
  applyClient?: (data: ClientJSON) => void;
  getClient?: () => ClientResource | null | undefined;
  getHomeUrl?: () => string | undefined;
  deadline?: () => number;
};

export type BrowserDeviceEnrollmentController = {
  start: (initialHref?: string | null) => Promise<void>;
  onClientUpdate: (client: ClientResource | null | undefined) => Promise<void>;
};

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

function postDeviceBinding(fapiClient: FapiClient, path: string, body: Record<string, string>) {
  return fapiClient.request<unknown>({
    method: 'POST',
    path,
    body: body as unknown as BodyInit,
    credentials: 'include',
    redirect: 'manual',
    cache: 'no-store',
  });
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

function parseDiscoveryResult(payload: unknown, expectTicket: boolean): BrowserDeviceDiscoveryResult {
  const d = unwrapFapiObject(payload);
  if (d?.object !== 'device_binding_discovery') {
    return UNAVAILABLE;
  }
  const { action, session_id: sid, sponsor_origin: so, ticket: tk, redirect_url: ru } = d;
  if (action === 'resume' && isStr(sid) && !(so || tk || ru)) {
    return { action, sessionId: sid };
  }
  if (action === 'approve' && !(sid || so || tk || ru)) {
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
    const res = await postDeviceBinding(fapiClient, DEVICE_BINDING_DISCOVER_PATH, body);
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
  let latestClient: ClientResource | null | undefined;
  let started = false;
  let inFlight = false;
  let suppressAutoEnrollment = false;

  const isActive = () => isEnabled() && !signer.nativeObserved;
  const isEnforced = () =>
    (options.isEnrollmentEnabled ? options.isEnrollmentEnabled() : isEnabled()) && !signer.nativeObserved;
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

  const stillValidForStored = (stored: BrowserDeviceEnrollmentTabState): boolean => {
    if (!isEnforced() || !getCurrentClient()) {
      return false;
    }
    if (isStoredClientMismatch(stored)) {
      removeState();
      return false;
    }
    return true;
  };

  const refreshClient = (canApply: () => boolean, signal?: AbortSignal) => {
    const apply = options.applyClient;
    return apply
      ? fapiClient
          .request<ClientJSON>({ method: 'GET', path: '/client', signal }, { fetchMaxTries: 1 })
          .then(res => {
            const data = res.ok && !signal?.aborted && canApply() && (res.payload?.response ?? res.payload);
            if (data) {
              apply(data as ClientJSON);
            }
          })
          .catch(() => {})
      : Promise.resolve();
  };

  const loadMatchingJkt = async (expectedJkt?: string): Promise<string | null> => {
    const key = await signer.loadExistingKey();
    const jkt = key ? await computeBrowserDeviceKeyJkt(key.publicJwk).catch(() => null) : null;
    return jkt && (expectedJkt === undefined || jkt === expectedJkt) ? jkt : null;
  };

  async function handleSponsorTicket(ticket: string): Promise<void> {
    if (!SAFE_TOKEN_RE.test(ticket) || !isEnforced() || !isTopLevelDocument()) {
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
  ): Promise<void> {
    if (!stateParam || !SAFE_TOKEN_RE.test(stateParam) || !isEnforced()) {
      return;
    }
    const currentUrl = getCurrentUrl();
    const stored = readState();
    if (!currentUrl || !stored || stored.state !== stateParam || !stillValidForStored(stored)) {
      return;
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
      return;
    }
    const jkt = await loadMatchingJkt(stored.jkt);
    if (!stillValidForStored(stored) || !isLiveState(stored)) {
      return;
    }
    if (now() > stored.expiresAt || !jkt) {
      finishAndRestore(stored);
      return;
    }
    if (getCurrentClient()?.deviceBinding?.key === 'enrolled') {
      finishAndRestore(stored, 'completed');
      return;
    }
    const redeeming: BrowserDeviceEnrollmentTabState = { ...stored, phase: 'redeeming' };
    if (!writeState(redeeming)) {
      return;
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

    if (!stillValidForStored(stored) || !isLiveState(redeeming)) {
      return;
    }
    const ok = enrolled && now() <= redeeming.expiresAt;
    finishAndRestore(stored, ok ? 'completed' : 'failed');
    if (ok) {
      const before = getCurrentClient();
      const id = stored.clientId ?? (before?.id || '');
      const hadSessions = Boolean(before?.signedInSessions.length);
      if (options.onEnrolled) {
        void options.onEnrolled();
      } else if (!signer.handoffNavigating) {
        void refreshClient(() => isActive() && hasBoundClient(id, '!enrolled', hadSessions));
      }
    }
  }

  async function start(initialHref?: string | null): Promise<void> {
    if (started || !isEnforced()) {
      return;
    }
    started = true;

    const curUrl = getCurrentUrl();
    const href = initialHref ?? curUrl?.href ?? null;
    const extracted = href ? extractDeviceBindingCallback(href) : null;
    if (!extracted) {
      return;
    }
    const [rel, , ticket, fromHash, state, code, error] = extracted;
    suppressAutoEnrollment = true;
    if (
      !initialHref &&
      (!curUrl || !replaceUrl(rel, curUrl.origin) || extractDeviceBindingCallback(window.location.href))
    ) {
      return;
    }

    inFlight = true;
    try {
      await (ticket !== null
        ? handleSponsorTicket(ticket)
        : handleCodeRedemption(fromHash ? 'awaiting_sponsor' : 'awaiting_approval', state, code, error));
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

    const currentUrl = getCurrentUrl();
    const fapiUrl = getFapiUrl(DEVICE_BINDING_DISCOVER_PATH);
    if (!currentUrl || currentUrl.protocol !== 'https:' || !fapiUrl) {
      return;
    }

    const startClientId = client.id || '';
    const stillEligible = () => isEnforced() && !suppressAutoEnrollment && hasBoundClient(startClientId, 'unknown');

    const jkt = await loadMatchingJkt();
    if (!jkt || !stillEligible()) {
      return;
    }

    const attemptKey = `${client.id}:${jkt}`;
    if (attempted.has(attemptKey)) {
      return;
    }
    attempted.add(attemptKey);

    const stored = readState();
    if (
      stored &&
      stored.origin === currentUrl.origin &&
      stored.jkt === jkt &&
      (!stored.clientId || !client.id || stored.clientId === client.id)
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
      const initial = await discover({ isEnabled: isEnforced });
      if (
        !stillEligible() ||
        !initial.ok ||
        (initial.result.action !== 'approve' && initial.result.action !== 'sponsor') ||
        readState() !== null
      ) {
        return;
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
      const isApprove = initial.result.action === 'approve';
      if (!isApprove && !validateSponsorOrigin(initial.result.sponsorOrigin, fapiUrl, frontendApi, liveUrl)) {
        return;
      }
      const tabState: BrowserDeviceEnrollmentTabState = {
        state,
        origin: liveUrl.origin,
        jkt,
        returnUrl,
        ...(client.id ? { clientId: client.id } : {}),
        hasHistoryState: true,
        ...(liveHistory !== undefined ? { historyState: liveHistory } : {}),
        phase: isApprove ? 'awaiting_approval' : 'awaiting_sponsor',
        createdAt: ts,
        expiresAt: ts + ENROLLMENT_STATE_TTL_MS,
      };
      if (!writeState(tabState)) {
        return;
      }
      if (isApprove) {
        const approveUrl = getFapiUrl(DEVICE_BINDING_APPROVE_PATH);
        signer.handoffNavigating = true;
        if (
          !approveUrl ||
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

  return { start, onClientUpdate };
}
