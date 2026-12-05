import { tokenCache } from '@clerk/expo/token-cache';
import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';

type FetchInput = Parameters<typeof fetch>[0];

const listeners = new Set<() => void>();
let installed = false;
let armed = 0;
let dropped = 0;
let signOutArmed = false;
let droppedSignOuts = 0;
let slowedConfigures = 0;
let slowConfigureArmed = false;

const slowConfigureKey = 'verify.slowNextNativeConfigure';
const slowConfigureMs = 5_000;

function isClientFetch(input: FetchInput, init: RequestInit | undefined): boolean {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
  return method === 'GET' && url.split('?')[0].endsWith('/v1/client');
}

function isSignOutRequest(input: FetchInput): boolean {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const { pathname, searchParams } = new URL(url);
  return pathname.endsWith('/v1/client/sessions') && searchParams.get('_method') === 'DELETE';
}

export function installFetchFaults(): void {
  installed = true;
  const send = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    if (armed > 0 && isClientFetch(input, init)) {
      armed -= 1;
      dropped += 1;
      listeners.forEach(listener => listener());
      throw new TypeError('Network request failed');
    }
    if (signOutArmed && isSignOutRequest(input)) {
      signOutArmed = false;
      droppedSignOuts += 1;
      listeners.forEach(listener => listener());
      throw new TypeError('Network request failed');
    }
    return send(input, init);
  };
}

export function fetchFaultsInstalled(): boolean {
  return installed;
}

export function armClientFetchDrop(): void {
  armed += 1;
}

export function useDroppedClientFetches(): number {
  return useSyncExternalStore(
    onChange => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => dropped,
  );
}

export function armSignOutDrop(): void {
  signOutArmed = true;
}

export function useDroppedSignOuts(): number {
  return useSyncExternalStore(
    onChange => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => droppedSignOuts,
  );
}

type NativeConfigure = (...args: unknown[]) => Promise<unknown>;

export function installNativeConfigureFault(): void {
  const native = requireOptionalNativeModule<{ configure?: NativeConfigure }>('ClerkExpo');
  const configure = native?.configure;
  if (!native || !configure || !tokenCache) {
    return;
  }
  const cache = tokenCache;
  const armedAtLaunch = cache
    .getToken(slowConfigureKey)
    .then(async armed => {
      await cache.clearToken?.(slowConfigureKey);
      return armed !== null;
    })
    .catch(error => {
      console.warn('verify: could not read the slow configure flag', error);
      return false;
    });
  native.configure = async (...args) => {
    if (slowedConfigures === 0 && (await armedAtLaunch)) {
      slowedConfigures += 1;
      listeners.forEach(listener => listener());
      await new Promise(resolve => setTimeout(resolve, slowConfigureMs));
    }
    return configure.apply(native, args);
  };
}

export function armSlowNativeConfigure(): void {
  void tokenCache?.saveToken(slowConfigureKey, 'armed').then(() => {
    slowConfigureArmed = true;
    listeners.forEach(listener => listener());
  });
}

export function useSlowConfigureArmed(): boolean {
  return useSyncExternalStore(
    onChange => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => slowConfigureArmed,
  );
}

export function useSlowedNativeConfigures(): number {
  return useSyncExternalStore(
    onChange => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => slowedConfigures,
  );
}
