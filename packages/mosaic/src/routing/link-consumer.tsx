'use client';

import { logger } from '@clerk/shared/logger';
import { Suspense, useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

import { normalizeBase } from './base-path';
import type { SegmentParts } from './location';
import type { OwnerCounts, OwnerRegistryActions } from './owner-registry';
import { useHeldLink, useOwnerRegistry } from './owner-registry';
import { useRoutingConfig } from './router-adapter';
import type { KeyPrefixes, SegmentCodec } from './url-location';
import { createSegmentCodec, isUnder, linkTo, readLegacyFragment, urlOf, withoutLinkTo } from './url-location';
import { decodeParts, encodeParts, LINK_PREFIX, readLinks, withoutLinks } from './url-params';
import type { RoutingMode } from './use-mosaic-location';
import { navigateTo, useAdapterRead, useHostPathname, writeStart } from './use-mosaic-location';
import type { HostUrl } from './window-location';
import { readNothing, subscribeToNothing, useWindowUrl } from './window-location';

export interface LinkConsumerProps {
  owners: OwnerCounts;
  actions: OwnerRegistryActions;
}

interface UrlLink {
  base: string;
  parts: SegmentParts;
}

type Links = Map<string, SegmentParts>;

interface Waiting {
  on: string | undefined;
  heading: string | undefined;
  // The query string and the fragment as last read, so a host that never applies the replace does
  // not have the same link opened twice.
  search: string | undefined;
  fragment: string | undefined;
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

const isModal = (owners: OwnerCounts, base: string) => (owners.get(normalizeBase(base))?.modal ?? 0) > 0;

// The route clerk-js puts in the fragment for the legacy components, `/sign-up#/continue?…`, is a
// link too. It names no base, so it is for every owner whose base the page's pathname is under. A
// modal host's base is no page's, so a base with a modal host on it takes none. `#/` is also where
// a host's hash router keeps its route, so on any other page the fragment is the host's.
const takesFragment = (owners: OwnerCounts, base: string, pathname: string) =>
  !isModal(owners, base) && isUnder(pathname, base);

function withSegment(url: HostUrl, { base, parts }: UrlLink, codec: SegmentCodec): HostUrl {
  if (codec.field === 'pathname' && codec.read(url.pathname) === undefined) {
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
  pathname: string | undefined;
  prefixes: KeyPrefixes;
  linkPrefixes: ReadonlyArray<string>;
  actions: OwnerRegistryActions;
}

// The links that arrived in the query string move into `links` and out of the URL.
function takeNamed(waiting: Waiting, links: Links, url: HostUrl, linkPrefixes: ReadonlyArray<string>): HostUrl {
  if (url.search === waiting.search) {
    return url;
  }
  waiting.search = url.search;
  readLinks(url.search, linkPrefixes).forEach((parts, base) => links.set(base, parts));
  const search = withoutLinks(url.search, linkPrefixes);
  return search === url.search ? url : { ...url, search };
}

// A legacy fragment stays in the URL until an owner that takes it is on the page. Its route is then
// a link for each of them, its params move into the query string, and the fragment leaves the URL,
// all in the same write. A link that names the base wins over the fragment's route, and a link among
// the fragment's params is dropped.
function takeFragment(
  waiting: Waiting,
  links: Links,
  url: HostUrl,
  owners: OwnerCounts,
  modes: ReadonlyMap<string, RoutingMode>,
  linkPrefixes: ReadonlyArray<string>,
): HostUrl {
  const fragment = readLegacyFragment(url);
  if (fragment === undefined) {
    waiting.fragment = undefined;
    return url;
  }
  const takers = [...modes.keys()].filter(base => takesFragment(owners, base, url.pathname));
  if (url.hash === waiting.fragment || takers.length === 0) {
    return url;
  }
  waiting.fragment = url.hash;
  if (takers.length > 1) {
    logger.warnOnce(
      `[Clerk] The route in "#${url.hash}" was opened by more than one component, because the page's pathname is under the "path" of each: ${takers.map(base => `"${base || '/'}"`).join(', ')}. Give only the component it is for a "path" that the page's pathname is under.`,
    );
  }
  if (fragment.parts.length > 0) {
    takers.filter(base => !links.has(base)).forEach(base => links.set(base, fragment.parts));
  }
  return { ...url, search: withoutLinks(fragment.search, linkPrefixes), hash: '' };
}

// One pass over the URL a write starts from. Named links leave the URL, and a legacy fragment
// leaves it once an owner takes it. The links whose base has an owner are applied in that owner's
// mode, and the rest are held in the registry. Held links are for the page they arrived on, or the
// page a path-mode link is heading to, so they are dropped when the host is on any other. The same
// object comes back when there is nothing to write.
function consume(
  state: { current: Waiting },
  { pathname, prefixes, linkPrefixes, actions }: Consumption,
  from: HostUrl,
): HostUrl {
  const isHeadingHere = pathname !== undefined && pathname === state.current.heading;
  const keepsHeldLinks = pathname === state.current.on || isHeadingHere;
  const links: Links = new Map(keepsHeldLinks ? actions.heldLinks() : []);
  if (pathname !== state.current.on) {
    state.current = { ...state.current, on: pathname, heading: undefined };
  }
  const waiting = state.current;
  const owners = actions.owners();
  const modes = modeByBase(owners);
  const withoutNamed = takeNamed(waiting, links, from, linkPrefixes);
  let url = takeFragment(waiting, links, withoutNamed, owners, modes, linkPrefixes);
  for (const link of takeOwned(links, modes)) {
    if (link.mode === 'virtual') {
      actions.write(link.base, link.parts);
    } else {
      url = withSegment(url, link, createSegmentCodec(link.mode, link.base, prefixes));
    }
  }
  actions.holdLinks(links);
  if (url.pathname !== from.pathname) {
    waiting.heading = url.pathname;
  }
  return url;
}

function ConsumeLinks({ owners, actions }: LinkConsumerProps) {
  const { reads, replace, readUrl, queryPrefix, hashPrefix, linkPrefix } = useRoutingConfig();
  const fromWindow = useWindowUrl(true);
  const search = useAdapterRead(reads.useSearchParams, '?') ?? fromWindow?.search;
  const hash = useAdapterRead(reads.useHash, '#') ?? fromWindow?.hash;
  const pathname = useHostPathname('virtual');
  const waiting = useRef<Waiting>({
    on: undefined,
    heading: undefined,
    search: undefined,
    fragment: undefined,
  });

  // The reads above say when to look. The links are read where the write starts, when it lands, so
  // a link an owner replaced with a navigation of its own in this commit is not put back over it.
  useEffect(() => {
    let live = true;
    // Wait until every effect of this commit has run. Owners mounted in it count themselves in from
    // their own effects, so by then the page's owners are all known and a link that arrived with the
    // page is removed and applied in one write; two writes in a row could have the second start from
    // an address bar a router has not updated yet and bring the param back. A parent may also patch
    // `history` from its effects, which the write has to go through.
    queueMicrotask(() => {
      if (!live) {
        return;
      }
      const consumption = {
        pathname,
        prefixes: { query: queryPrefix, hash: hashPrefix },
        linkPrefixes: [LINK_PREFIX, linkPrefix],
        actions,
      };
      navigateTo(
        from => {
          const url = consume(waiting, consumption, from);
          return url === from ? undefined : urlOf(url);
        },
        true,
        replace,
        readUrl,
      );
    });
    return () => {
      live = false;
    };
  }, [search, hash, pathname, owners, queryPrefix, hashPrefix, linkPrefix, actions, replace, readUrl]);

  return null;
}

// The link the page has for a base, for the base's location to render from: one still in the URL,
// read where a write starts, or one the consumer holds. A component does not wait for the
// consumer's write to be on its linked page, its location renders from this until then. There is
// no link on the server or while hydrating, so a server-rendered page shows the component's own
// page and corrects once after. `on` is the pathname a location that renders from one is at: the
// address bar's link is not for it while the host router has yet to render the address bar's page.
// The URL's link is read as text and decoded after, so the parts stay the same array for as long as
// the link does.
export function useLink(base: string, on?: string): SegmentParts | undefined {
  const { replace, readUrl, linkPrefix } = useRoutingConfig();
  const { owners } = useOwnerRegistry();
  const held = useHeldLink(base);
  const inUrl = useSyncExternalStore(
    subscribeToNothing,
    () => {
      const url = writeStart(replace, readUrl);
      const isOnAnotherPage = on !== undefined && on !== url?.pathname;
      if (url === undefined || isOnAnotherPage) {
        return undefined;
      }
      const parts = linkTo(url, base, [LINK_PREFIX, linkPrefix], takesFragment(owners(), base, url.pathname));
      return parts && encodeParts(parts);
    },
    readNothing,
  );
  const fromUrl = useMemo(() => (inUrl === undefined ? undefined : decodeParts(inUrl)), [inUrl]);
  return fromUrl ?? held;
}

// The URL without the link to a base. It is what a write by the base's owner starts from, so the
// owner's navigation replaces its link, and where the owner reads the query as the link leaves it.
export function useWithoutLink(base: string): (url: HostUrl) => HostUrl {
  const { linkPrefix } = useRoutingConfig();
  const { owners } = useOwnerRegistry();
  return useCallback(
    url => withoutLinkTo(url, base, [LINK_PREFIX, linkPrefix], takesFragment(owners(), base, url.pathname)),
    [base, linkPrefix, owners],
  );
}
