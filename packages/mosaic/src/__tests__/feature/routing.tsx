import type { ReactNode } from 'react';

import type { RoutingMode } from '../../routing';
import { MosaicRoutingScope, useRouterScope } from '../../routing';

const routes = { root: '' } as const;

export function InRoutingScope({
  routingKey,
  modal,
  routing = 'virtual',
  children,
}: {
  routingKey: string;
  modal?: boolean;
  routing?: RoutingMode;
  children: ReactNode;
}) {
  const { scope } = useRouterScope(routes, { routing, routingKey, modal, root: 'root' });
  return <MosaicRoutingScope scope={scope}>{children}</MosaicRoutingScope>;
}

export function hashSlot(href: string, key: string): string | null {
  return new URLSearchParams(new URL(href).hash.slice(1)).get(key);
}
