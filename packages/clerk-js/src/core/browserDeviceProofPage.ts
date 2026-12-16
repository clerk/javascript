import {
  type BrowserDeviceKeyRecord,
  DEVICE_BINDING_NONE_QUERY_PARAM,
  DEVICE_BINDING_NONE_VALUE,
  DEVICE_BINDING_QUERY_PARAM,
  loadOrCreateKey,
  readExistingKeyRecord,
  signBrowserDeviceProof,
} from './browserDeviceKey';

const PROOF_PAGE_TIMEOUT_MS = 2_000;

export type ProofPageKeyOptions = {
  allowCreate?: boolean;
  now?: () => number;
  timeoutMs?: number;
};

export type ProofPageRunOptions = {
  frontendApi: string;
  serverTime: number;
  allowCreate?: boolean;
  timeoutMs?: number;
  url?: string;
  replace?: (nextUrl: string) => void;
};

function withProofParam(href: string, name: string, value: string): string {
  const hash = href.indexOf('#');
  const base = hash < 0 ? href : href.slice(0, hash);
  const fragment = hash < 0 ? '' : href.slice(hash);
  return `${base}${base.includes('?') ? '&' : '?'}${name}=${encodeURIComponent(value)}${fragment}`;
}

export async function loadProofPageKey(
  frontendApi: string,
  options?: ProofPageKeyOptions,
): Promise<BrowserDeviceKeyRecord | null> {
  if (!frontendApi) {
    return null;
  }
  if (options?.allowCreate) {
    const settled = await loadOrCreateKey(
      frontendApi,
      options.now ?? Date.now,
      options.timeoutMs ?? PROOF_PAGE_TIMEOUT_MS,
    );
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
  if (
    targetUrl.searchParams.has(DEVICE_BINDING_QUERY_PARAM) ||
    targetUrl.searchParams.has(DEVICE_BINDING_NONE_QUERY_PARAM)
  ) {
    return null;
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : PROOF_PAGE_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let proof: string | null = null;

  try {
    const work = (async (): Promise<string | null> => {
      if (!options.frontendApi || !Number.isFinite(options.serverTime)) {
        return null;
      }
      const key = await loadProofPageKey(options.frontendApi, { allowCreate: Boolean(options.allowCreate), timeoutMs });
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
    ? withProofParam(href, DEVICE_BINDING_QUERY_PARAM, proof)
    : withProofParam(href, DEVICE_BINDING_NONE_QUERY_PARAM, DEVICE_BINDING_NONE_VALUE);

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
