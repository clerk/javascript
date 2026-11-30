'use client';

import { logger } from '@clerk/shared/logger';
import { Suspense, useEffect, useRef } from 'react';

import { normalizeBase } from './base-path';
import type { SegmentParts } from './location';
import type { OwnerCounts, OwnerRegistryActions } from './owner-registry';
import { useRoutingConfig } from './router-adapter';
import type { KeyPrefixes, UrlRoutingMode } from './url-location';
import { createSegmentCodec, urlOf } from './url-location';
import { linkKey, readLinks, withoutLinks } from './url-params';
import type { RoutingMode } from './use-mosaic-location';
import { navigateTo, useAdapterRead, useHostPathname } from './use-mosaic-location';
import type { HostUrl } from './window-location';
import { useWindowUrl } from './window-location';

export interface LinkConsumerProps {
  owners: OwnerCounts;
  modalBases: ReadonlyArray<string>;
  actions: OwnerRegistryActions;
}

interface UrlLink {
  base: string;
  parts: SegmentParts;
  mode: UrlRoutingMode;
}

interface Waiting {
  links: Map<string, SegmentParts>;
  on: string | undefined;
  heading: string | undefined;
}

/**
 * Renders nothing. It reads links from the query string (`?__clerk_link.user=security`,
 * `?__clerk_link.modal.user=account`), removes them from the URL right away, and holds each one
 * until a component that owns its base is on the page. It then writes the link to that component
 * in whatever routing mode the component uses: the state for virtual mode, the URL for the others.
 * The common scenario is a return-url for a virtual mode component. A link whose component never
 * shows up on that page is dropped when the pathname changes.
 *
 * It is a component rather than a hook so that reading the search params can suspend on its own.
 * Frameworks like Next need a Suspense boundary around that read on statically rendered pages, and
 * this one renders inside its own, so users don't have to add one and no UI waits on it. It is
 * rendered once per provider rather than once per component, so a page has one search read and one
 * boundary.
 */
export function LinkConsumer(props: LinkConsumerProps) {
  return (
    <Suspense fallback={null}>
      <ConsumeLinks {...props} />
    </Suspense>
  );
}

const MODES: ReadonlyArray<RoutingMode> = ['virtual', 'path', 'hash', 'query'];

function modeByBase(
  owners: OwnerCounts,
  modalBases: ReadonlyArray<string>,
  modals: RoutingMode,
): ReadonlyMap<string, RoutingMode> {
  const modes = new Map<string, RoutingMode>();
  for (const [base, counts] of owners) {
    const mode = MODES.find(mode => (counts[mode] ?? 0) > 0);
    if (mode !== undefined) {
      modes.set(normalizeBase(base), mode);
    }
  }
  for (const base of modalBases) {
    modes.set(normalizeBase(base), modals);
  }
  return modes;
}

function withSegment(url: HostUrl, { base, parts, mode }: UrlLink, prefixes: KeyPrefixes): HostUrl {
  const codec = createSegmentCodec(mode, base, prefixes);
  if (mode === 'path' && codec.read(url.pathname) === undefined) {
    logger.warnOnce(
      `[Clerk] The link "${linkKey(base)}" was dropped: its component routes under "${base}" in the pathname, and the page is not under it.`,
    );
    return url;
  }
  const refused = codec.refuse?.(parts);
  if (refused !== undefined) {
    logger.warnOnce(refused);
    return url;
  }
  return { ...url, [codec.field]: codec.write(url[codec.field], codec.encode(parts)) };
}

function takeOwned(
  waiting: Map<string, SegmentParts>,
  modes: ReadonlyMap<string, RoutingMode>,
): Array<{ base: string; parts: SegmentParts; mode: RoutingMode }> {
  const owned = [];
  for (const [base, parts] of waiting) {
    const mode = modes.get(base);
    if (mode !== undefined) {
      waiting.delete(base);
      owned.push({ base, parts, mode });
    }
  }
  return owned;
}

interface Consumption {
  search: string | undefined;
  pathname: string | undefined;
  modalBases: ReadonlyArray<string>;
  modals: RoutingMode;
  prefixes: KeyPrefixes;
  actions: OwnerRegistryActions;
  replace: ((url: string) => void) | undefined;
  readUrl: Parameters<typeof navigateTo>[3];
}

function arrive(waiting: { current: Waiting }, read: { current: string | undefined }, search: string | undefined) {
  if (search === undefined || search === read.current) {
    return false;
  }
  read.current = search;
  let arrived = false;
  for (const [base, parts] of readLinks(search)) {
    waiting.current.links.set(base, parts);
    arrived = true;
  }
  return arrived;
}

function consume(
  waiting: { current: Waiting },
  read: { current: string | undefined },
  { search, pathname, modalBases, modals, prefixes, actions, replace, readUrl }: Consumption,
) {
  if (pathname !== waiting.current.on) {
    waiting.current =
      pathname !== undefined && pathname === waiting.current.heading
        ? { ...waiting.current, on: pathname, heading: undefined }
        : { links: new Map(), on: pathname, heading: undefined };
  }
  const arrived = arrive(waiting, read, search);
  const modes = modeByBase(actions.owners(), modalBases, modals);
  const urlLinks: UrlLink[] = [];
  for (const link of takeOwned(waiting.current.links, modes)) {
    if (link.mode === 'virtual') {
      actions.write(link.base, link.parts);
    } else {
      urlLinks.push({ base: link.base, parts: link.parts, mode: link.mode });
    }
  }
  if (!arrived && urlLinks.length === 0) {
    return;
  }
  navigateTo(
    from => {
      const stripped = arrived ? { ...from, search: withoutLinks(from.search) } : from;
      const url = urlLinks.reduce((url, link) => withSegment(url, link, prefixes), stripped);
      if (url.pathname !== from.pathname) {
        waiting.current.heading = url.pathname;
      }
      return url === from ? undefined : urlOf(url);
    },
    true,
    replace,
    readUrl,
  );
}

function ConsumeLinks({ owners, modalBases, actions }: LinkConsumerProps) {
  const { reads, replace, readUrl, queryPrefix, hashPrefix, modals = 'virtual' } = useRoutingConfig();
  const fromAdapter = useAdapterRead(reads.useSearchParams, '?');
  const fromWindow = useWindowUrl(true)?.search;
  const search = fromAdapter ?? fromWindow;
  const pathname = useHostPathname('virtual');
  const waiting = useRef<Waiting>({ links: new Map(), on: undefined, heading: undefined });
  const read = useRef<string | undefined>(undefined);

  useEffect(() => {
    let live = true;
    // Wait until every effect of this commit has run. Owners mounted in it count themselves in from
    // their own effects, so by then the page's owners are all known and a link that arrived with the
    // page is removed and applied in one write; two writes in a row could have the second start from
    // an address bar a router has not updated yet and bring the param back. A parent may also patch
    // `history` from its effects, which the write has to go through.
    queueMicrotask(() => {
      if (live) {
        consume(waiting, read, {
          search,
          pathname,
          modalBases,
          modals,
          prefixes: { query: queryPrefix, hash: hashPrefix },
          actions,
          replace,
          readUrl,
        });
      }
    });
    return () => {
      live = false;
    };
  }, [search, pathname, owners, modalBases, modals, queryPrefix, hashPrefix, actions, replace, readUrl]);

  return null;
}
