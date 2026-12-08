import { logger } from '@clerk/shared/logger';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
  createContext,
  useContext,
  useEffect,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { afterEach, beforeEach, vi } from 'vitest';

import { OwnerRegistryProvider } from '../owner-registry';
import type { RouterAdapter, RoutingOptions } from '../router-adapter';
import { RoutingConfigProvider } from '../router-adapter';
import { MosaicRoutingScope } from '../routing-scope';
import type { RoutingMode } from '../use-mosaic-location';
import { useQuery, useRouter, useRouterScope } from '../use-router';
import { markSettled } from '../window-location';

const routes = { start: '', continue: 'continue', verify: 'continue/verify' } as const;

const commits = new Map<string, string[]>();
const paramsRead: Array<string | null> = [];

export function startEachTestOnASettledPage() {
  beforeEach(() => {
    commits.clear();
    paramsRead.length = 0;
    window.history.replaceState(null, '', '/');
    markSettled();
    vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });
}

function Screen({ label }: { label: string }) {
  const { route, go } = useRouter<typeof routes>();
  const frame = String(route);
  useLayoutEffect(() => {
    commits.set(label, [...(commits.get(label) ?? []), frame]);
  });
  return (
    <>
      <output aria-label={label}>{frame}</output>
      <button onClick={() => go('start')}>Start over {label}</button>
    </>
  );
}

interface OwnerProps {
  routing: RoutingMode;
  path?: string;
  children?: ReactNode;
}

export function Owner({ routing, path = '/sign-up', children }: OwnerProps) {
  const { scope } = useRouterScope(routes, { routing, path, root: 'start' });
  return (
    <MosaicRoutingScope scope={scope}>
      <Screen label={path} />
      {children}
    </MosaicRoutingScope>
  );
}

export function GoesToVerifyOnMount() {
  const { go } = useRouter<typeof routes>();
  useEffect(() => {
    go('verify', undefined, { replace: true });
  }, [go]);
  return null;
}

export function ReadsParam({ name }: { name: string }) {
  const value = useQuery().get(name);
  useLayoutEffect(() => {
    paramsRead.push(value);
  });
  return null;
}

export function Page({ children, ...options }: RoutingOptions & { children: ReactNode }) {
  return (
    <RoutingConfigProvider {...options}>
      <OwnerRegistryProvider>{children}</OwnerRegistryProvider>
    </RoutingConfigProvider>
  );
}

export const settle = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 20));
  });

export const url = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;
export const shown = (label = '/sign-up') => screen.getByRole('status', { name: label }).textContent;
export const frames = (label = '/sign-up') => commits.get(label) ?? [];
export const changes = (label = '/sign-up') => frames(label).filter((frame, index, all) => frame !== all[index - 1]);
export const read = () => [...new Set(paramsRead)];
export const warnings = () => vi.mocked(logger.warnOnce).mock.calls.map(([message]) => message);

export async function open(page: string, children: ReactNode, options: RoutingOptions = {}) {
  window.history.replaceState(null, '', page);
  const entries = window.history.length;
  const replaceState = vi.spyOn(window.history, 'replaceState');
  const view = render(<Page {...options}>{children}</Page>);
  await settle();
  return { entries, replaceState, ...view };
}

export type LaterHost = 'replace' | 'history' | 'memory';

export function hostThatLandsLater(page: string, kind: LaterHost = 'replace') {
  const parse = (to: string) => {
    const { pathname, search, hash } = new URL(to, window.location.origin);
    return { pathname, search, hash };
  };
  if (kind !== 'memory') {
    window.history.replaceState(null, '', page);
  }
  let host = parse(page);
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const asked: string[] = [];
  const hooks: RouterAdapter = {
    usePathname: () => useSyncExternalStore(subscribe, () => host.pathname),
    useSearchParams: () => useSyncExternalStore(subscribe, () => host.search),
  };
  const adapter: RouterAdapter =
    kind === 'history'
      ? hooks
      : {
          ...hooks,
          useHash: () => useSyncExternalStore(subscribe, () => host.hash),
          replace: next => asked.push(next),
          ...(kind === 'memory' ? { readUrl: () => host } : {}),
        };
  const wrote = () => (kind === 'history' ? url() : asked.at(-1));
  const land = (to = wrote() ?? page) =>
    act(() => {
      if (kind === 'replace') {
        window.history.replaceState(null, '', to);
      }
      host = parse(kind === 'history' ? window.location.href : to);
      listeners.forEach(listener => listener());
    });
  return { adapter, asked, wrote, land };
}

// A host router shaped like Next's App Router. Its hooks render the page it navigates to before the
// address bar has it, because it writes the address bar from an insertion effect of that commit. It
// has no hash hook and no `replace`.
const HostUrl = createContext({ pathname: '/', search: '' });

const hostThatWritesAsItCommits: RouterAdapter = {
  usePathname: () => useContext(HostUrl).pathname,
  useSearchParams: () => useContext(HostUrl).search,
};

export function HostPage({ at, children }: { at: string; children: ReactNode }) {
  const { pathname, search } = new URL(at, window.location.origin);
  const rendered = useMemo(() => ({ pathname, search }), [pathname, search]);
  useInsertionEffect(() => {
    if (at !== url()) {
      window.history.pushState(null, '', at);
    }
  }, [at]);
  return (
    <HostUrl.Provider value={rendered}>
      <Page adapter={hostThatWritesAsItCommits}>{children}</Page>
    </HostUrl.Provider>
  );
}
