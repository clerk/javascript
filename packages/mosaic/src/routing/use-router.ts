import { logger } from '@clerk/shared/logger';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { MosaicLocation, SegmentParts } from './location';
import type { Route, RouteParamsArgs, Router } from './router';
import { createRouter } from './router';
import type { RoutingConfig } from './router-adapter';
import { useRoutingConfig } from './router-adapter';
import type { RouteName, RouteTable } from './routes';
import { isRouteName, routeParts } from './routes';
import type { RoutingScope } from './routing-scope';
import { createRoutingScope, useInheritedScope } from './routing-scope';
import type { SegmentCodec } from './url-location';
import { createLinkCodec, createSegmentCodec, urlOf, urlWith } from './url-location';
import type { MosaicLocationOptions } from './use-mosaic-location';
import { useFixedRoutingMode, useMosaicLocation } from './use-mosaic-location';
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
    const release = location.own();
    return () => {
      const parts = latest.current;
      if (parks && parts !== undefined) {
        setParked({ location, parts });
      }
      release();
    };
  }, [location, parks]);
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
  // The route that lives at the base. It is matched by the segment with no parts and `go` writes
  // that segment for it, whatever pattern the table gives it; that pattern is accepted too and
  // canonicalised to the base. Any other parts no route matches show the root and are replaced
  // with the base as well. The owner of a segment always decides what unknown parts mean, so
  // `route` below is never undefined, and because every owner's fallback is its base, two owners
  // of one base cannot redirect each other.
  root: RouteName<Routes>;
  // Whether the table is settled. While false the scope reports no route and writes nothing, so a
  // segment the table cannot match yet is kept until it can. Pass it when the routes depend on data
  // that has not arrived, and handle the undefined route that comes with it.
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
  scope: RoutingScope;
}

// For the component that owns a segment of the location. It creates the scope nested routers read,
// and it is the only router that redirects.
export function useRouterScope<const Routes extends RouteTable>(
  routes: Routes,
  options: RouterScopeOptions<Routes> & { ready: boolean },
): RouterScope<Routes, RouteName<Routes> | undefined>;
export function useRouterScope<const Routes extends RouteTable>(
  routes: Routes,
  options: Omit<RouterScopeOptions<Routes>, 'ready'>,
): RouterScope<Routes>;
export function useRouterScope<const Routes extends RouteTable>(
  routes: Routes,
  { routing: requested, path, root, ready = true, notFound }: RouterScopeOptions<Routes>,
): RouterScope<Routes, RouteName<Routes> | undefined> {
  const routing = useFixedRoutingMode(requested);
  const scope = useMemo(() => createRoutingScope({ routing, path }), [routing, path]);
  const rooted: Routes = { ...routes, [root]: '' };
  const { location, table, router, segment } = useRouting(rooted, { routing, path });
  const held = useOwnedSegment(location, segment, routing === 'virtual');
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

  useEffect(() => {
    if (fallback !== undefined) {
      location.write(routeParts(table, fallback), { replace: true });
    }
  }, [parts, fallback, location, table]);

  return useMemo(
    () => ({ route: current?.name, params: current?.params ?? EMPTY_PARAMS, go: router.go, scope }),
    [router, scope, current],
  );
}

export interface NestedRouter<Routes extends RouteTable> {
  route: RouteName<Routes> | undefined;
  params: Record<string, string>;
  go: Router<Routes>['go'];
}

// For anything rendered inside a segment owner. It matches its own table against the segment and
// reports no route when the segment belongs to a sibling; it never redirects.
export function useRouter<const Routes extends RouteTable>(routes: Routes): NestedRouter<Routes> {
  const { router, segment } = useRouting(routes, useInheritedScope() ?? missingScope());
  const { matched } = useMatch(router, segment);

  return useMemo(
    () => ({ route: matched?.name, params: matched?.params ?? EMPTY_PARAMS, go: router.go }),
    [router, matched],
  );
}

export type ReturnUrl<Routes extends RouteTable> = <Name extends RouteName<Routes>>(
  name: Name,
  ...args: RouteParamsArgs<Routes[Name]>
) => string;

function returnCodec(
  { routing, path = '/' }: MosaicLocationOptions,
  { queryPrefix, hashPrefix, linkPrefix }: RoutingConfig,
): SegmentCodec {
  return routing === 'virtual'
    ? createLinkCodec(linkPrefix, path)
    : createSegmentCodec(routing, path, { query: queryPrefix, hash: hashPrefix });
}

export function useReturnUrl<const Routes extends RouteTable>(routes: Routes): ReturnUrl<Routes> {
  const scope = useInheritedScope();
  const config = useRoutingConfig();
  const table = useStableTable(routes);
  const codec = useMemo(() => (scope === undefined ? undefined : returnCodec(scope, config)), [scope, config]);

  return useMemo<ReturnUrl<Routes>>(
    () =>
      (name, ...[params]) => {
        const page = readWindowUrl();
        if (page === undefined) {
          throw new Error(
            '[Clerk] A return URL needs a browser window: call the function useReturnUrl returns from an event handler, not while rendering on the server.',
          );
        }
        const url = codec === undefined ? undefined : urlWith(codec, page, routeParts(table, name, params));
        return `${window.location.origin}${url ?? urlOf(page)}`;
      },
    [codec, table],
  );
}
