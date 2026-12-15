import type { ClientResource } from '@clerk/shared/types';

import type { BrowserDeviceBindingSigner, BrowserDevicePublicJwk } from './browserDeviceBinding';
import type { FapiClient } from './fapiClient';

export const DEVICE_BINDING_DISCOVER_PATH = '/client/device_binding/discover';
export const DEVICE_BINDING_LINK_PATH = '/client/device_binding/link';
export const DEVICE_BINDING_APPROVE_PATH = '/client/device_binding/approve';
export const DEVICE_BINDING_KEYS_PATH = '/client/device_binding/keys';

const STORAGE_PREFIX = '__clerk_device_binding_enrollment:';
const STATE_PARAM = '__clerk_key_state';
const CODE_PARAM = '__clerk_key_code';
const ERROR_PARAM = '__clerk_key_error';
const TICKET_PARAM = '__clerk_key_ticket';
const PROOF_PARAM = '__clerk_dpop';
const ENROLLMENT_STATE_TTL_MS = 120_000;
const SAFE_TOKEN_RE = /^[A-Za-z0-9._~-]{1,512}$/;
const IPV4_RE = /^\d+(?:\.\d+){3}$/;
const PHASES = new Set(['awaiting_sponsor', 'awaiting_approval', 'redeeming', 'completed', 'failed']);

export type BrowserDeviceDiscoveryResult =
  | { readonly action: 'resume'; readonly sessionId: string }
  | { readonly action: 'approve' }
  | { readonly action: 'sponsor'; readonly sponsorOrigin: string; readonly ticket?: string }
  | { readonly action: 'link'; readonly redirectUrl: string }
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
  readonly sponsorOrigin?: string;
  readonly phase: BrowserDeviceEnrollmentPhase;
  readonly sponsorAttempted: boolean;
  readonly approvalAttempted: boolean;
  readonly createdAt: number;
  readonly expiresAt: number;
};

export type BrowserDeviceEnrollmentOptions = {
  frontendApi: string;
  isEnabled: () => boolean;
  now?: () => number;
  navigate: (url: URL) => void;
  onEnrolled?: () => void;
};

export type BrowserDeviceEnrollmentController = {
  start: (initialHref?: string | null) => Promise<void>;
  onClientUpdate: (client: ClientResource | null | undefined) => Promise<void>;
};

const UNAVAILABLE: BrowserDeviceDiscoveryResult = { action: 'unavailable' };

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return globalThis.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function sessionStorageOrNull(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function stripParams(url: URL): {
  readonly changed: boolean;
  readonly ticket: string | null;
  readonly state: string | null;
  readonly code: string | null;
  readonly error: string | null;
} {
  const state = url.searchParams.get(STATE_PARAM);
  const code = url.searchParams.get(CODE_PARAM);
  const error = url.searchParams.get(ERROR_PARAM);
  let ticket: string | null = null;
  let hadTicket = false;
  let nextHash = url.hash;

  if (url.hash.startsWith('#')) {
    const kept: string[] = [];
    for (const part of url.hash.slice(1).split('&')) {
      if (part.startsWith(`${TICKET_PARAM}=`)) {
        hadTicket = true;
        if (ticket === null) {
          try {
            ticket = decodeURIComponent(part.slice(TICKET_PARAM.length + 1));
          } catch {
            ticket = '';
          }
        }
        continue;
      }
      kept.push(part);
    }
    if (hadTicket) {
      nextHash = kept.some(Boolean) ? `#${kept.join('&')}` : '';
    }
  }

  const changed = state !== null || code !== null || error !== null || hadTicket;
  if (changed) {
    url.searchParams.delete(STATE_PARAM);
    url.searchParams.delete(CODE_PARAM);
    url.searchParams.delete(ERROR_PARAM);
    url.hash = nextHash;
  }
  return { changed, ticket, state, code, error };
}

function replaceUrl(url: URL): void {
  try {
    if (
      typeof window !== 'undefined' &&
      window.location &&
      window.history?.replaceState &&
      url.origin === window.location.origin
    ) {
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {
    return;
  }
}

export async function computeBrowserDeviceKeyJkt(jwk: BrowserDevicePublicJwk): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof subtle.digest !== 'function') {
    throw new Error('crypto_unavailable');
  }
  const canonical = JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y });
  return toBase64Url(new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(canonical))));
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

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function parseDiscoveryResult(payload: unknown, expectTicket: boolean): BrowserDeviceDiscoveryResult {
  const data = unwrapFapiObject(payload);
  if (!data || data.object !== 'device_binding_discovery') {
    return UNAVAILABLE;
  }
  const { action, session_id, sponsor_origin, ticket, redirect_url } = data;
  if (action === 'resume') {
    return isNonEmptyString(session_id) && !sponsor_origin && !ticket && !redirect_url
      ? { action: 'resume', sessionId: session_id }
      : UNAVAILABLE;
  }
  if (action === 'approve') {
    return !session_id && !sponsor_origin && !ticket && !redirect_url ? { action: 'approve' } : UNAVAILABLE;
  }
  if (action === 'sponsor') {
    if (!isNonEmptyString(sponsor_origin) || session_id || redirect_url) {
      return UNAVAILABLE;
    }
    if (expectTicket) {
      return isNonEmptyString(ticket) && SAFE_TOKEN_RE.test(ticket)
        ? { action: 'sponsor', sponsorOrigin: sponsor_origin, ticket }
        : UNAVAILABLE;
    }
    return ticket === undefined ? { action: 'sponsor', sponsorOrigin: sponsor_origin } : UNAVAILABLE;
  }
  if (action === 'link') {
    return isNonEmptyString(redirect_url) && !session_id && !sponsor_origin && !ticket
      ? { action: 'link', redirectUrl: redirect_url }
      : UNAVAILABLE;
  }
  return UNAVAILABLE;
}

