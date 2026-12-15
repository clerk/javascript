import {
  type BrowserDeviceKeyRecord,
  DEVICE_BINDING_NONE_QUERY_PARAM,
  DEVICE_BINDING_NONE_VALUE,
  DEVICE_BINDING_QUERY_PARAM,
  loadOrCreateKey,
  readExistingKeyRecord,
  signBrowserDeviceProof,
} from './browserDeviceKey';

export type ProofPageKeyOptions = {
  allowCreate?: boolean;
  now?: () => number;
};

export type ProofPageRunOptions = {
  frontendApi: string;
  serverTime: number;
  allowCreate?: boolean;
  timeoutMs?: number;
  url?: string;
  replace?: (nextUrl: string) => void;
};

const PROOF_PARAM_RE = /^(?:__clerk_dpop|__clerk_dpop_none)(?:=|$)/;

function hasProofParam(url: URL): boolean {
  return (
    url.search.length > 1 &&
    url.search
      .slice(1)
      .split('&')
      .some(part => PROOF_PARAM_RE.test(part))
  );
}

function withProofParam(url: URL, name: string, value: string): string {
  const kept =
    url.search.length > 1
      ? url.search
          .slice(1)
          .split('&')
          .filter(part => part.length > 0 && !PROOF_PARAM_RE.test(part))
      : [];
  kept.push(`${name}=${encodeURIComponent(value)}`);
  return `${url.origin}${url.pathname}?${kept.join('&')}${url.hash}`;
}

export async function loadProofPageKey(
  frontendApi: string,
  options?: ProofPageKeyOptions,
): Promise<BrowserDeviceKeyRecord | null> {
  if (!frontendApi) {
    return null;
  }
  if (options?.allowCreate) {
    const settled = await loadOrCreateKey(frontendApi, options.now ?? Date.now);
    return settled.status === 'ready' ? settled.key : null;
  }
  return readExistingKeyRecord(frontendApi);
}

export function signProofPageGet(
  key: BrowserDeviceKeyRecord,
  url: URL | string,
  serverTimeSeconds: number,
  perfStartMs?: number,
): Promise<string> {
  if (!Number.isFinite(serverTimeSeconds)) {
    return Promise.reject(new Error('invalid_server_time'));
  }
  const targetUrl = url instanceof URL ? url : new URL(url);
  const elapsedMs =
    typeof perfStartMs === 'number' && Number.isFinite(perfStartMs) && typeof globalThis.performance?.now === 'function'
      ? Math.max(0, globalThis.performance.now() - perfStartMs)
      : 0;
  return signBrowserDeviceProof(key, {
    method: 'GET',
    url: targetUrl,
    timeMs: Math.floor(serverTimeSeconds * 1000 + elapsedMs),
  });
}

export async function runProofPage(options: ProofPageRunOptions): Promise<string | null> {
  const perfStartMs = typeof globalThis.performance?.now === 'function' ? globalThis.performance.now() : undefined;
  const href = options.url ?? (typeof window !== 'undefined' ? window.location?.href : '');
  if (!href) {
    return null;
  }
  let targetUrl: URL;
  try {
    targetUrl = new URL(href);
  } catch {
    return null;
  }
  if (hasProofParam(targetUrl)) {
    return null;
  }

  const timeoutMs = typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 2000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let proof: string | null = null;

  try {
    const work = (async (): Promise<string | null> => {
      if (!options.frontendApi || !Number.isFinite(options.serverTime)) {
        return null;
      }
      const key = await loadProofPageKey(options.frontendApi, { allowCreate: Boolean(options.allowCreate) });
      if (!key) {
        return null;
      }
      return signProofPageGet(key, targetUrl, options.serverTime, perfStartMs);
    })().catch(() => null);

    const timedOut = new Promise<null>(resolve => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });

    proof = await Promise.race([work, timedOut]);
  } catch {
    proof = null;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }

  const nextUrl = proof
    ? withProofParam(targetUrl, DEVICE_BINDING_QUERY_PARAM, proof)
    : withProofParam(targetUrl, DEVICE_BINDING_NONE_QUERY_PARAM, DEVICE_BINDING_NONE_VALUE);

  try {
    if (options.replace) {
      options.replace(nextUrl);
    } else if (typeof window !== 'undefined') {
      window.location.replace(nextUrl);
    }
  } catch {
    return nextUrl;
  }
  return nextUrl;
}
