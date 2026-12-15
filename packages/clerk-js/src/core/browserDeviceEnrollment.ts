import type { ClientResource } from '@clerk/shared/types';

import type { BrowserDeviceBindingSigner, BrowserDevicePublicJwk } from './browserDeviceBinding';
import type { FapiClient } from './fapiClient';

export const DEVICE_BINDING_DISCOVER_PATH = '/client/device_binding/discover';
export const DEVICE_BINDING_APPROVE_PATH = '/client/device_binding/approve';
export const DEVICE_BINDING_KEYS_PATH = '/client/device_binding/keys';

const STORAGE_PREFIX = '__clerk_device_binding_enrollment:';
const STATE_PARAM = '__clerk_key_state';
const CODE_PARAM = '__clerk_key_code';
const ERROR_PARAM = '__clerk_key_error';
const TICKET_PARAM = '__clerk_key_ticket';
const ENROLLMENT_STATE_TTL_MS = 120_000;
const SAFE_TOKEN_RE = /^[A-Za-z0-9._~-]{1,512}$/;
const IPV4_RE = /^\d+(?:\.\d+){3}$/;
const PHASES = new Set<BrowserDeviceEnrollmentPhase>([
  'awaiting_sponsor',
  'awaiting_approval',
  'redeeming',
  'completed',
  'failed',
]);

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
  now?: () => number;
  navigate: (url: URL, options?: { replace?: boolean }) => void;
  onEnrolled?: () => void;
  refreshClient?: () => Promise<void>;
  getClient?: () => ClientResource | null | undefined;
};

export type BrowserDeviceEnrollmentController = {
  start: (initialHref?: string | null) => Promise<void>;
  onClientUpdate: (client: ClientResource | null | undefined) => Promise<void>;
};

const UNAVAILABLE: BrowserDeviceDiscoveryResult = { action: 'unavailable' };
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return globalThis.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function getSessionStorage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function safeDecode(raw: string, plusAsSpace: boolean): string {
  try {
    return decodeURIComponent(plusAsSpace ? raw.replace(/\+/g, ' ') : raw);
  } catch {
    return '';
  }
}

function extractDeviceBindingCallback(href: string) {
  if (!href.includes('__clerk_key_') && !/%5f/i.test(href)) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const qFound: Record<string, string> = {};
  const hFound: Record<string, string> = {};
  const strip = (raw: string, prefix: string, isQuery: boolean, target: Record<string, string>): string => {
    if (raw.length < 2) {
      return raw;
    }
    let hit = false;
    const kept = raw
      .slice(1)
      .split('&')
      .filter(part => {
        const eq = part.indexOf('=');
        const key = safeDecode(eq < 0 ? part : part.slice(0, eq), isQuery);
        const match = isQuery
          ? key === STATE_PARAM || key === CODE_PARAM || key === ERROR_PARAM
          : eq >= 0 && (key === TICKET_PARAM || key === STATE_PARAM || key === CODE_PARAM || key === ERROR_PARAM);
        if (match) {
          hit = true;
          target[key] ??= eq < 0 ? '' : safeDecode(part.slice(eq + 1), isQuery);
          return false;
        }
        return true;
      });
    return hit ? (kept.some(v => isQuery || v) ? `${prefix}${kept.join('&')}` : '') : raw;
  };
  const nextSearch = strip(url.search, '?', true, qFound);
  const nextHash = strip(url.hash, '#', false, hFound);
  const hasHashReturn =
    hFound[STATE_PARAM] !== undefined || hFound[CODE_PARAM] !== undefined || hFound[ERROR_PARAM] !== undefined;
  const hasQueryReturn =
    qFound[STATE_PARAM] !== undefined || qFound[CODE_PARAM] !== undefined || qFound[ERROR_PARAM] !== undefined;
  if (hFound[TICKET_PARAM] === undefined && !hasHashReturn && !hasQueryReturn) {
    return null;
  }
  const cleanRelative = `${url.pathname}${nextSearch}${nextHash}`;
  const src = hasHashReturn ? hFound : qFound;
  return {
    cleanRelative,
    cleanUrl: `${url.origin}${cleanRelative}`,
    ticket: hFound[TICKET_PARAM] ?? null,
    fromHash: hasHashReturn,
    state: src[STATE_PARAM] ?? null,
    code: src[CODE_PARAM] ?? null,
    error: src[ERROR_PARAM] ?? null,
  };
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
  const subtle = globalThis.crypto?.subtle;
  if (!subtle?.digest) {
    throw new Error('crypto_unavailable');
  }
  const canonical = JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y });
  return bytesToBase64Url(new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(canonical))));
}

