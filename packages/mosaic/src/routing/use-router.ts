import { logger } from '@clerk/shared/logger';
import { useSafeLayoutEffect } from '@clerk/shared/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { HasRoute, MosaicLocation, SegmentParts } from './location';
import type { Route, RouteArgs, Router } from './router';
import { createRouter } from './router';
import { useRoutingConfig } from './router-adapter';
import type { RouteName, RouteTable } from './routes';
import { isRouteName, routeParts } from './routes';
import type { RoutingScope } from './routing-scope';
import { createRoutingScope, useInheritedScope } from './routing-scope';
import { createSegmentCodec, urlOf, withParts } from './url-location';
import { holdsRouteFor, withReturnParams, writePair } from './url-params';
import type { MosaicLocationOptions } from './use-mosaic-location';
import { navigateTo, useFixedRoutingMode, useMosaicLocation, useSlot } from './use-mosaic-location';
import { useUrlWait } from './use-url';
import { readWindowUrl } from './window-location';

const EMPTY_PARAMS: Record<string, string> = Object.freeze({});
const EMPTY_PARTS: SegmentParts = Object.freeze([]);

const KEY_SEPARATOR = '\u0000';

// Keeps the same value object for as long as its key is unchanged, so memoisation downstream holds
// across callers that build a new object every render. Setting state during render makes React
// restart the render with the new value when the key changes, which is the documented way to derive
// state from props.
function useStableByKey<Value>(value: Value, key: string): Value {
  const [stable, setStable] = useState({ key, value });
  if (stable.key !== key) {
    setStable({ key, value });
  }
  return stable.key === key ? stable.value : value;
}

function useStableTable<Routes extends RouteTable>(routes: Routes): Routes {
  return useStableByKey(routes, Object.entries(routes).flat().join(KEY_SEPARATOR));
}

// The scope owns its base while its effects are live, and returns the segment it should render
// from. When the last owner leaves, the location drops the segment, so the next mount starts fresh the way
// a URL would after the host navigated away. Effects also stop when React parks the component
// without unmounting it (Activity), and then the component's state survives. In virtual mode the
// cleanup therefore parks the segment in state, the scope keeps rendering from the parked segment while
// it is hidden, so the page's subtree keeps its state, and the effects that run on resume write it
// back, unless something else wrote the base in between. In virtual mode the ownership effect's
// dependencies never change on a navigation, so its cleanup only runs on hide, unmount or a change
// of location; it reads the segment to park from a ref that is written in an effect and read nowhere
// else. A park
// is tied to the location it was taken from, so a scope that moves to another base does not carry
// its page along. The parked value is consumed during render as soon as a segment is present again,
// so a mounted scope never falls back to it, and a segment cleared from outside shows the root. A
// URL mode reads its segment from the URL and parks nothing.
interface ParkedSegment {
  location: MosaicLocation;
  parts: SegmentParts;
}

function useOwnedSegment(
  location: MosaicLocation,
  segment: SegmentParts | undefined,
  parks: boolean,
  hasRoute: HasRoute,
): SegmentParts | undefined {
  const [parked, setParked] = useState<ParkedSegment | undefined>(undefined);
  if (parked !== undefined && (segment !== undefined || parked.location !== location)) {
    setParked(undefined);
  }
  const held = parked !== undefined && parked.location === location ? parked.parts : undefined;
  const latest = useRef(segment);
  useEffect(() => {
    latest.current = segment;
  }, [segment]);
  useEffect(() => {
    if (parks && held !== undefined && segment === undefined) {
      location.write(held, { replace: true });
    }
  }, [location, parks, held, segment]);
  useEffect(() => {
    const release = location.own(hasRoute);
    return () => {
      const parts = latest.current;
      if (parks && parts !== undefined) {
        setParked({ location, parts });
      }
      release();
    };
  }, [location, parks, hasRoute]);
  return segment ?? held;
}

function missingScope(): never {
  throw new Error('[Clerk] useRouter needs a <MosaicRoutingScope> above it; the segment owner calls useRouterScope.');
}

interface Routing<Routes extends RouteTable> {
  location: MosaicLocation;
  table: Routes;
  router: Router<Routes>;
  segment: SegmentParts | undefined;
}

function useRouting<Routes extends RouteTable>(routes: Routes, options: MosaicLocationOptions): Routing<Routes> {
  const location = useMosaicLocation(options);
  const table = useStableTable(routes);
  const router = useMemo(() => createRouter(table, location), [table, location]);
  const segment = location.useSegmentParts();
  return { location, table, router, segment };
}

