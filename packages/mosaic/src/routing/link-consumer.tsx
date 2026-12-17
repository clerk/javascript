'use client';

import { Suspense, useEffect, useRef } from 'react';

import type { SegmentParts } from './location';
import type { Owner, OwnerRegistryActions, Owners, UrlUsers, VirtualWrite } from './owner-registry';
import { useRoutingConfig } from './router-adapter';
import { DEFAULT_SLOT, virtualId, virtualIdsOf } from './slot';
import { createSegmentCodec, urlOf, withParts } from './url-location';
import {
  decodeHashPath,
  decodeValue,
  formatHash,
  readHash,
  readRoute,
  splitHashPairs,
  withPairs,
  writePair,
} from './url-params';
import { currentUrl, navigateTo, useAdapterRead, useHostPathname } from './use-mosaic-location';
import type { HostUrl } from './window-location';
import { afterParkedWrites, useWindowUrl } from './window-location';

export interface LinkConsumerProps {
  owners: Owners;
  urlUsers: UrlUsers;
  actions: OwnerRegistryActions;
}

/**
 * Renders nothing. It hands the routes in the hash to the components on the page that own them.
 *
 * This complexity exists so we can keep using the existing hash-links clerk-js is building, but
 * not worry about that format after the links have been consumed and converted into the new routing.
 *
 * The hash is where a component is addressed from outside: Clerk's URL builders and `ui`'s
 * components write `#/continue?redirect_url=…`, which addresses whichever component holds the page's
 * default slot, and a return for a virtual-mode component carries its route there too, as
 * `#/security` or, for one with a `routingKey`, `#billing=/plans`. Once the owner of such a slot is on
 * the page, the route moves to where that owner keeps it, in one replace: under its base in path
 * routing, into its query param in query routing, and into its virtual state in virtual routing,
 * leaving the hash. A hash-mode owner reads it where it is. The hash's other params, such as
 * `redirect_url`, move into the query string with the default slot's route, where they win over a
 * param of the same name. They belong to the page, not to a component: without a route, as in
 * `#/?email_address=…`, they move when any component that waits for the URL is on the page.
 *
 * Once the URL has changed it tells the components that wait for it, which render no route before then.
 *
 * A hash may be the host's, so a virtual or query-mode component only takes a route it has, and one
 * that is still loading its pages is asked again when it knows them. A path-mode component takes any:
 * the page is its own. A route nobody takes stays in the hash, so a component that mounts after the
 * page loaded still gets it.
 *
 * It reads the URL inside its own Suspense boundary, so an adapter read that suspends holds up
 * nothing else on the page.
 */
export function LinkConsumer(props: LinkConsumerProps) {
  return (
    <Suspense fallback={null}>
      <ConsumeLinks {...props} />
    </Suspense>
  );
}

interface PendingMove {
  places: Set<string>;
  to: HostUrl;
  taken: Set<string>;
}

function placeOf({ pathname, hash }: HostUrl): string {
  return urlOf({ pathname, search: '', hash });
}

function ConsumeLinks({ owners, urlUsers, actions }: LinkConsumerProps) {
  const { reads, replace, readUrl, queryParam } = useRoutingConfig();
  const fromWindow = useWindowUrl(true);
  const hashFromAdapter = useAdapterRead(reads.useHash, '#');
  const hash = fromWindow === undefined ? undefined : (hashFromAdapter ?? fromWindow.hash);
  const pathname = useHostPathname('virtual');
  const pending = useRef<PendingMove | undefined>(undefined);

  useEffect(() => {
    let live = true;
    // Wait until every effect of this commit has run. Owners mounted in it count themselves in from
    // their own effects, so by then the page's owners are all known and a route that arrived with the
    // page is moved in one write. A parent may also patch `history` from its effects, which the write
    // has to go through.
    queueMicrotask(() => {
      if (!live || hash === undefined) {
        return;
      }
      if (readHash(hash) === undefined) {
        pending.current = undefined;
      } else {
        navigateTo(
          from => {
            const same = pending.current?.places.has(placeOf(from)) ? pending.current : undefined;
            const owned = virtualIdsOf(actions.owners());
            const taken = new Set([...(same?.taken ?? [])].filter(id => owned.has(id)));
            const url = absorb(from, actions, queryParam, taken);
            if (url === from) {
              pending.current = same && { ...same, taken };
              return undefined;
            }
            pending.current = {
              places: new Set([...(same?.places ?? []), placeOf(from), placeOf(url)]),
              to: url,
              taken,
            };
            return same !== undefined && urlOf(same.to) === urlOf(url) ? undefined : urlOf(url);
          },
          true,
          replace,
          readUrl,
        );
      }
      afterParkedWrites(() => {
        if (pending.current !== undefined && currentUrl(readUrl)?.hash !== pending.current.to.hash) {
          return;
        }
        pending.current = undefined;
        for (const user of actions.urlUsers()) {
          if (user.settled) {
            user.onHandedOver();
          }
        }
      });
    });
    return () => {
      live = false;
    };
  }, [hash, pathname, owners, urlUsers, actions, queryParam, replace, readUrl]);

  return null;
}