function parseDiscoveryResult(payload: unknown, expectTicket: boolean): BrowserDeviceDiscoveryResult {
  const d = unwrapFapiObject(payload);
  if (!d || d.object !== 'device_binding_discovery') {
    return UNAVAILABLE;
  }
  const { action, session_id: sid, sponsor_origin: so, ticket: tk, redirect_url: ru } = d;
  if (action === 'resume' && isStr(sid) && !so && !tk && !ru) {
    return { action, sessionId: sid };
  }
  if (action === 'approve' && !sid && !so && !tk && !ru) {
    return { action };
  }
  if (action === 'sponsor' && isStr(so) && !sid && !ru) {
    if (expectTicket) {
      return isStr(tk) && SAFE_TOKEN_RE.test(tk) ? { action, sponsorOrigin: so, ticket: tk } : UNAVAILABLE;
    }
    return tk === undefined ? { action, sponsorOrigin: so } : UNAVAILABLE;
  }
  if (action === 'return' && isStr(ru) && !sid && !so && !tk) {
    return { action, redirectUrl: ru };
  }
  return UNAVAILABLE;
}

function isExactHttpsOrigin(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && u.origin === raw && !u.username && !u.password;
  } catch {
    return false;
  }
}

export async function discoverBrowserDeviceBinding(
  fapiClient: FapiClient,
  signer: BrowserDeviceBindingSigner,
  params: BrowserDeviceDiscoveryParams = {},
): Promise<BrowserDeviceDiscoveryResponse> {
  const active = () => (!params.isEnabled || params.isEnabled()) && !signer.nativeObserved;
  if (!active()) {
    return { ok: false, result: UNAVAILABLE };
  }
  const mustExist = params.requireExistingKey ?? Boolean(params.ticket);
  if ((mustExist ? !(await signer.loadExistingKey()) : (await signer.ensureKey()).status !== 'ready') || !active()) {
    return { ok: false, result: UNAVAILABLE };
  }

  let body: Record<string, string> = {};
  if (params.ticket !== undefined) {
    if (
      !SAFE_TOKEN_RE.test(params.ticket) ||
      !params.requestingOrigin ||
      !isExactHttpsOrigin(params.requestingOrigin)
    ) {
      return { ok: false, result: UNAVAILABLE };
    }
    body = { ticket: params.ticket, requesting_origin: params.requestingOrigin };
  } else if (params.state !== undefined) {
    if (!SAFE_TOKEN_RE.test(params.state)) {
      return { ok: false, result: UNAVAILABLE };
    }
    body = { [STATE_PARAM]: params.state };
  }

  try {
    const res = await postDeviceBinding(fapiClient, DEVICE_BINDING_DISCOVER_PATH, body);
    if (!active()) {
      return { ok: false, result: UNAVAILABLE };
    }
    if (!res.ok || res.status !== 200) {
      return { ok: false, status: res.status, errorCode: res.payload?.errors?.[0]?.code, result: UNAVAILABLE };
    }
    return { ok: true, status: 200, result: parseDiscoveryResult(res.payload, params.state !== undefined) };
  } catch {
    return { ok: false, result: UNAVAILABLE };
  }
}

function isTopLevelDocument(): boolean {
  try {
    return typeof window !== 'undefined' && window.top === window.self;
  } catch {
    return false;
  }
}

function isJsonFaithful(v: unknown, seen: Set<unknown>): boolean {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') {
    return true;
  }
  if (typeof v === 'number') {
    return Number.isFinite(v) && !Object.is(v, -0);
  }
  if (typeof v !== 'object' || seen.has(v) || Object.getOwnPropertySymbols(v).length) {
    return false;
  }
  seen.add(v);
  let ok = false;
  if (Array.isArray(v)) {
    ok = Object.keys(v).length === v.length && v.every((x, i) => i in v && isJsonFaithful(x, seen));
  } else if (
    Object.getPrototypeOf(v) === Object.prototype &&
    typeof (v as { toJSON?: unknown }).toJSON !== 'function'
  ) {
    ok = Object.getOwnPropertyNames(v).every(k => {
      const d = Object.getOwnPropertyDescriptor(v, k);
      return Boolean(d?.enumerable && 'value' in d && isJsonFaithful(d.value, seen));
    });
  }
  seen.delete(v);
  return ok;
}