function useMatch<Routes extends RouteTable>(router: Router<Routes>, segment: SegmentParts | undefined) {
  const parts = segment ?? EMPTY_PARTS;
  const matched = useMemo(() => router.parse(parts), [router, parts]);
  return { parts, matched };
}

export interface RouterScopeOptions<Routes extends RouteTable> {
  routing: MosaicLocationOptions['routing'];
  path?: string;
  routingKey?: string;
  modal?: boolean;
  name?: string;
  // The route that lives at the base. It is matched by the segment with no parts and `go` writes
  // that segment for it, whatever pattern the table gives it; that pattern is accepted too and
  // canonicalised to the base. Any other parts no route matches show the root and are replaced
  // with the base as well. The owner of a segment always decides what unknown parts mean, and
  // because every owner's fallback is its base, two owners of one base cannot redirect each other,
  // unless `notFound` sends them to different pages.
  root: RouteName<Routes>;
  // Whether the table is settled. While false the scope reports no route and writes nothing, so a
  // segment the table cannot match yet is kept until it can. Pass it when the routes depend on data
  // that has not arrived. The scope also reports no route until a route for it in the hash has been
  // handed over, so every owner handles the undefined route.
  ready?: boolean;
  // Where parts nothing matches go instead of the root, asked with the parts; a profile
  // sends an unknown page in the organization group to that group's first page. Returning nothing,
  // a name that is not a route, or a route that needs params means the root.
  notFound?: (parts: SegmentParts) => RouteName<Routes> | undefined;
}

export interface RouterScope<Routes extends RouteTable, Name = RouteName<Routes>> {
  route: Name;
  params: Record<string, string>;
  go: Router<Routes>['go'];
  scope: RoutingScope<Routes>;
}

export type PendingRouterScope<Routes extends RouteTable> = RouterScope<Routes> | RouterScope<Routes, undefined>;

// For the component that owns a segment of the location. It creates the scope nested routers read,
// and it is the only router that redirects.
export function useRouterScope<const Routes extends RouteTable>(
  routes: Routes,
  {
    routing: requested,
    path,
    routingKey,
    modal,
    name,
    root,
    ready: settled = true,
    notFound,
  }: RouterScopeOptions<Routes>,
): PendingRouterScope<Routes> {
  const routing = useFixedRoutingMode(requested);
  const slot = useSlot({ routing, path, routingKey, modal, name });
  const rooted: Routes = { ...routes, [root]: '' };
  const { location, table, router, segment } = useRouting(rooted, { routing, path, routingKey, modal, name });
  const answer = (parts: SegmentParts) => {
    if (!settled) {
      return undefined;
    }
    if (createRouter(routes, location).parse(parts) !== undefined) {
      return true;
    }
    const other = notFound?.(parts);
    return other !== undefined && isRouteName(table, other);
  };
  const latestAnswer = useRef<HasRoute>(answer);
  useSafeLayoutEffect(() => {
    latestAnswer.current = answer;
  });
  const hasRoute = useCallback<HasRoute>(parts => latestAnswer.current(parts), []);
  const holdsRoute = useCallback((hash: string) => holdsRouteFor(hash, slot, hasRoute), [slot, hasRoute]);
  const isUrlReady = useUrlWait({ holdsRoute, hasRendered: location.hasRendered, settled, table });
  const ready = settled && isUrlReady;
  const held = useOwnedSegment(location, segment, routing === 'virtual', hasRoute);
  const { parts, matched } = useMatch(router, held);
  const fallback = useMemo<RouteName<Routes> | undefined>(() => {
    if (!ready || matched !== undefined) {
      return undefined;
    }
    const name = notFound?.(parts);
    if (name === undefined || !isRouteName(table, name)) {
      return root;
    }
    if (router.parse(routeParts(table, name))?.name !== name) {
      logger.warnOnce(`[Clerk] notFound returned "${name}", which needs params, so the root is shown instead.`);
      return root;
    }
    return name;
  }, [ready, matched, notFound, parts, table, router, root]);
  const current = useMemo<Route<Routes> | undefined>(() => {
    if (!ready) {
      return undefined;
    }
    return matched ?? { name: fallback ?? root, params: EMPTY_PARAMS };
  }, [ready, matched, fallback, root]);

  const scope = useMemo(
    () =>
      createRoutingScope<Routes>({
        routing,
        path,
        routingKey,
        modal,
        name,
        router: { route: current?.name, params: current?.params ?? EMPTY_PARAMS, go: router.write, table },
      }),
    [routing, path, routingKey, modal, name, current, router, table],
  );

  useEffect(() => {
    if (fallback !== undefined) {
      location.write(routeParts(table, fallback), { replace: true });
    }
  }, [parts, fallback, location, table]);

  return useMemo<PendingRouterScope<Routes>>(
    () =>
      current === undefined
        ? { route: undefined, params: EMPTY_PARAMS, go: router.go, scope }
        : { route: current.name, params: current.params, go: router.go, scope },
    [router, scope, current],
  );
}

