import { useSafeLayoutEffect } from '@clerk/shared/react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useOwnerRegistry } from './owner-registry';
import { useRoutingConfig } from './router-adapter';
import type { RouteTable } from './routes';
import { holdsParams } from './url-params';
import { currentUrl, useAdapterRead } from './use-mosaic-location';
import { useWindowUrl } from './window-location';

const GIVE_UP_AFTER_MS = 1000;

const always = () => true;
const never = () => false;

export interface UrlWaitOptions {
  holdsRoute?: (hash: string) => boolean;
  hasRendered?: () => boolean;
  knowsRoutes?: boolean;
  table?: RouteTable;
}

export function useUrlWait({
  holdsRoute = never,
  hasRendered = always,
  knowsRoutes = true,
  table,
}: UrlWaitOptions = {}): boolean {
  const { addUrlUser, markReady } = useOwnerRegistry();
  const { readUrl } = useRoutingConfig();
  const [ready, setReady] = useState(false);
  const [handedOver, setHandedOver] = useState(false);
  const finish = useCallback(() => {
    markReady();
    setReady(true);
  }, [markReady]);

  // A layout effect, because Next changes the URL only after rendering the page, and reading it while
  // rendering would miss the link. Without a link for this component it is ready before the browser
  // paints. With one, it is ready once the link is handed over and the host has rendered the new URL.
  useSafeLayoutEffect(() => {
    const hash = currentUrl(readUrl)?.hash ?? '';
    if (handedOver ? hasRendered() : !holdsParams(hash) && !holdsRoute(hash)) {
      finish();
    }
  }, [handedOver, hasRendered, holdsRoute, readUrl, finish]);

  // `table` is a dependency so that a component whose routes change joins again, and is asked again
  // about a route that is still waiting in the hash.
  useEffect(() => {
    const leave = addUrlUser({ knowsRoutes, onHandedOver: () => setHandedOver(true) });
    const giveUp = knowsRoutes ? setTimeout(finish, GIVE_UP_AFTER_MS) : undefined;
    return () => {
      clearTimeout(giveUp);
      leave();
    };
  }, [addUrlUser, knowsRoutes, table, finish]);

  return ready;
}

export function useUrlReady(): boolean {
  return useUrlWait();
}

export function useSearchParams(): URLSearchParams {
  const { reads, readUrl } = useRoutingConfig();
  const { isReady } = useOwnerRegistry();
  const fromWindow = useWindowUrl();
  const fromAdapter = useAdapterRead(reads.useSearchParams, '?');
  const url = readUrl === undefined ? fromWindow : currentUrl(readUrl);
  const search = url?.search ?? fromAdapter ?? '';
  const params = useMemo(() => new URLSearchParams(search), [search]);
  if (process.env.NODE_ENV !== 'production' && !isReady()) {
    throw new Error(
      '[Clerk] useSearchParams was called before the URL was ready. Call it in a component rendered once useUrlReady() is true, or once useRouterScope() has a route.',
    );
  }
  return params;
}