function captureHistoryState(): { ok: true; value: unknown } | { ok: false } {
  try {
    if (typeof window === 'undefined' || typeof window.history?.replaceState !== 'function') {
      return { ok: false };
    }
    const state = window.history.state;
    return state === undefined || isJsonFaithful(state, new Set()) ? { ok: true, value: state } : { ok: false };
  } catch {
    return { ok: false };
  }
}

function isAllowedSiteHost(targetHost: string, fapiHost: string, frontendApi: string, currentHost: string): boolean {
  const host = targetHost.toLowerCase();
  if (!host || host === 'localhost' || host.includes(':') || IPV4_RE.test(host) || !host.includes('.')) {
    return false;
  }
  const fapi = fapiHost.toLowerCase();
  const tldts = typeof window !== 'undefined' ? window.tldts : undefined;
  if (typeof tldts?.getDomain === 'function') {
    const td = tldts.getDomain(host, { allowPrivateDomains: false });
    const fd = tldts.getDomain(fapi, { allowPrivateDomains: false });
    if (td && fd) {
      return td === fd;
    }
  }
  const api = frontendApi.split(':')[0].toLowerCase();
  let base: string | null = api.startsWith('clerk.') ? api.slice(6) : fapi.startsWith('clerk.') ? fapi.slice(6) : null;
  if (!base) {
    const a = fapi.split('.');
    const cur = currentHost.toLowerCase();
    if (fapi === cur) {
      base = a.length >= 3 ? a.slice(1).join('.') : fapi;
    } else {
      const b = cur.split('.');
      const shared: string[] = [];
      for (let i = 1; i <= Math.min(a.length, b.length) && a[a.length - i] === b[b.length - i]; i++) {
        shared.unshift(a[a.length - i]);
      }
      base = shared.length >= 2 ? shared.join('.') : null;
    }
  }
  return Boolean(base && (host === base || host.endsWith(`.${base}`)));
}

function parseSiteUrl(raw: string, fapiUrl: URL, frontendApi: string, currentUrl: URL): URL | null {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      (!u.port || u.port === currentUrl.port || u.port === fapiUrl.port) &&
      isAllowedSiteHost(u.hostname, fapiUrl.hostname, frontendApi, currentUrl.hostname)
      ? u
      : null;
  } catch {
    return null;
  }
}

function validateSponsorOrigin(raw: string, fapiUrl: URL, frontendApi: string, currentUrl: URL): string | null {
  const u = parseSiteUrl(raw, fapiUrl, frontendApi, currentUrl);
  return u && raw === u.origin && u.origin !== currentUrl.origin ? u.origin : null;
}

function getValidReferrerOrigin(fapiUrl: URL, frontendApi: string, currentUrl: URL): string | null {
  try {
    const ref = typeof document !== 'undefined' ? document.referrer : '';
    if (!ref) {
      return null;
    }
    const parsed = new URL(ref);
    return validateSponsorOrigin(parsed.origin, fapiUrl, frontendApi, currentUrl);
  } catch {
    return null;
  }
}

function validateReturnRedirectUrl(
  raw: string,
  referrerOrigin: string,
  fapiUrl: URL,
  frontendApi: string,
  currentUrl: URL,
): URL | null {
  const u = parseSiteUrl(raw, fapiUrl, frontendApi, currentUrl);
  if (!u || u.origin !== referrerOrigin || u.origin === currentUrl.origin || u.pathname !== '/' || u.search) {
    return null;
  }
  if (u.hash.length < 2) {
    return null;
  }
  const parts = u.hash.slice(1).split('&');
  if (parts.length !== 2) {
    return null;
  }
  let state: string | null = null;
  let code: string | null = null;
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq <= 0) {
      return null;
    }
    const k = safeDecode(part.slice(0, eq), false);
    const v = safeDecode(part.slice(eq + 1), false);
    if (!SAFE_TOKEN_RE.test(v)) {
      return null;
    }
    if (k === STATE_PARAM && state === null) {
      state = v;
    } else if (k === CODE_PARAM && code === null) {
      code = v;
    } else {
      return null;
    }
  }
  return state && code ? u : null;
}