function pathOwner(owners: Owners, pathname: string, queryParam: string): Owner | undefined {
  let found: Owner | undefined;
  for (const owner of owners) {
    if (owner.mode !== 'path' || owner.modal) {
      continue;
    }
    const routesHere = createSegmentCodec({ ...owner, mode: 'path', key: undefined }, queryParam).read(pathname);
    if (routesHere !== undefined && (found === undefined || owner.base.length > found.base.length)) {
      found = owner;
    }
  }
  return found;
}

function defaultOwner(owners: Owners, pathname: string, parts: SegmentParts, queryParam: string): Owner | undefined {
  const candidates = owners.filter(owner => owner.slot === DEFAULT_SLOT && !owner.modal);
  const inUrl = pathOwner(candidates, pathname, queryParam) ?? candidates.find(owner => owner.mode === 'hash');
  if (inUrl !== undefined || parts.length === 0) {
    return inUrl;
  }
  return candidates.find(owner => owner.mode !== 'path' && owner.hasRoute?.(parts));
}

function moveDefaultRoute(url: HostUrl, owner: Owner, parts: SegmentParts, write: VirtualWrite, queryParam: string) {
  if (owner.mode === 'virtual') {
    write(virtualId(DEFAULT_SLOT, owner.name), parts);
    return { url, moved: true };
  }
  if (owner.mode === 'hash') {
    return { url, moved: false };
  }
  const written = withParts(createSegmentCodec({ ...owner, mode: owner.mode, key: undefined }, queryParam), url, parts);
  return written === undefined ? { url, moved: false } : { url: written, moved: true };
}

function takeVirtualRoutes(pairs: string, owners: Owners, write: VirtualWrite): string {
  let left = pairs;
  for (const { mode, slot } of owners) {
    const value = mode === 'virtual' && slot !== DEFAULT_SLOT ? readRoute(left, slot) : undefined;
    if (value !== undefined) {
      write(slot, decodeValue(value));
      left = writePair(left, slot, undefined);
    }
  }
  return left;
}

function absorb(from: HostUrl, actions: OwnerRegistryActions, queryParam: string, taken: Set<string>): HostUrl {
  const hashSlots = readHash(from.hash);
  if (hashSlots === undefined) {
    return from;
  }
  const write: VirtualWrite = (id, parts) => {
    if (!taken.has(id)) {
      taken.add(id);
      actions.write(id, parts);
    }
  };
  const owners = actions.owners();
  const { path } = hashSlots;
  const parts = path === undefined ? undefined : decodeHashPath(path);
  const owner = parts === undefined ? undefined : defaultOwner(owners, from.pathname, parts, queryParam);
  const { url, moved } =
    parts === undefined || owner === undefined
      ? { url: from, moved: false }
      : moveDefaultRoute(from, owner, parts, write, queryParam);
  const staysInHash = owner?.mode === 'hash';
  const isBare = path !== undefined && /^\/+$/.test(path) && actions.urlUsers().length > 0;
  const { flow, kept } = splitHashPairs(hashSlots.pairs);
  const takesParams = flow !== '' && (moved || staysInHash || isBare);

  const pairs = takeVirtualRoutes(takesParams ? kept : hashSlots.pairs, owners, write);
  if (!moved && !takesParams && pairs === hashSlots.pairs) {
    return from;
  }
  return {
    ...url,
    search: takesParams ? withPairs(url.search, flow) : url.search,
    hash: formatHash({ path: moved || (takesParams && !staysInHash) ? undefined : path, pairs }),
  };
}
