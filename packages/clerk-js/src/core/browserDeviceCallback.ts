import { isUnauthenticatedError } from '@clerk/shared/error';

import type { FapiClient, FapiFetchAttempt, FapiRecoveryCallback, FapiRequestInit } from './fapiClient';

export const TICKET_PARAM = '__clerk_key_ticket';
export const OAUTH_HANDOFF_STATE_PARAM = '__clerk_key_oauth_state';
export const OAUTH_HANDOFF_PARAM = '__clerk_key_oauth';
export const HANDOFF_CODE_PARAM = '__clerk_key_handoff_code';
export const DEVICE_BINDING_ENROLLMENT_STORAGE_PREFIX = '__clerk_device_binding_enrollment:';

export type FapiSignCallback = (attempt: FapiFetchAttempt, request: FapiRequestInit) => Promise<Response | undefined>;
export type InternalFetchHooks = { sign?: FapiSignCallback; recover?: FapiRecoveryCallback };

export const internalFetchHooks = new WeakMap<FapiClient, InternalFetchHooks>();
export const registerFetchRecovery = (
  client: FapiClient,
  sign: FapiSignCallback,
  recover: FapiRecoveryCallback,
  hooks?: InternalFetchHooks,
): InternalFetchHooks => Object.assign(hooks ?? internalFetchHooks.get(client) ?? {}, { sign, recover });

export const browserDevice401s = new WeakSet<object>();
export const nonBrowserDevice401s = new WeakSet<object>();
export const isSignedOutError = (e: any): boolean => isUnauthenticatedError(e) && !browserDevice401s.has(e);
export const isNonCookieDeviceRequest = (url?: URL, headers?: HeadersInit): boolean => {
  if (url?.searchParams.get('_is_native') === '1') {
    return true;
  }
  if (!headers) {
    return false;
  }
  const h = headers instanceof Headers ? headers : new Headers(headers);
  return h.has('authorization') || h.has('dpop');
};

export const tryCall = <T>(fn: () => T | undefined): T | null => {
  try {
    return fn() ?? null;
  } catch {
    return null;
  }
};

export const bytesToB64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export const isBrowserDeviceBindingRuntime = (): boolean =>
  Boolean(tryCall(() => window && document && navigator?.product !== 'ReactNative'));

export function redactDeviceBindingSecrets(value: string, proofs?: ReadonlySet<string>): string {
  let result = value
    .replace(/([?#])(?:(?:__clerk_dpop|__clerk_key_\w+)=[^&\s#'")\]}>]*&)+/g, '$1')
    .replace(/([?&#])?(?:__clerk_dpop|__clerk_key_\w+)(?:=|%3D)[^&\s#'")\]}>]*/gi, (_, p) => (p ? '' : '[REDACTED]'));
  proofs?.forEach(proof => {
    if (proof) {
      result = result.split(proof).join('[REDACTED]');
    }
  });
  return result;
}

export const safeDecode = (raw: string, plusAsSpace: boolean): string =>
  tryCall(() => decodeURIComponent(plusAsSpace ? raw.replace(/\+/g, ' ') : raw)) ?? '';

export type ParsedDeviceBindingCallback = {
  readonly rel: string;
  readonly cleanUrl: string;
  readonly q: Record<string, string>;
  readonly h: Record<string, string>;
  readonly fromHash: boolean;
  readonly handoff: boolean;
};

function inspectDeviceBindingCallback(href: string) {
  const url = tryCall(() => new URL(href));
  if (!url) {
    return null;
  }
  const q: Record<string, string> = {};
  const h: Record<string, string> = {};
  let flags = 0;
  let stripped = false;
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
        const name = tryCall(() => decodeURIComponent(part.split('=', 1)[0]));
        if (
          !name ||
          (isQuery ? name === TICKET_PARAM : !part.includes('=')) ||
          !/^__clerk_key_(state|code|error|ticket|oauth|oauth_state|handoff_code)$/.test(name)
        ) {
          return true;
        }
        hit = true;
        stripped = true;
        if (name !== TICKET_PARAM && name !== OAUTH_HANDOFF_STATE_PARAM) {
          flags |= isQuery ? 1 : 2;
        }
        const eq = part.indexOf('=');
        target[name] ??= eq < 0 ? '' : safeDecode(part.slice(eq + 1), isQuery);
        return false;
      });
    return hit ? (kept.some(v => isQuery || v) ? `${raw[0]}${kept.join('&')}` : '') : raw;
  };
  const rel = `${url.pathname}${strip(url.search, q)}${strip(url.hash, h)}`;
  if (!stripped) {
    return null;
  }
  return {
    rel,
    cleanUrl: `${url.origin}${rel}`,
    q,
    h,
    fromHash: Boolean(flags & 2),
    handoff: q[OAUTH_HANDOFF_PARAM] !== undefined || q[HANDOFF_CODE_PARAM] !== undefined,
    hasCallback: h[TICKET_PARAM] !== undefined || Boolean(flags),
  };
}

export function stripDeviceBindingCallbackUrl(
  href: string,
): { readonly rel: string; readonly cleanUrl: string } | null {
  const info = inspectDeviceBindingCallback(href);
  return info ? { rel: info.rel, cleanUrl: info.cleanUrl } : null;
}

export function parseDeviceBindingCallback(href: string): ParsedDeviceBindingCallback | null {
  const info = inspectDeviceBindingCallback(href);
  return info?.hasCallback ? info : null;
}

export const captureDeviceBindingCallback = (strip = true): string | null =>
  tryCall(() => {
    const href = window.location.href;
    const info = inspectDeviceBindingCallback(href);
    if (!info) {
      return undefined;
    }
    if (!strip) {
      return info.hasCallback ? href : undefined;
    }
    const cleaned = tryCall(
      () => (
        window.history.replaceState(window.history.state, '', info.rel),
        !inspectDeviceBindingCallback(window.location.href) && href
      ),
    );
    return info.hasCallback ? cleaned || '' : undefined;
  });

export const guardDeviceBindingReferrer = (fapiClient: FapiClient, active: () => unknown): void => {
  fapiClient.onBeforeRequest(req => {
    if (!req.referrerPolicy && active()) {
      req.referrerPolicy = 'origin';
    }
  });
};

export function takeDeviceBindingCallback(
  fapiClient: FapiClient,
  isEnabled: () => boolean,
  pending?: string | null,
): { callbackHref: string | null; cleanupFailed: boolean } {
  const enabled = isEnabled();
  const stripped = enabled ? captureDeviceBindingCallback(true) : null;
  const cleanupFailed = stripped === '';
  if (cleanupFailed) {
    guardDeviceBindingReferrer(fapiClient, () => isEnabled() && captureDeviceBindingCallback(false));
  }
  return { callbackHref: !enabled || cleanupFailed ? null : (stripped ?? pending ?? null), cleanupFailed };
}