function parseTabState(raw: string | null): BrowserDeviceEnrollmentTabState | null {
  if (!raw) {
    return null;
  }
  try {
    const p = JSON.parse(raw) as Record<string, unknown>;
    if (
      !p ||
      typeof p !== 'object' ||
      !isStr(p.state) ||
      !SAFE_TOKEN_RE.test(p.state) ||
      !isStr(p.origin) ||
      !isStr(p.jkt) ||
      !isStr(p.returnUrl) ||
      !Number.isFinite(p.createdAt) ||
      !Number.isFinite(p.expiresAt) ||
      !isStr(p.phase) ||
      !PHASES.has(p.phase as BrowserDeviceEnrollmentPhase) ||
      (p.hasHistoryState !== undefined && typeof p.hasHistoryState !== 'boolean')
    ) {
      return null;
    }
    return {
      state: p.state,
      origin: p.origin,
      jkt: p.jkt,
      returnUrl: p.returnUrl,
      ...(isStr(p.clientId) ? { clientId: p.clientId } : {}),
      ...(p.hasHistoryState
        ? { hasHistoryState: true, ...(p.historyState !== undefined ? { historyState: p.historyState } : {}) }
        : {}),
      phase: p.phase as BrowserDeviceEnrollmentPhase,
      createdAt: p.createdAt as number,
      expiresAt: p.expiresAt as number,
    };
  } catch {
    return null;
  }
}

