'use client';

import { logger } from '@clerk/shared/logger';
import { Suspense, useEffect, useMemo, useRef } from 'react';

import { normalizeBase } from './base-path';
import type { OwnerCounts, VirtualWrite } from './owner-registry';
import { useRoutingConfig } from './router-adapter';
import type { KeyPrefixes } from './url-location';
import { createSegmentCodec, urlOf } from './url-location';
import { decodeParts, paramKey, readParam, writeParam } from './url-params';
import type { RoutingMode } from './use-mosaic-location';
import { navigateTo, useAdapterRead } from './use-mosaic-location';
import type { HostUrl } from './window-location';
import { useWindowUrl } from './window-location';

export interface LinkConsumerProps {
  owners: OwnerCounts;
  modalBases: ReadonlyArray<string>;
  write: VirtualWrite;
}

interface Link {
  key: string;
  value: string;
  base: string;
  mode: Exclude<RoutingMode, 'query'>;
}

/**
 * Renders nothing. It reads links from the query string (`?.user=security`, `?.modal.user=account`)
 * and rewrites it to whatever the routing mode it should actually be, as defined by that base's
 * owner component. The common scenario is a return-url for a virtual mode component, where we set the state
 * and remove the query from the url, but it works for hash and path mode too and for those it writes
 * the correct url at the same time it removes the query param. It does nothing for query mode.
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

function modesByBase(
  owners: OwnerCounts,
  modalBases: ReadonlyArray<string>,
  modals: RoutingMode,
): ReadonlyMap<string, ReadonlySet<RoutingMode>> {
  const modes = new Map<string, Set<RoutingMode>>();
  const add = (base: string, mode: RoutingMode) => {
    const key = normalizeBase(base);
    modes.set(key, (modes.get(key) ?? new Set()).add(mode));
  };
  for (const [base, counts] of owners) {
    for (const mode of MODES) {
      if ((counts[mode] ?? 0) > 0) {
        add(base, mode);
      }
    }
  }
  for (const base of modalBases) {
    add(base, modals);
  }
  return modes;
}

function withLink(url: HostUrl, link: Link, prefixes: KeyPrefixes): HostUrl {
  const stripped = { ...url, search: writeParam(url.search, link.key, undefined) };
  if (link.mode === 'virtual') {
    return stripped;
  }
  const codec = createSegmentCodec(link.mode, link.base, prefixes);
  if (link.mode === 'path' && codec.read(url.pathname) === undefined) {
    logger.warnOnce(
      `[Clerk] The link "${link.key}" was left in the URL: its component routes under "${link.base}" in the pathname, and the page is not under it.`,
    );
    return url;
  }
  const parts = decodeParts(link.value);
  const refused = codec.refuse?.(parts);
  if (refused !== undefined) {
    logger.warnOnce(refused);
    return stripped;
  }
  return { ...stripped, [codec.field]: codec.write(stripped[codec.field], codec.encode(parts)) };
}

function linksIn(
  search: string,
  modes: ReadonlyMap<string, ReadonlySet<RoutingMode>>,
  queryPrefix: string,
  consumed: ReadonlyMap<string, string>,
): Link[] {
  const links: Link[] = [];
  for (const [base, owned] of modes) {
    const key = paramKey(queryPrefix, base);
    const value = key === '' ? undefined : readParam(search, key);
    if (value === undefined || consumed.get(key) === value) {
      continue;
    }
    if (owned.size > 1) {
      logger.warnOnce(
        `[Clerk] "${base}" is owned in more than one routing mode (${[...owned].join(', ')}), so the link "${key}" was left in the URL. Give each component its own path.`,
      );
      continue;
    }
    const [mode] = owned;
    if (mode !== undefined && mode !== 'query') {
      links.push({ key, value, base, mode });
    }
  }
  return links;
}

function ConsumeLinks({ owners, modalBases, write }: LinkConsumerProps) {
  const { reads, replace, readUrl, queryPrefix, hashPrefix, modals } = useRoutingConfig();
  const fromAdapter = useAdapterRead(reads.useSearchParams, '?');
  const fromWindow = useWindowUrl(true)?.search;
  const search = fromAdapter ?? fromWindow;
  const modes = useMemo(() => modesByBase(owners, modalBases, modals ?? 'virtual'), [owners, modalBases, modals]);
  const consumed = useRef(new Map<string, string>());

  useEffect(() => {
    if (search === undefined) {
      return;
    }
    for (const [key, value] of consumed.current) {
      if (readParam(search, key) !== value) {
        consumed.current.delete(key);
      }
    }
    const links = linksIn(search, modes, queryPrefix, consumed.current);
    if (links.length === 0) {
      return;
    }
    for (const link of links) {
      consumed.current.set(link.key, link.value);
      if (link.mode === 'virtual') {
        write(link.base, decodeParts(link.value));
      }
    }
    const prefixes = { query: queryPrefix, hash: hashPrefix };
    navigateTo(
      from => {
        const url = links.reduce((url, link) => withLink(url, link, prefixes), from);
        return url === from ? undefined : urlOf(url);
      },
      true,
      replace,
      readUrl,
    );
  }, [search, modes, write, queryPrefix, hashPrefix, replace, readUrl]);

  return null;
}
