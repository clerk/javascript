import { logger } from '@clerk/shared/logger';
import { useEffect, useMemo, useState } from 'react';

import { normalizeBase } from './base-path';
import type { MosaicLocation } from './location';
import { useOwnerRegistry } from './owner-registry';
import type { AdapterRead, AdapterReads, RouterAdapter } from './router-adapter';
import { useRoutingConfig } from './router-adapter';
import type { UrlRoutingMode } from './url-location';
import { createSegmentCodec, urlWith, urlWithout } from './url-location';
import { createVirtualLocation } from './virtual-location';
import type { HostUrl } from './window-location';
import { isSameOrigin, notifyWindowUrl, readWindowUrl, useWindowUrl, writeWindowUrl } from './window-location';

export type RoutingMode = 'virtual' | UrlRoutingMode;

export type MosaicLocationOptions = {
  routing: RoutingMode;
  path?: string;
};

const ADAPTER_READS: Record<keyof HostUrl, keyof AdapterReads> = {
  pathname: 'usePathname',
  search: 'useSearchParams',
  hash: 'useHash',
};

const MODE_READS: Record<UrlRoutingMode, keyof AdapterReads> = {
  path: 'usePathname',
  query: 'useSearchParams',
  hash: 'useHash',
};

const LEADING: Record<keyof HostUrl, string> = { pathname: '', search: '?', hash: '#' };

export function useAdapterRead(useRead: AdapterRead, leading: string): string | undefined {
  const value = useRead() ?? undefined;
  const text = typeof value === 'object' ? value.toString() : value;
  return text?.startsWith(leading) ? text.slice(leading.length) : text;
}

type Via = ((url: string) => void) | undefined;
type ReadUrl = RouterAdapter['readUrl'];

function hostUrlOf({ pathname, search, hash }: ReturnType<NonNullable<ReadUrl>>): HostUrl {
  return {
    pathname,
    search: search.startsWith('?') ? search.slice(1) : search,
    hash: hash.startsWith('#') ? hash.slice(1) : hash,
  };
}

// A write composes from where it lands, plus our change. Without `push` and `replace` it lands in
// `history`, so it starts from the address bar; a parked write starts from the address bar as it is
// when it lands. Through `push` or `replace` it starts from the router's own location when the
// adapter has `readUrl`, which a memory router needs, and from the address bar otherwise, since every
// other router's location is the address bar. It never starts from the adapter's hooks as this
// component last rendered them: the address bar is updated before or in the same commit as the
// tree, so it is never behind the host, and the hooks already tell the route what the host has
// committed, which is a render concern, not a write concern. That is also what lets each mode call
// only the adapter hook for the field it owns; reading all three to compose a write would make hash
// and path mode call Next's `useSearchParams`, and its Suspense requirement, for a field they never
// use.
export function navigateTo(
  build: (from: HostUrl) => string | undefined,
  replace: boolean,
  via: Via,
  readUrl: ReadUrl,
): void {
  if (via === undefined) {
    writeWindowUrl(() => {
      const from = readWindowUrl();
      return from === undefined ? undefined : build(from);
    }, replace);
    return;
  }
  const from = readUrl === undefined ? readWindowUrl() : hostUrlOf(readUrl());
  const url = from === undefined ? undefined : build(from);
  if (url === undefined) {
    return;
  }
  if (!isSameOrigin(url)) {
    logger.warnOnce(
      `[Clerk] "${url}" was not navigated to: it resolves to another origin, as a pathname that starts with "//" does. Serve the page at a pathname with a single leading slash.`,
    );
    return;
  }
  via(url);
  notifyWindowUrl();
}

function useVirtualModeLocation(path: string): MosaicLocation {
  const actions = useOwnerRegistry();
  return useMemo(() => createVirtualLocation(path, actions), [path, actions]);
}

/**
 * Low level hook to read the pathname, should not be used directly by components. It reads from the
 * source a segment in `routing` comes from, so that a caller comparing the two sees them change in
 * the same commit: the adapter when it has the hook for the mode's field, or in virtual mode, where
 * the segment is synchronous state and the host's pathname is the only page signal; `window` when
 * the segment itself falls back to `window`. The adapter hook is called either way, so the hooks
 * stay unconditional.
 */
export function useHostPathname(routing: RoutingMode): string | undefined {
  const { reads, has } = useRoutingConfig();
  const fromWindow = useWindowUrl(true);
  const fromAdapter = useAdapterRead(reads.usePathname, '');
  const segmentFromAdapter = routing === 'virtual' || has[MODE_READS[routing]];
  return segmentFromAdapter ? (fromAdapter ?? fromWindow?.pathname) : fromWindow?.pathname;
}

export type MosaicLocationWriter = Pick<MosaicLocation, 'write' | 'clear'>;