export function createBrowserDeviceEnrollmentController(
  fapiClient: FapiClient,
  signer: BrowserDeviceBindingSigner,
  options: BrowserDeviceEnrollmentOptions,
): BrowserDeviceEnrollmentController {
  const storageKey = `${STORAGE_PREFIX}${options.frontendApi}`;
  const now = options.now ?? signer.now;
  const { navigate } = options;
  const attempted = new Set<string>();
  const classifiedClients = new Set<string>();
  let latestClient: ClientResource | null | undefined;
  let started = false;
  let inFlight = false;
  let suppressAutoEnrollment = false;

  const isActive = () => options.isEnabled() && !signer.nativeObserved;
  const getCurrentClient = () => options.getClient?.() ?? latestClient;

  const readState = (): BrowserDeviceEnrollmentTabState | null => {
    try {
      return parseTabState(getSessionStorage()?.getItem(storageKey) ?? null);
    } catch {
      return null;
    }
  };

  const writeState = (value: BrowserDeviceEnrollmentTabState): boolean => {
    try {
      const storage = getSessionStorage();
      if (!storage) {
        return false;
      }
      const serialized = JSON.stringify(value);
      storage.setItem(storageKey, serialized);
      return storage.getItem(storageKey) === serialized;
    } catch {
      return false;
    }
  };

  const removeState = (): boolean => {
    try {
      getSessionStorage()?.removeItem(storageKey);
      return true;
    } catch {
      return false;
    }
  };

  const getCurrentUrl = (): URL | null => {
    try {
      return typeof window !== 'undefined' && window.location?.href ? new URL(window.location.href) : null;
    } catch {
      return null;
    }
  };

  const getFapiUrl = (path: string): URL | null => {
    try {
      const url = fapiClient.buildUrl({ method: 'GET', path });
      return url.protocol === 'https:' ? url : null;
    } catch {
      return null;
    }
  };

  const replaceUrl = (relativeUrl: string, origin: string, hasState?: boolean, nextState?: unknown): void => {
    try {
      if (typeof window !== 'undefined' && window.location?.origin === origin && window.history?.replaceState) {
        window.history.replaceState(hasState ? nextState : window.history.state, '', relativeUrl);
      }
    } catch {
      return;
    }
  };

  const restoreReturnUrl = (stored: BrowserDeviceEnrollmentTabState): void => {
    const currentUrl = getCurrentUrl();
    if (!currentUrl) {
      return;
    }
    try {
      const parsed = new URL(stored.returnUrl);
      if (parsed.origin === currentUrl.origin) {
        const extracted = extractDeviceBindingCallback(parsed.href);
        const rel = extracted ? extracted.cleanRelative : `${parsed.pathname}${parsed.search}${parsed.hash}`;
        replaceUrl(rel, currentUrl.origin, stored.hasHistoryState, stored.historyState);
      }
    } catch {
      return;
    }
  };

  const failAndRestore = (stored: BrowserDeviceEnrollmentTabState, markFailed = true): void => {
    if (markFailed) {
      writeState({ ...stored, phase: 'failed' });
    }
    restoreReturnUrl(stored);
  };

  const isStoredClientMismatch = (stored: BrowserDeviceEnrollmentTabState): boolean => {
    const cur = getCurrentClient();
    return Boolean(cur && (!cur.deviceBinding || (stored.clientId && cur.id && stored.clientId !== cur.id)));
  };

  const stillValidForStored = (stored: BrowserDeviceEnrollmentTabState): boolean => {
    if (!isActive()) {
      return false;
    }
    if (isStoredClientMismatch(stored)) {
      removeState();
      return false;
    }
    return true;
  };

  const loadMatchingJkt = async (expectedJkt?: string): Promise<string | null> => {
    const key = await signer.loadExistingKey();
    if (!key) {
      return null;
    }
    try {
      const jkt = await computeBrowserDeviceKeyJkt(key.publicJwk);
      return expectedJkt === undefined || jkt === expectedJkt ? jkt : null;
    } catch {
      return null;
    }
  };

  const navigateToApprove = (jkt: string, state: string, returnUrlRaw: string): boolean => {
    const currentUrl = getCurrentUrl();
    const approveUrl = getFapiUrl(DEVICE_BINDING_APPROVE_PATH);
    if (!currentUrl || !approveUrl) {
      return false;
    }
    try {
      const parsedReturn = new URL(returnUrlRaw);
      if (parsedReturn.origin !== currentUrl.origin || parsedReturn.protocol !== 'https:') {
        return false;
      }
      approveUrl.searchParams.set('jkt', jkt);
      approveUrl.searchParams.set('redirect_url', `${parsedReturn.origin}${parsedReturn.pathname}`);
      approveUrl.searchParams.set(STATE_PARAM, state);
      navigate(approveUrl);
      return true;
    } catch {
      return false;
    }
  };

  async function handleSponsorTicket(ticket: string): Promise<void> {
    if (!SAFE_TOKEN_RE.test(ticket) || !isActive() || !isTopLevelDocument()) {
      return;
    }
    const currentUrl = getCurrentUrl();
    const fapiUrl = getFapiUrl(DEVICE_BINDING_DISCOVER_PATH);
    if (!currentUrl || currentUrl.protocol !== 'https:' || !fapiUrl) {
      return;
    }
    const referrerOrigin = getValidReferrerOrigin(fapiUrl, options.frontendApi, currentUrl);
    if (!referrerOrigin) {
      return;
    }
    const startClientId = getCurrentClient()?.id;
    const stillOk = () => {
      if (!isActive() || !isTopLevelDocument()) {
        return false;
      }
      const cur = getCurrentClient();
      return !cur || (Boolean(cur.deviceBinding) && (!startClientId || !cur.id || cur.id === startClientId));
    };
    const existingKey = await signer.loadExistingKey();
    if (!existingKey || !stillOk()) {
      return;
    }
    const res = await discoverBrowserDeviceBinding(fapiClient, signer, {
      ticket,
      requestingOrigin: referrerOrigin,
      requireExistingKey: true,
      isEnabled: options.isEnabled,
    });
    if (!res.ok || res.result.action !== 'return' || !stillOk()) {
      return;
    }
    const validatedRedirect = validateReturnRedirectUrl(
      res.result.redirectUrl,
      referrerOrigin,
      fapiUrl,
      options.frontendApi,
      currentUrl,
    );
    if (!validatedRedirect) {
      return;
    }
    navigate(validatedRedirect, { replace: true });
  }

  async function handleCodeRedemption(
    expectedPhase: 'awaiting_sponsor' | 'awaiting_approval',
    stateParam: string | null,
    codeParam: string | null,
    errorParam: string | null,
  ): Promise<void> {
    if (!stateParam || !SAFE_TOKEN_RE.test(stateParam) || !isActive()) {
      return;
    }
    const currentUrl = getCurrentUrl();
    const stored = readState();
    if (!currentUrl || !stored || stored.state !== stateParam || !stillValidForStored(stored)) {
      return;
    }
    if (stored.phase !== expectedPhase || stored.origin !== currentUrl.origin || now() > stored.expiresAt) {
      failAndRestore(stored, stored.phase === expectedPhase);
      return;
    }
    if (errorParam !== null || !codeParam || !SAFE_TOKEN_RE.test(codeParam)) {
      failAndRestore(stored);
      return;
    }
    const jkt = await loadMatchingJkt(stored.jkt);
    if (!stillValidForStored(stored)) {
      return;
    }
    if (!jkt) {
      failAndRestore(stored);
      return;
    }
    if (getCurrentClient()?.deviceBinding?.key === 'enrolled') {
      writeState({ ...stored, phase: 'completed' });
      restoreReturnUrl(stored);
      return;
    }
    if (!writeState({ ...stored, phase: 'redeeming' })) {
      return;
    }

    let enrolled = false;
    try {
      const response = await postDeviceBinding(fapiClient, DEVICE_BINDING_KEYS_PATH, { code: codeParam });
      if (response.ok && response.status === 200) {
        const data = unwrapFapiObject(response.payload);
        enrolled =
          Boolean(data && data.object === 'device_binding_key' && data.enrolled === true) &&
          (data?.jkt === undefined || data.jkt === stored.jkt) &&
          (data?.origin === undefined || data.origin === currentUrl.origin);
      }
    } catch {
      enrolled = false;
    }

    if (!stillValidForStored(stored)) {
      return;
    }
    writeState({ ...stored, phase: enrolled ? 'completed' : 'failed' });
    restoreReturnUrl(stored);
    if (enrolled) {
      void (options.onEnrolled ?? options.refreshClient)?.();
    }
  }

  async function start(initialHref?: string | null): Promise<void> {
    if (started || !isActive()) {
      return;
    }
    started = true;

    const href = initialHref ?? getCurrentUrl()?.href ?? null;
    const extracted = href ? extractDeviceBindingCallback(href) : null;
    if (!extracted) {
      return;
    }
    suppressAutoEnrollment = true;
    if (!initialHref) {
      const origin = getCurrentUrl()?.origin;
      if (origin) {
        replaceUrl(extracted.cleanRelative, origin);
      }
    }

    inFlight = true;
    try {
      if (extracted.ticket !== null) {
        await handleSponsorTicket(extracted.ticket);
      } else if (extracted.fromHash) {
        await handleCodeRedemption('awaiting_sponsor', extracted.state, extracted.code, extracted.error);
      } else if (extracted.state !== null || extracted.code !== null || extracted.error !== null) {
        await handleCodeRedemption('awaiting_approval', extracted.state, extracted.code, extracted.error);
      }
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
      const stored = readState();
      if (stored?.clientId && client.id && stored.clientId !== client.id) {
        removeState();
      }
      return;
    }

    if (suppressAutoEnrollment || client.signedInSessions.length === 0 || inFlight) {
      return;
    }

    if (binding.key === 'none') {
      const key = client.id || '';
      if (!options.refreshClient || classifiedClients.has(key)) {
        return;
      }
      classifiedClients.add(key);
      const settled = await signer.ensureKey();
      const cur = getCurrentClient();
      if (
        settled.status === 'ready' &&
        isActive() &&
        !suppressAutoEnrollment &&
        (!cur || ((!cur.id || !key || cur.id === key) && cur.deviceBinding?.key === 'none'))
      ) {
        await options.refreshClient().catch(() => {});
      }
      return;
    }

    if (binding.key !== 'unknown') {
      return;
    }

    const currentUrl = getCurrentUrl();
    const fapiUrl = getFapiUrl(DEVICE_BINDING_DISCOVER_PATH);
    if (!currentUrl || currentUrl.protocol !== 'https:' || !fapiUrl) {
      return;
    }

    const startClientId = client.id;
    const stillEligible = () => {
      if (!isActive() || suppressAutoEnrollment) {
        return false;
      }
      const cur = getCurrentClient();
      return (
        !cur ||
        ((!startClientId || !cur.id || cur.id === startClientId) &&
          cur.deviceBinding?.key === 'unknown' &&
          cur.signedInSessions.length > 0)
      );
    };

    const jkt = await loadMatchingJkt();
    if (!jkt || !stillEligible()) {
      return;
    }

    const attemptKey = `${client.id}:${jkt}`;
    if (attempted.has(attemptKey)) {
      return;
    }

    const stored = readState();
    if (
      stored &&
      stored.origin === currentUrl.origin &&
      stored.jkt === jkt &&
      (!stored.clientId || !client.id || stored.clientId === client.id)
    ) {
      if (stored.phase === 'awaiting_sponsor' || stored.phase === 'awaiting_approval') {
        writeState({ ...stored, phase: 'failed' });
      }
      attempted.add(attemptKey);
      return;
    }
    if ((stored && !removeState()) || !getSessionStorage()) {
      attempted.add(attemptKey);
      return;
    }

    const capturedHistory = captureHistoryState();
    if (!capturedHistory.ok) {
      attempted.add(attemptKey);
      return;
    }

    attempted.add(attemptKey);
    inFlight = true;
    try {
      const initial = await discoverBrowserDeviceBinding(fapiClient, signer, {
        requireExistingKey: true,
        isEnabled: options.isEnabled,
      });
      if (
        !stillEligible() ||
        !initial.ok ||
        (initial.result.action !== 'approve' && initial.result.action !== 'sponsor')
      ) {
        return;
      }

      if (typeof globalThis.crypto?.getRandomValues !== 'function') {
        return;
      }
      const state = bytesToBase64Url(globalThis.crypto.getRandomValues(new Uint8Array(24)));
      const extractedReturn = extractDeviceBindingCallback(currentUrl.href);
      const returnUrl = extractedReturn ? extractedReturn.cleanUrl : currentUrl.href;
      const ts = now();
      const baseState = {
        state,
        origin: currentUrl.origin,
        jkt,
        returnUrl,
        ...(client.id ? { clientId: client.id } : {}),
        hasHistoryState: true,
        ...(capturedHistory.value !== undefined ? { historyState: capturedHistory.value } : {}),
        createdAt: ts,
        expiresAt: ts + ENROLLMENT_STATE_TTL_MS,
      };

      if (initial.result.action === 'approve') {
        const tabState: BrowserDeviceEnrollmentTabState = { ...baseState, phase: 'awaiting_approval' };
        if (writeState(tabState) && !navigateToApprove(jkt, state, returnUrl)) {
          writeState({ ...tabState, phase: 'failed' });
        }
        return;
      }

      const sponsorOrigin = validateSponsorOrigin(
        initial.result.sponsorOrigin,
        fapiUrl,
        options.frontendApi,
        currentUrl,
      );
      if (!sponsorOrigin) {
        return;
      }
      const tabState: BrowserDeviceEnrollmentTabState = { ...baseState, phase: 'awaiting_sponsor' };
      if (!writeState(tabState)) {
        return;
      }

      const ticketRes = await discoverBrowserDeviceBinding(fapiClient, signer, {
        state,
        requireExistingKey: true,
        isEnabled: options.isEnabled,
      });
      if (!stillEligible()) {
        if (isActive() && isStoredClientMismatch(tabState)) {
          removeState();
        }
        return;
      }
      const ticket = ticketRes.ok && ticketRes.result.action === 'sponsor' ? ticketRes.result.ticket : undefined;
      const validatedSponsor =
        ticket && SAFE_TOKEN_RE.test(ticket) && ticketRes.result.action === 'sponsor'
          ? validateSponsorOrigin(ticketRes.result.sponsorOrigin, fapiUrl, options.frontendApi, currentUrl)
          : null;
      if (!validatedSponsor || !ticket) {
        writeState({ ...tabState, phase: 'failed' });
        return;
      }
      navigate(new URL(`${validatedSponsor}/#${TICKET_PARAM}=${encodeURIComponent(ticket)}`));
    } finally {
      inFlight = false;
    }
  }

  return { start, onClientUpdate };
}
