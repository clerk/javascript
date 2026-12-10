'use client';

import { Suspense, useEffect } from 'react';

import type { Owner, OwnerRegistryActions, Owners } from './owner-registry';
import { useRoutingConfig } from './router-adapter';
import { DEFAULT_SLOT } from './slot';
import { createSegmentCodec, urlOf } from './url-location';
import {
  decodeValue,
  formatHash,
  readHash,
  readPair,
  slotNames,
  splitHashPairs,
  withPairs,
  writePair,
} from './url-params';
import { navigateTo, useAdapterRead, useHostPathname } from './use-mosaic-location';
import type { HostUrl } from './window-location';
import { useWindowUrl } from './window-location';

export interface LinkConsumerProps {
  owners: Owners;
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
 * param of the same name.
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

function ConsumeLinks({ owners, actions }: LinkConsumerProps) {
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
      if (live && hash !== undefined && readHash(hash) !== undefined) {
        navigateTo(
          from => {
            const url = absorb(from, actions, queryParam);
            return url === from ? undefined : urlOf(url);
          },
          true,
          replace,
          readUrl,
        );
      }
    });
    return () => {
      live = false;
    };
  }, [hash, pathname, owners, actions, queryParam, replace, readUrl]);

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

function absorb(from: HostUrl, actions: OwnerRegistryActions, queryParam: string): HostUrl {
  const hashSlots = readHash(from.hash);
  if (hashSlots === undefined) {
    return from;
  }
  const owners = actions.owners();
  const { flow, kept } = splitHashPairs(hashSlots.pairs);
  let url = from;
  let path = hashSlots.path;
  let pairs = hashSlots.pairs;
  let changed = false;

  const owner = path === undefined ? undefined : defaultOwner(owners, from.pathname, queryParam);
  if (path !== undefined && owner !== undefined) {
    const parts = decodeValue(path) ?? [];
    if (owner.mode === 'path' || owner.mode === 'query') {
      const codec = createSegmentCodec({ ...owner, mode: owner.mode, key: undefined }, queryParam);
      url = { ...url, [codec.field]: codec.write(url[codec.field], codec.encode(parts)) };
      path = undefined;
    } else if (owner.mode === 'virtual') {
      actions.write(DEFAULT_SLOT, parts);
      path = undefined;
    }
    url = { ...url, search: withPairs(url.search, flow) };
    pairs = kept;
    changed = true;
  }

  const virtualSlots = new Set(owners.filter(other => other.mode === 'virtual').map(other => other.slot));
  for (const name of slotNames(pairs)) {
    if (name !== DEFAULT_SLOT && virtualSlots.has(name)) {
      const value = readPair(pairs, name);
      actions.write(name, (value === undefined ? undefined : decodeValue(value)) ?? []);
      pairs = writePair(pairs, name, undefined);
      changed = true;
    }
  }

  return changed ? { ...url, hash: formatHash({ path, pairs }) } : from;
}