export interface OwnerRouter<Routes extends RouteTable> {
  route: RouteName<Routes> | undefined;
  params: Record<string, string>;
  go: Router<Routes>['go'];
}

function isRouteOf<Routes extends RouteTable>(table: RouteTable, name: string | undefined): name is RouteName<Routes> {
  return name !== undefined && isRouteName(table, name);
}

// For anything rendered inside a segment owner. It reads the owner's route and navigates with the
// owner's go, so it never redirects. The type parameter names the owner's table.
export function useRouter<Routes extends RouteTable = RouteTable>(): OwnerRouter<Routes> {
  const { route, params, go, table } = (useInheritedScope() ?? missingScope()).router;

  return useMemo(
    () => ({ route: isRouteOf<Routes>(table, route) ? route : undefined, params, go }),
    [table, route, params, go],
  );
}

// Takes params a flow has used up, such as an invitation's ticket, out of the page's query string.
// It is one replace through the host's router, from where a write starts, so a router that keeps
// its own location sees it; a `history.replaceState` from the feature would go around the adapter.
// The other params and the hash are kept, and nothing is written when none of the names is in it.
export function useRemoveQueryParams(): (names: ReadonlyArray<string>) => void {
  const { replace, readUrl } = useRoutingConfig();
  return useCallback(
    names => {
      navigateTo(
        from => {
          const search = names.reduce((body, name) => writePair(body, name, undefined), from.search);
          return search === from.search ? undefined : urlOf({ ...from, search });
        },
        true,
        replace,
        readUrl,
      );
    },
    [replace, readUrl],
  );
}
export interface ReturnUrlOptions {
  // What the redirect has to bring back in the query string, such as the redirect URLs sign-up
  // lands on afterwards. Where it goes depends on whose page the return opens, which the caller
  // need not know. A path owner's return opens a page under its own base, so this is the whole
  // query. In every other mode the return opens the host's page, so this is set on that page's
  // query, and the params Clerk put on the page do not come back.
  query?: URLSearchParams;
}

export interface ReturnUrl<Routes extends RouteTable> {
  (): string;
  <Name extends RouteName<Routes>>(name: Name, ...args: RouteArgs<Routes[Name], ReturnUrlOptions>): string;
}

const NO_SCOPE: MosaicLocationOptions = { routing: 'virtual' };

export function useReturnUrl<Routes extends RouteTable = RouteTable>(): ReturnUrl<Routes> {
  const scope = useInheritedScope();
  const { queryParam } = useRoutingConfig();
  const slot = useSlot(scope ?? NO_SCOPE);
  const routing = scope?.routing;
  const router = scope?.router;
  const codec = useMemo(
    () =>
      routing === undefined
        ? undefined
        : createSegmentCodec({ ...slot, mode: slot.mode === 'virtual' ? 'hash' : slot.mode }, queryParam),
    [routing, slot, queryParam],
  );

  return useMemo<ReturnUrl<Routes>>(
    () =>
      (name?: string, params?: Record<string, string | undefined>, { query }: ReturnUrlOptions = {}) => {
        const page = readWindowUrl();
        if (page === undefined) {
          throw new Error(
            '[Clerk] A return URL needs a browser window: call the function useReturnUrl returns from an event handler, not while rendering on the server.',
          );
        }
        const target = name ?? router?.route;
        const parts =
          router === undefined || target === undefined
            ? undefined
            : routeParts(router.table, target, name === undefined ? router.params : params);
        const url = (codec === undefined || parts === undefined ? undefined : withParts(codec, page, parts)) ?? page;
        if (query === undefined) {
          return `${window.location.origin}${urlOf(url)}`;
        }
        const search = routing === 'path' ? query.toString() : withReturnParams(url.search, query);
        return `${window.location.origin}${urlOf({ ...url, search })}`;
      },
    [codec, router, routing],
  );
}