export async function discoverBrowserDeviceBinding(
  fapiClient: FapiClient,
  signer: BrowserDeviceBindingSigner,
  params: BrowserDeviceDiscoveryParams = {},
): Promise<BrowserDeviceDiscoveryResponse> {
  if ((params.isEnabled && !params.isEnabled()) || signer.nativeObserved) {
    return { ok: false, result: UNAVAILABLE };
  }

  const mustExist = params.requireExistingKey ?? Boolean(params.ticket);
  if (mustExist) {
    if (!(await signer.loadExistingKey())) {
      return { ok: false, result: UNAVAILABLE };
    }
  } else if ((await signer.ensureKey()).status !== 'ready') {
    return { ok: false, result: UNAVAILABLE };
  }

  let body: Record<string, string> = {};
  if (params.ticket !== undefined) {
    if (!SAFE_TOKEN_RE.test(params.ticket)) {
      return { ok: false, result: UNAVAILABLE };
    }
    body = { ticket: params.ticket };
  } else if (params.state !== undefined) {
    if (!SAFE_TOKEN_RE.test(params.state)) {
      return { ok: false, result: UNAVAILABLE };
    }
    body = { [STATE_PARAM]: params.state };
  }

  try {
    const response = await fapiClient.request<unknown>({
      method: 'POST',
      path: DEVICE_BINDING_DISCOVER_PATH,
      body: body as unknown as BodyInit,
      credentials: 'include',
      redirect: 'manual',
      cache: 'no-store',
    });
    if (!response.ok || response.status !== 200) {
      return {
        ok: false,
        status: response.status,
        errorCode: response.payload?.errors?.[0]?.code,
        result: UNAVAILABLE,
      };
    }
    return { ok: true, status: 200, result: parseDiscoveryResult(response.payload, params.state !== undefined) };
  } catch {
    return { ok: false, result: UNAVAILABLE };
  }
}

function generateEnrollmentState(): string | null {
  try {
    if (typeof globalThis.crypto?.getRandomValues !== 'function') {
      return null;
    }
    return toBase64Url(globalThis.crypto.getRandomValues(new Uint8Array(24)));
  } catch {
    return null;
  }
}

