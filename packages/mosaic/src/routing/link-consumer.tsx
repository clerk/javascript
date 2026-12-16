'use client';

import { Suspense, useEffect } from 'react';

import type { Owner, OwnerRegistryActions, Owners, Waiters } from './owner-registry';
import { useRoutingConfig } from './router-adapter';
import { DEFAULT_SLOT } from './slot';
import { createSegmentCodec, urlOf, withParts } from './url-location';
import {
  decodeHashPath,
  decodeValue,
  formatHash,
  readHash,
  readPair,
  slotNames,
  splitHashPairs,
  withPairs,
  writePair,
} from './url-params';
import { currentUrl, navigateTo, useAdapterRead, useHostPathname } from './use-mosaic-location';
import type { HostUrl } from './window-location';
import { afterParkedWrites, useWindowUrl } from './window-location';

export interface LinkConsumerProps {
  owners: Owners;
  waiters: Waiters;
  actions: OwnerRegistryActions;
}

/**
 * Renders nothing. It hands the routes in the hash to the components on the page that own them.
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
 * A route stays in the hash until its owner shows up, since a hash may be the host's, so a component
 * that mounts after the page loaded still gets it.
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

function ConsumeLinks({ owners, waiters, actions }: LinkConsumerProps) {
  const { reads, replace, readUrl, queryParam } = useRoutingConfig();
  const fromWindow = useWindowUrl(true);
  const hashFromAdapter = useAdapterRead(reads.useHash, '#');
  const hash = fromWindow === undefined ? undefined : (hashFromAdapter ?? fromWindow.hash);
  const pathname = useHostPathname('virtual');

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
      const moved: { to?: HostUrl } = {};
      if (readHash(hash) !== undefined) {
        navigateTo(
          from => {
            const url = absorb(from, actions, queryParam);
            if (url === from) {
              return undefined;
            }
            moved.to = url;
            return urlOf(url);
          },
          true,
          replace,
          readUrl,
        );
      }
      afterParkedWrites(() => {
        if (moved.to !== undefined && currentUrl(readUrl)?.hash !== moved.to.hash) {
          return;
        }
        for (const waiter of actions.waiters()) {
          waiter.onHandedOver();
        }
      });
    });
    return () => {
      live = false;
    };
  }, [hash, pathname, owners, waiters, actions, queryParam, replace, readUrl]);

  return null;
}

function defaultOwner(owners: Owners, pathname: string, queryParam: string): Owner | undefined {
  let found: Owner | undefined;
  for (const owner of owners) {
    if (owner.slot !== DEFAULT_SLOT || owner.modal) {
      continue;
    }
    if (owner.mode !== 'path') {
      return owner;
    }
    const routesHere = createSegmentCodec({ ...owner, mode: 'path', key: undefined }, queryParam).read(pathname);
    if (routesHere !== undefined && (found === undefined || owner.base.length > found.base.length)) {
      found = owner;
    }
  }
  return found;
}

function moveDefaultRoute(url: HostUrl, owner: Owner, path: string, actions: OwnerRegistryActions, queryParam: string) {
  const parts = decodeHashPath(path);
  if (owner.mode === 'virtual') {
    actions.write(DEFAULT_SLOT, parts);
    return { url, moved: true };
  }
  if (owner.mode === 'hash') {
    return { url, moved: false };
  }
  const written = withParts(createSegmentCodec({ ...owner, mode: owner.mode, key: undefined }, queryParam), url, parts);
  return written === undefined ? { url, moved: false } : { url: written, moved: true };
}

function takeVirtualRoutes(pairs: string, owners: Owners, actions: OwnerRegistryActions): string {
  const virtualSlots = new Set(owners.filter(owner => owner.mode === 'virtual').map(owner => owner.slot));
  let left = pairs;
  for (const name of new Set(slotNames(pairs))) {
    const value = readPair(left, name);
    const parts = value === undefined ? undefined : decodeValue(value);
    if (name !== DEFAULT_SLOT && virtualSlots.has(name) && parts !== undefined) {
      actions.write(name, parts);
      left = writePair(left, name, undefined);
    }
  }
  return left;
}

function absorb(from: HostUrl, actions: OwnerRegistryActions, queryParam: string): HostUrl {
  const hashSlots = readHash(from.hash);
  if (hashSlots === undefined) {
    return from;
  }
  const owners = actions.owners();
  const owner = hashSlots.path === undefined ? undefined : defaultOwner(owners, from.pathname, queryParam);
  let url = from;
  let path = hashSlots.path;
  let pairs = hashSlots.pairs;

  if (path !== undefined && owner !== undefined) {
    const result = moveDefaultRoute(url, owner, path, actions, queryParam);
    url = result.url;
    path = result.moved ? undefined : path;
    const { flow, kept } = splitHashPairs(pairs);
    if (flow !== '' && (result.moved || owner.mode === 'hash')) {
      url = { ...url, search: withPairs(url.search, flow) };
      pairs = kept;
    }
  }

  if (path === '/' && actions.waiters().length > 0) {
    const { flow, kept } = splitHashPairs(pairs);
    if (flow !== '') {
      url = { ...url, search: withPairs(url.search, flow) };
      path = undefined;
      pairs = kept;
    }
  }

  pairs = takeVirtualRoutes(pairs, owners, actions);
  const changed = url !== from || path !== hashSlots.path || pairs !== hashSlots.pairs;
  return changed ? { ...url, hash: formatHash({ path, pairs }) } : from;
}
