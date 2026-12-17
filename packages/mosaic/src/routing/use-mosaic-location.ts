import { logger } from '@clerk/shared/logger';
import { useContext, useMemo, useState } from 'react';

import type { MosaicLocation } from './location';
import type { OwnerRegistryActions } from './owner-registry';
import { useOwnerRegistry } from './owner-registry';
import type { AdapterRead, AdapterReads, RouterAdapter, RoutingConfig } from './router-adapter';
import { useRoutingConfig } from './router-adapter';
import type { RoutingMode, Slot, SlotOptions } from './slot';
import { ModalSlotContext, resolveSlot } from './slot';
import type { UrlRoutingMode } from './url-location';
import { createSegmentCodec, urlWith, urlWithout } from './url-location';
import { encodeParts } from './url-params';
import { createVirtualLocation } from './virtual-location';
import type { HostUrl } from './window-location';
import { notifyWindowUrl, readWindowUrl, refusesOtherOrigin, useWindowUrl, writeWindowUrl } from './window-location';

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
  if (url === undefined || refusesOtherOrigin(url)) {
    return;
  }
  via(url);
  notifyWindowUrl();
}

export function useSlot(options: SlotOptions): Slot {
  const routing = useFixedRoutingMode(options.routing);
  const { queryParam } = useRoutingConfig();
  const modalSlot = useContext(ModalSlotContext);
  const inModal = options.modal ?? (modalSlot !== undefined && modalSlot === options.routingKey);
  const resolved = resolveSlot({ ...options, routing, modal: inModal }, queryParam);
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
  const fromWindow = useWindowUrl();
  const fromAdapter = useAdapterRead(reads.usePathname, '');
  const segmentFromAdapter = routing === 'virtual' || has[MODE_READS[routing]];
  return segmentFromAdapter ? (fromAdapter ?? fromWindow?.pathname) : fromWindow?.pathname;
}

// A segment kept in the page's URL. The location holds nothing of its own. A render reads the one
// field of the URL its mode owns, through the adapter when it has that hook so the route agrees with
// what the host has rendered, and from `window` otherwise. A write goes straight to the host as a
// full URL, with the other fields kept from the address bar, or from the adapter's `readUrl`. Owning
// only counts the slot in with the registry, since the URL outlives a component by itself, and
// clearing replaces, so closing a modal leaves no segment to go back to.
function createUrlLocation(
  slot: Slot,
  mode: UrlRoutingMode,
  { reads, push, replace, readUrl, queryParam }: RoutingConfig,
  { own }: OwnerRegistryActions,
): MosaicLocation {
  const codec = createSegmentCodec({ ...slot, mode }, queryParam);
  const { field } = codec;
  return {
    useSegmentParts: () => {
      const fromWindow = useWindowUrl();
      const fromAdapter = useAdapterRead(reads[ADAPTER_READS[field]], LEADING[field]);
      const value = field === 'hash' && fromWindow === undefined ? undefined : (fromAdapter ?? fromWindow?.[field]);
      const raw = value === undefined ? undefined : codec.read(value);
      return useMemo(() => (raw === undefined ? undefined : codec.decode(raw)), [raw]);
    },
    hasRendered: parts => {
      const url = currentUrl(readUrl);
      const landed = url === undefined ? undefined : codec.read(url[field]);
      return landed === undefined || encodeParts(codec.decode(landed)) === encodeParts(parts ?? []);
    },
    write: (next, { replace: shouldReplace = false } = {}) => {
      navigateTo(from => urlWith(codec, from, next), shouldReplace, shouldReplace ? replace : push, readUrl);
    },
    clear: () => {
      navigateTo(from => urlWithout(codec, from), true, replace, readUrl);
    },
    own: hasRoute => own({ ...slot, scope: true, hasRoute }),
  };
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

// The location reads nothing until `useSegmentParts` is called. In a URL mode that call reads the
// URL through the adapter, which may suspend, such as Next's `useSearchParams` on a static page, so
// the component that calls it may need a Suspense boundary above it. A caller that only writes
// never calls it.
export function useMosaicLocation(slot: Slot): MosaicLocation {
  const config = useRoutingConfig();
  const actions = useOwnerRegistry();
  return useMemo(
    () =>
      slot.mode === 'virtual'
        ? createVirtualLocation(slot, actions)
        : createUrlLocation(slot, slot.mode, config, actions),
    [slot, config, actions],
  );
}