function isAllowedSiteHost(targetHost: string, fapiHost: string, frontendApi: string, currentHost: string): boolean {
  const host = targetHost.toLowerCase();
  if (!host || host === 'localhost' || host.includes(':') || IPV4_RE.test(host) || !host.includes('.')) {
    return false;
  }
  const tldts = typeof window !== 'undefined' ? window.tldts : undefined;
  if (typeof tldts?.getDomain === 'function') {
    const td = tldts.getDomain(host, { allowPrivateDomains: false });
    const fd = tldts.getDomain(fapiHost.toLowerCase(), { allowPrivateDomains: false });
    if (td && fd) {
      return td === fd;
    }
  }
  const fapiLower = fapiHost.toLowerCase();
  const normApi = frontendApi.split(':')[0].toLowerCase();
  let base: string | null = null;
  if (normApi.startsWith('clerk.')) {
    base = normApi.slice(6);
  } else if (fapiLower.startsWith('clerk.')) {
    base = fapiLower.slice(6);
  } else if (fapiLower === currentHost.toLowerCase()) {
    const parts = fapiLower.split('.');
    base = parts.length >= 3 ? parts.slice(1).join('.') : fapiLower;
  } else {
    const a = fapiLower.split('.');
    const b = currentHost.toLowerCase().split('.');
    const shared: string[] = [];
    for (let i = 1; i <= Math.min(a.length, b.length) && a[a.length - i] === b[b.length - i]; i++) {
      shared.unshift(a[a.length - i]);
    }
    base = shared.length >= 2 ? shared.join('.') : null;
  }
  return Boolean(base && (host === base || host.endsWith(`.${base}`)));
}

function parseSiteUrl(raw: string, fapiUrl: URL, frontendApi: string, currentUrl: URL): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== 'https:' ||
    parsed.username ||
    parsed.password ||
    (parsed.port && parsed.port !== currentUrl.port && parsed.port !== fapiUrl.port) ||
    !isAllowedSiteHost(parsed.hostname, fapiUrl.hostname, frontendApi, currentUrl.hostname)
  ) {
    return null;
  }
  return parsed;
}

function validateSponsorOrigin(raw: string, fapiUrl: URL, frontendApi: string, currentUrl: URL): string | null {
  const parsed = parseSiteUrl(raw, fapiUrl, frontendApi, currentUrl);
  return parsed && raw === parsed.origin && parsed.origin !== currentUrl.origin ? parsed.origin : null;
}

