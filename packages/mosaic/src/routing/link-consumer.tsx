'use client';

import { logger } from '@clerk/shared/logger';
import { Suspense, useEffect, useRef } from 'react';

import { normalizeBase } from './base-path';
import type { SegmentParts } from './location';
import type { OwnerCounts, OwnerRegistryActions } from './owner-registry';
import { useRoutingConfig } from './router-adapter';
import type { KeyPrefixes, UrlRoutingMode } from './url-location';
import { createSegmentCodec, urlOf } from './url-location';
import { LINK_PREFIX, readFragment, readLinks, withoutLinks, withParams } from './url-params';
import type { RoutingMode } from './use-mosaic-location';
import { navigateTo, useAdapterRead, useHostPathname } from './use-mosaic-location';
import type { HostUrl } from './window-location';
import { useWindowUrl } from './window-location';

export interface LinkConsumerProps {
  owners: OwnerCounts;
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
 * Renders nothing. It reads links from the query string, under the app's link prefix
 * (`?l.user=security`, `?l.modal.user=account`) or Clerk's own (`?__clerk_link.user=security`),
 * removes them from the URL right away, and holds each one until a component that owns its base is
 * on the page. It then writes the link to that component in whatever routing mode the component
 * uses: the state for virtual mode, the URL for the others. The common scenario is a return-url for
 * a virtual mode component. A link whose component never shows up on that page is dropped when the
 * pathname changes.
 *
 * It also reads the hash Clerk's URL builders and `ui`'s components write, `#/continue?redirect_url=…`,
 * which addresses whatever component owns the page. Once a path-mode component routes under the
 * pathname, it moves the hash's path under that component's base and the hash's params into the
 * query string, where they win over a param of the same name, in one replace. Unlike a link it stays
 * in the URL until then, since a hash may be the host's.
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

function modeByBase(owners: OwnerCounts): ReadonlyMap<string, RoutingMode> {
  const modes = new Map<string, RoutingMode>();
  for (const [base, counts] of owners) {
    const mode = MODES.find(mode => (counts[mode] ?? 0) > 0);
    if (mode !== undefined) {
      modes.set(normalizeBase(base), mode);
    }
  }
  return modes;
}

function withSegment(url: HostUrl, { base, parts, mode }: UrlLink, prefixes: KeyPrefixes): HostUrl {
  const codec = createSegmentCodec(mode, base, prefixes);
  if (mode === 'path' && codec.read(url.pathname) === undefined) {
    logger.warnOnce(
      `[Clerk] The link to "${base}" was dropped: its component routes under "${base}" in the pathname, and the page is not under it.`,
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

function pathOwnerOf(
  modes: ReadonlyMap<string, RoutingMode>,
  pathname: string | undefined,
  prefixes: KeyPrefixes,
): string | undefined {
  if (pathname === undefined) {
    return undefined;
  }
  let owner: string | undefined;
  for (const [base, mode] of modes) {
    const routesHere = mode === 'path' && createSegmentCodec('path', base, prefixes).read(pathname) !== undefined;
    if (routesHere && (owner === undefined || base.length > owner.length)) {
      owner = base;
    }
  }
  return owner;
}

function withFragment(url: HostUrl, modes: ReadonlyMap<string, RoutingMode>, prefixes: KeyPrefixes): HostUrl {
  const fragment = readFragment(url.hash);
  const base = fragment === undefined ? undefined : pathOwnerOf(modes, url.pathname, prefixes);
  if (fragment === undefined || base === undefined) {
    return url;
  }
  const moved = withSegment(url, { base, parts: fragment.parts, mode: 'path' }, prefixes);
  return moved === url ? url : { ...moved, search: withParams(moved.search, fragment.params), hash: '' };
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
  hash: string | undefined;
  pathname: string | undefined;
  prefixes: KeyPrefixes;
  linkPrefixes: ReadonlyArray<string>;
  actions: OwnerRegistryActions;
  replace: ((url: string) => void) | undefined;
  readUrl: Parameters<typeof navigateTo>[3];
}

function arrive(
  waiting: { current: Waiting },
  read: { current: string | undefined },
  search: string | undefined,
  linkPrefixes: ReadonlyArray<string>,
) {
  if (search === undefined || search === read.current) {
    return false;
  }
  read.current = search;
  let arrived = false;
  for (const [base, parts] of readLinks(search, linkPrefixes)) {
    waiting.current.links.set(base, parts);
    arrived = true;
  }
  return arrived;
}

function consume(
  waiting: { current: Waiting },
  read: { current: string | undefined },
  { search, hash, pathname, prefixes, linkPrefixes, actions, replace, readUrl }: Consumption,
) {
  if (pathname !== waiting.current.on) {
    waiting.current =
      pathname !== undefined && pathname === waiting.current.heading
        ? { ...waiting.current, on: pathname, heading: undefined }
        : { links: new Map(), on: pathname, heading: undefined };
  }
  const arrived = arrive(waiting, read, search, linkPrefixes);
  const modes = modeByBase(actions.owners());
  const urlLinks: UrlLink[] = [];
  for (const link of takeOwned(waiting.current.links, modes)) {
    if (link.mode === 'virtual') {
      actions.write(link.base, link.parts);
    } else {
      urlLinks.push({ base: link.base, parts: link.parts, mode: link.mode });
    }
  }
  const fragmentWaits =
    hash !== undefined && readFragment(hash) !== undefined && pathOwnerOf(modes, pathname, prefixes) !== undefined;
  if (!arrived && urlLinks.length === 0 && !fragmentWaits) {
    return;
  }
  navigateTo(
    from => {
      const stripped = arrived ? { ...from, search: withoutLinks(from.search, linkPrefixes) } : from;
      const merged = fragmentWaits ? withFragment(stripped, modes, prefixes) : stripped;
      const url = urlLinks.reduce((url, link) => withSegment(url, link, prefixes), merged);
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

function ConsumeLinks({ owners, actions }: LinkConsumerProps) {
  const { reads, replace, readUrl, queryPrefix, hashPrefix, linkPrefix } = useRoutingConfig();
  const fromAdapter = useAdapterRead(reads.useSearchParams, '?');
  const fromWindow = useWindowUrl(true);
  const search = fromAdapter ?? fromWindow?.search;
  const hashFromAdapter = useAdapterRead(reads.useHash, '#');
  const hash = fromWindow === undefined ? undefined : (hashFromAdapter ?? fromWindow.hash);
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
          hash,
          pathname,
          prefixes: { query: queryPrefix, hash: hashPrefix },
          linkPrefixes: [LINK_PREFIX, linkPrefix],
          actions,
          replace,
          readUrl,
        });
      }
    });
    return () => {
      live = false;
    };
  }, [search, hash, pathname, owners, queryPrefix, hashPrefix, linkPrefix, actions, replace, readUrl]);

  return null;
}
