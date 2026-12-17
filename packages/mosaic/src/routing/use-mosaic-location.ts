import { logger } from '@clerk/shared/logger';
import { useContext, useMemo, useState } from 'react';

import type { MosaicLocation } from './location';
import { useOwnerRegistry } from './owner-registry';
import type { AdapterRead, AdapterReads, RouterAdapter } from './router-adapter';
import { useRoutingConfig } from './router-adapter';
import type { RoutingMode, Slot, SlotOptions } from './slot';
import { ModalSlotContext, resolveSlot, slotId } from './slot';
import type { UrlRoutingMode } from './url-location';
import { createSegmentCodec, urlWith, urlWithout } from './url-location';
import { encodeParts } from './url-params';
import { createVirtualLocation } from './virtual-location';
import type { HostUrl } from './window-location';
import { isSameOrigin, notifyWindowUrl, readWindowUrl, useWindowUrl, writeWindowUrl } from './window-location';

export type { RoutingMode };

export type MosaicLocationOptions = SlotOptions;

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

export function currentUrl(readUrl: ReadUrl): HostUrl | undefined {
  return readUrl === undefined ? readWindowUrl() : hostUrlOf(readUrl());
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
  const from = currentUrl(readUrl);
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

function useVirtualModeLocation(slot: Slot): MosaicLocation {
  const actions = useOwnerRegistry();
  return useMemo(() => createVirtualLocation(slot, actions), [slot, actions]);
}

export function useSlot(options: SlotOptions): Slot {
  const { queryParam } = useRoutingConfig();
  const modalSlot = useContext(ModalSlotContext);
  const inModal = options.modal ?? (modalSlot !== undefined && modalSlot === options.routingKey);
  const resolved = resolveSlot({ ...options, modal: inModal }, queryParam);
  const { mode, base, key, modal, name } = resolved;
  return useMemo(() => ({ mode, base, key, modal, name }), [mode, base, key, modal, name]);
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

function useUrlModeWriter(mode: UrlRoutingMode, slot: Slot) {
  const { push, replace, readUrl, queryParam } = useRoutingConfig();
  const codec = useMemo(() => createSegmentCodec({ ...slot, mode }, queryParam), [mode, slot, queryParam]);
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
function useUrlModeLocation(mode: UrlRoutingMode, slot: Slot): MosaicLocation {
  const { reads, readUrl } = useRoutingConfig();
  const { own } = useOwnerRegistry();
  const fromWindow = useWindowUrl(true);
  const { codec, write, clear } = useUrlModeWriter(mode, slot);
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
  // built from the address bar, or from the adapter's `readUrl`. Owning counts the slot in with the
  // registry and nothing more, since the URL outlives a component by itself, and clearing
  // replaces, so closing a modal leaves no segment to go back to.
  return useMemo<MosaicLocation>(
    () => ({
      useSegmentParts: () => parts,
      hasRendered: () => {
        const url = currentUrl(readUrl);
        const landed = url === undefined ? undefined : codec.read(url[codec.field]);
        return landed === undefined || encodeParts(codec.decode(landed)) === encodeParts(parts ?? []);
      },
      write,
      clear,
      own: hasRoute =>
        own({
          slot: slotId(slot),
          mode,
          base: slot.base,
          modal: slot.modal,
          scope: true,
          name: slot.name,
          hasRoute,
        }),
    }),
    [parts, codec, readUrl, write, clear, own, mode, slot],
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
export function useMosaicLocation(options: MosaicLocationOptions): MosaicLocation {
  const mode = useFixedRoutingMode(options.routing);
  const slot = useSlot({ ...options, routing: mode });
  const [useLocation] = useState(() =>
    mode === 'virtual' ? useVirtualModeLocation : (slot: Slot) => useUrlModeLocation(mode, slot),
  );
  return useLocation(slot);
}

// Reads nothing, so it never suspends and needs no Suspense boundary.
export function useMosaicLocationWriter(options: MosaicLocationOptions): MosaicLocationWriter {
  const mode = useFixedRoutingMode(options.routing);
  const slot = useSlot({ ...options, routing: mode });
  const [useWriter] = useState(() =>
    mode === 'virtual' ? useVirtualModeLocation : (slot: Slot) => useUrlModeWriter(mode, slot),
  );
  return useWriter(slot);
}