function validateLinkRedirectUrl(raw: string, fapiUrl: URL, frontendApi: string, currentUrl: URL): URL | null {
  const parsed = parseSiteUrl(raw, fapiUrl, frontendApi, currentUrl);
  if (!parsed || parsed.origin === currentUrl.origin || parsed.pathname !== '/' || parsed.hash) {
    return null;
  }
  const keys = [...parsed.searchParams.keys()];
  const state = parsed.searchParams.get(STATE_PARAM);
  return keys.length === 1 && keys[0] === STATE_PARAM && state && SAFE_TOKEN_RE.test(state) ? parsed : null;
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
      !isNonEmptyString(p.state) ||
      !SAFE_TOKEN_RE.test(p.state) ||
      !isNonEmptyString(p.origin) ||
      !isNonEmptyString(p.jkt) ||
      !isNonEmptyString(p.returnUrl) ||
      typeof p.sponsorAttempted !== 'boolean' ||
      typeof p.approvalAttempted !== 'boolean' ||
      typeof p.createdAt !== 'number' ||
      typeof p.expiresAt !== 'number' ||
      !Number.isFinite(p.createdAt) ||
      !Number.isFinite(p.expiresAt) ||
      !isNonEmptyString(p.phase) ||
      !PHASES.has(p.phase)
    ) {
      return null;
    }
    return {
      state: p.state,
      origin: p.origin,
      jkt: p.jkt,
      returnUrl: p.returnUrl,
      ...(isNonEmptyString(p.clientId) ? { clientId: p.clientId } : {}),
      ...(isNonEmptyString(p.sponsorOrigin) ? { sponsorOrigin: p.sponsorOrigin } : {}),
      phase: p.phase as BrowserDeviceEnrollmentPhase,
      sponsorAttempted: p.sponsorAttempted,
      approvalAttempted: p.approvalAttempted,
      createdAt: p.createdAt,
      expiresAt: p.expiresAt,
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
  let started = false;
  let inFlight = false;

  const readState = (): BrowserDeviceEnrollmentTabState | null => {
    try {
      return parseTabState(sessionStorageOrNull()?.getItem(storageKey) ?? null);
    } catch {
      return null;
    }
  };

  const writeState = (value: BrowserDeviceEnrollmentTabState): boolean => {
    try {
      const storage = sessionStorageOrNull();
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

  const restoreReturnUrl = (returnUrlRaw: string): void => {
    const currentUrl = getCurrentUrl();
    if (!currentUrl) {
      return;
    }
    try {
      const parsed = new URL(returnUrlRaw);
      if (parsed.origin === currentUrl.origin) {
        stripParams(parsed);
        replaceUrl(parsed);
      }
    } catch {
      return;
    }
  };

  const failAndRestore = (stored: BrowserDeviceEnrollmentTabState, markFailed = true): void => {
    if (markFailed) {
      writeState({ ...stored, phase: 'failed' });
    }
    restoreReturnUrl(stored.returnUrl);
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
    if (!SAFE_TOKEN_RE.test(ticket)) {
      return;
    }
    const currentUrl = getCurrentUrl();
    const linkUrl = getFapiUrl(DEVICE_BINDING_LINK_PATH);
    if (!currentUrl || currentUrl.protocol !== 'https:' || !linkUrl) {
      return;
    }
    const existingKey = await signer.loadExistingKey();
    if (!existingKey) {
      return;
    }
    const res = await discoverBrowserDeviceBinding(fapiClient, signer, {
      ticket,
      requireExistingKey: true,
      isEnabled: options.isEnabled,
    });
    if (!res.ok || res.result.action !== 'link') {
      return;
    }
    const validatedRedirect = validateLinkRedirectUrl(res.result.redirectUrl, linkUrl, options.frontendApi, currentUrl);
    if (!validatedRedirect) {
      return;
    }
    try {
      const proof = await signer.signProof(existingKey, 'GET', linkUrl);
      linkUrl.searchParams.set('redirect_url', validatedRedirect.href);
      linkUrl.searchParams.set(PROOF_PARAM, proof);
      navigate(linkUrl);
    } catch {
      return;
    }
  }

  async function handleSponsorReturn(stateParam: string): Promise<void> {
    if (!SAFE_TOKEN_RE.test(stateParam)) {
      return;
    }
    const currentUrl = getCurrentUrl();
    const stored = readState();
    if (!currentUrl || !stored || stored.state !== stateParam) {
      return;
    }
    if (
      stored.phase !== 'awaiting_sponsor' ||
      stored.origin !== currentUrl.origin ||
      stored.approvalAttempted ||
      now() > stored.expiresAt
    ) {
      failAndRestore(stored, stored.phase === 'awaiting_sponsor');
      return;
    }
    const jkt = await loadMatchingJkt(stored.jkt);
    if (!jkt) {
      failAndRestore(stored);
      return;
    }
    const nextState: BrowserDeviceEnrollmentTabState = {
      ...stored,
      phase: 'awaiting_approval',
      approvalAttempted: true,
      expiresAt: Math.min(now() + ENROLLMENT_STATE_TTL_MS, stored.createdAt + 2 * ENROLLMENT_STATE_TTL_MS),
    };
    if (writeState(nextState) && !navigateToApprove(jkt, stored.state, stored.returnUrl)) {
      failAndRestore(nextState);
    }
  }

  async function handleApprovalReturn(
    stateParam: string | null,
    codeParam: string | null,
    errorParam: string | null,
  ): Promise<void> {
    if (!stateParam || !SAFE_TOKEN_RE.test(stateParam)) {
      return;
    }
    const currentUrl = getCurrentUrl();
    const stored = readState();
    if (!currentUrl || !stored || stored.state !== stateParam) {
      return;
    }
    if (stored.phase !== 'awaiting_approval' || stored.origin !== currentUrl.origin || now() > stored.expiresAt) {
      failAndRestore(stored, stored.phase === 'awaiting_approval');
      return;
    }
    if (errorParam !== null || !codeParam || !SAFE_TOKEN_RE.test(codeParam) || !(await loadMatchingJkt(stored.jkt))) {
      failAndRestore(stored);
      return;
    }
    if (!writeState({ ...stored, phase: 'redeeming' })) {
      return;
    }

    let enrolled = false;
    try {
      const response = await fapiClient.request<unknown>({
        method: 'POST',
        path: DEVICE_BINDING_KEYS_PATH,
        body: { code: codeParam } as unknown as BodyInit,
        credentials: 'include',
        redirect: 'manual',
        cache: 'no-store',
      });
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

    writeState({ ...stored, phase: enrolled ? 'completed' : 'failed' });
    restoreReturnUrl(stored.returnUrl);
    if (enrolled) {
      options.onEnrolled?.();
    }
  }

  async function start(initialHref?: string | null): Promise<void> {
    if (started || !options.isEnabled() || signer.nativeObserved) {
      return;
    }
    started = true;

    let url: URL | null = null;
    if (initialHref) {
      try {
        url = new URL(initialHref);
      } catch {
        return;
      }
    } else {
      url = getCurrentUrl();
    }
    if (!url) {
      return;
    }
    const extracted = stripParams(url);
    if (!extracted.changed) {
      return;
    }
    if (!initialHref) {
      replaceUrl(url);
    }

    inFlight = true;
    try {
      if (extracted.ticket !== null) {
        await handleSponsorTicket(extracted.ticket);
      } else if (extracted.code !== null || extracted.error !== null) {
        await handleApprovalReturn(extracted.state, extracted.code, extracted.error);
      } else if (extracted.state !== null) {
        await handleSponsorReturn(extracted.state);
      }
    } finally {
      inFlight = false;
    }
  }

  async function onClientUpdate(client: ClientResource | null | undefined): Promise<void> {
    if (!options.isEnabled() || signer.nativeObserved || !client) {
      return;
    }

    const binding = client.deviceBinding;
    if (!binding) {
      const stored = readState();
      if (stored?.clientId && client.id && stored.clientId !== client.id) {
        try {
          sessionStorageOrNull()?.removeItem(storageKey);
        } catch {
          return;
        }
      }
      return;
    }

    if (binding.key !== 'unknown' || client.signedInSessions.length === 0 || inFlight) {
      return;
    }

    const currentUrl = getCurrentUrl();
    const fapiUrl = getFapiUrl(DEVICE_BINDING_DISCOVER_PATH);
    if (!currentUrl || currentUrl.protocol !== 'https:' || !fapiUrl) {
      return;
    }

    const jkt = await loadMatchingJkt();
    if (!jkt) {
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
    if (stored) {
      try {
        sessionStorageOrNull()?.removeItem(storageKey);
      } catch {
        return;
      }
    }
    if (!sessionStorageOrNull()) {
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
      if (!initial.ok || (initial.result.action !== 'approve' && initial.result.action !== 'sponsor')) {
        return;
      }

      const state = generateEnrollmentState();
      if (!state) {
        return;
      }
      const cleanReturnUrl = new URL(currentUrl.href);
      stripParams(cleanReturnUrl);
      const ts = now();

      if (initial.result.action === 'approve') {
        const tabState: BrowserDeviceEnrollmentTabState = {
          state,
          origin: currentUrl.origin,
          jkt,
          returnUrl: cleanReturnUrl.href,
          ...(client.id ? { clientId: client.id } : {}),
          phase: 'awaiting_approval',
          sponsorAttempted: false,
          approvalAttempted: true,
          createdAt: ts,
          expiresAt: ts + ENROLLMENT_STATE_TTL_MS,
        };
        if (writeState(tabState) && !navigateToApprove(jkt, state, cleanReturnUrl.href)) {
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
      const tabState: BrowserDeviceEnrollmentTabState = {
        state,
        origin: currentUrl.origin,
        jkt,
        returnUrl: cleanReturnUrl.href,
        ...(client.id ? { clientId: client.id } : {}),
        sponsorOrigin,
        phase: 'awaiting_sponsor',
        sponsorAttempted: true,
        approvalAttempted: false,
        createdAt: ts,
        expiresAt: ts + ENROLLMENT_STATE_TTL_MS,
      };
      if (!writeState(tabState)) {
        return;
      }

      const ticketRes = await discoverBrowserDeviceBinding(fapiClient, signer, {
        state,
        requireExistingKey: true,
        isEnabled: options.isEnabled,
      });
      const validatedSponsor =
        ticketRes.ok && ticketRes.result.action === 'sponsor' && ticketRes.result.ticket
          ? validateSponsorOrigin(ticketRes.result.sponsorOrigin, fapiUrl, options.frontendApi, currentUrl)
          : null;
      if (
        !validatedSponsor ||
        ticketRes.result.action !== 'sponsor' ||
        !ticketRes.result.ticket ||
        !SAFE_TOKEN_RE.test(ticketRes.result.ticket)
      ) {
        writeState({ ...tabState, phase: 'failed' });
        return;
      }
      navigate(new URL(`${validatedSponsor}/#${TICKET_PARAM}=${encodeURIComponent(ticketRes.result.ticket)}`));
    } finally {
      inFlight = false;
    }
  }

  return { start, onClientUpdate };
}