function useUrlModeWriter(routing: UrlRoutingMode, path: string) {
  const { push, replace, readUrl, queryPrefix, hashPrefix } = useRoutingConfig();
  const codec = useMemo(
    () => createSegmentCodec(routing, path, { query: queryPrefix, hash: hashPrefix }),
    [routing, path, queryPrefix, hashPrefix],
  );
  return useMemo(
    () => ({
      codec,
      write: ((next, { replace: shouldReplace = false } = {}) => {
        navigateTo(from => urlWith(codec, from, next), shouldReplace, shouldReplace ? replace : push, readUrl);
      }) satisfies MosaicLocation['write'],
      clear: () => {
        navigateTo(from => urlWithout(codec, from), true, replace, readUrl);
      },
    }),
    [codec, push, replace, readUrl],
  );
}

// Each mode renders from the one field of the URL it owns, read through the adapter when it has
// that hook so the route agrees with what the host has rendered, and from `window` otherwise. The
// other fields matter only to a write, which preserves them from the address bar, or from the
// adapter's `readUrl` when it has one.
function useUrlModeLocation(routing: UrlRoutingMode, path: string): MosaicLocation {
  const { reads } = useRoutingConfig();
  const { own } = useOwnerRegistry();
  const fromWindow = useWindowUrl(true);
  const { codec, write, clear } = useUrlModeWriter(routing, path);
  // We already lock this in RoutingConfigProvider to avoid conditional hooks, so this could
  // technically be removed, but keeping it to be very explicit about preventing conditional hooks
  const [useAdapterField] = useState(() => {
    const useRead = reads[ADAPTER_READS[codec.field]];
    return () => useAdapterRead(useRead, LEADING[codec.field]);
  });
  const fromAdapter = useAdapterField();
  const value =
    codec.field === 'hash' && fromWindow === undefined ? undefined : (fromAdapter ?? fromWindow?.[codec.field]);
  const raw = value === undefined ? undefined : codec.read(value);
  const parts = useMemo(() => (raw === undefined ? undefined : codec.decode(raw)), [codec, raw]);

  // A segment kept in the page's URL. The location holds nothing of its own: it hands out the parts
  // decoded from the host's URL for this render, and a write goes straight to the host as a full URL
  // built from the address bar, or from the adapter's `readUrl`. Owning counts the base and mode in
  // with the registry and nothing more, since the URL outlives a component by itself, and clearing
  // replaces, so closing a modal leaves no segment to go back to.
  return useMemo<MosaicLocation>(
    () => ({
      useSegmentParts: () => parts,
      write,
      clear,
      own: () => own({ base: path, mode: routing }),
    }),
    [parts, write, clear, own, path, routing],
  );
}

// The mode is fixed on the first render: each mode calls its own hooks, so a component changes mode
// by remounting, which the profiles do by keying on `routing`.
export function useFixedRoutingMode<Mode extends RoutingMode>(
  routing: Mode,
  { name = '"routing"', remount = 'Key the component on its routing to change it.' } = {},
): Mode {
  const [mode] = useState(routing);
  if (mode !== routing) {
    logger.warnOnce(
      `[Clerk] ${name} changed from "${mode}" to "${routing}" without a remount, so it stays "${mode}". ${remount}`,
    );
  }
  return mode;
}

// In a URL mode this reads the URL through the adapter as it renders, which may suspend, such as
// Next's `useSearchParams` on a static page, so it may need a Suspense boundary above it.
export function useMosaicLocation({ routing, path = '/' }: MosaicLocationOptions): MosaicLocation {
  const mode = useFixedRoutingMode(routing);
  const [useLocation] = useState(() =>
    mode === 'virtual' ? useVirtualModeLocation : (path: string) => useUrlModeLocation(mode, path),
  );
  return useLocation(path);
}

// A path owner on a page outside its base shows its root, and its first navigation leaves the page
// for one under the base, which is what a component gets on a page its `path` does not name. The
// page is read once, where the owner mounts, from where a write would start: a host that navigates
// away can render the owner on the next pathname before it unmounts it.
export function useWarnOutsideBase({ routing, path = '/' }: MosaicLocationOptions): void {
  const { readUrl, queryPrefix, hashPrefix } = useRoutingConfig();
  useEffect(() => {
    if (routing !== 'path') {
      return;
    }
    const pathname = (readUrl === undefined ? readWindowUrl() : hostUrlOf(readUrl()))?.pathname;
    const codec = createSegmentCodec(routing, path, { query: queryPrefix, hash: hashPrefix });
    if (pathname !== undefined && codec.read(pathname) === undefined) {
      const base = normalizeBase(path);
      logger.warnOnce(
        `[Clerk] A component routes under "${base}" in the pathname, and the page it is mounted on, "${pathname}", is not under it, so navigating in it leaves the page. Pass the pathname the component is mounted at as its "path" prop.`,
      );
    }
  }, [routing, path, readUrl, queryPrefix, hashPrefix]);
}

// Reads nothing, so it never suspends and needs no Suspense boundary.
export function useMosaicLocationWriter({ routing, path = '/' }: MosaicLocationOptions): MosaicLocationWriter {
  const mode = useFixedRoutingMode(routing);
  const [useWriter] = useState(() =>
    mode === 'virtual' ? useVirtualModeLocation : (path: string) => useUrlModeWriter(mode, path),
  );
  return useWriter(path);
}
