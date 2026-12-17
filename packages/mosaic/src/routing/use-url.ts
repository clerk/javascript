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
  settled?: boolean;
  table?: RouteTable;
}

export function useUrlWait({
  holdsRoute = never,
  hasRendered = always,
  settled = true,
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

  useSafeLayoutEffect(() => {
    const hash = currentUrl(readUrl)?.hash ?? '';
    if (!holdsParams(hash) && !holdsRoute(hash)) {
      finish();
    }
  }, [holdsRoute, readUrl, finish]);

  useSafeLayoutEffect(() => {
    if (handedOver && hasRendered()) {
      finish();
    }
  }, [handedOver, hasRendered, finish]);

  useEffect(() => addUrlUser({ settled, onHandedOver: () => setHandedOver(true) }), [addUrlUser, settled, table]);

  useEffect(() => {
    if (ready || !settled) {
      return undefined;
    }
    const giveUp = setTimeout(finish, GIVE_UP_AFTER_MS);
    return () => clearTimeout(giveUp);
  }, [ready, settled, finish]);

  return ready;
}

export function useUrlReady(): boolean {
  return useUrlWait();
}

export function useSearchParams(): URLSearchParams {
  const { reads, readUrl } = useRoutingConfig();
  const { isReady } = useOwnerRegistry();
  const fromWindow = useWindowUrl(true);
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
