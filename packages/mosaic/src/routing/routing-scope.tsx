'use client';

import type { ReactNode } from 'react';
import { createContext, useContext } from 'react';

import type { RouteWrite } from './router';
import type { RouteTable } from './routes';
import type { MosaicLocationOptions } from './use-mosaic-location';

const scopeBrand: unique symbol = Symbol('MosaicRoutingScope');
const routesBrand: unique symbol = Symbol('MosaicRoutingScopeRoutes');

export interface ScopeRouter {
  route: string | undefined;
  params: Record<string, string>;
  go: RouteWrite;
  table: RouteTable;
}

export interface ScopeState extends MosaicLocationOptions {
  router: ScopeRouter;
  converting: boolean;
}

export interface RoutingScope<Routes extends RouteTable = RouteTable> {
  readonly [scopeBrand]: ScopeState;
  readonly [routesBrand]?: Routes;
}

export function createRoutingScope<Routes extends RouteTable>(state: ScopeState): RoutingScope<Routes> {
  return { [scopeBrand]: state };
}

export interface MosaicRoutingScopeProps {
  scope: RoutingScope;
  children: ReactNode;
}

const MosaicRoutingScopeContext = createContext<RoutingScope | undefined>(undefined);

export function MosaicRoutingScope({ scope, children }: MosaicRoutingScopeProps) {
  if (scope[scopeBrand].converting) {
    return null;
  }
  return <MosaicRoutingScopeContext.Provider value={scope}>{children}</MosaicRoutingScopeContext.Provider>;
}

export function useInheritedScope(): ScopeState | undefined {
  return useContext(MosaicRoutingScopeContext)?.[scopeBrand];
}
