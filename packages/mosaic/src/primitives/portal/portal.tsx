'use client';

import { FloatingPortal, type Strategy } from '@floating-ui/react';
import type { ReactNode, RefObject } from 'react';
import React from 'react';

/** An element, or a ref to one, for menus, popovers and modals to render into. */
export type PortalContainer = RefObject<HTMLElement | null> | HTMLElement | null;

export interface PortalProviderProps {
  /**
   * The element, or a ref to one, that menus, popovers and modals opened below this provider render
   * into, instead of `document.body`. Overlays wait until the container exists.
   */
  container: PortalContainer;
  /**
   * How anchored overlays below this provider position. Use `'fixed'` when the container sits inside
   * an `overflow: hidden` ancestor that would clip them.
   * @default 'absolute'
   */
  strategy?: Strategy;
  /** The part of your app whose overlays render into `container`. */
  children: ReactNode;
}

export interface PortalProps {
  children: ReactNode;
  root?: PortalContainer;
}

export interface PortalContextValue {
  container: PortalContainer | undefined;
  strategy: Strategy;
}

export const PortalContext = React.createContext<PortalContextValue>({ container: undefined, strategy: 'absolute' });
const InsidePortalContext = React.createContext(false);

/**
 * Sets the element that menus, popovers and modals below it render into, instead of
 * `document.body`. Use it when Clerk's UI sits inside your own dialog or popover, so its overlays
 * stack above it.
 *
 * @example
 * ```tsx
 * <PortalProvider container={dialogRef}>
 *   <UserButton />
 * </PortalProvider>
 * ```
 */
export function PortalProvider(props: PortalProviderProps): React.ReactElement {
  const { container, strategy = 'absolute' } = props;
  const value = React.useMemo(() => ({ container, strategy }), [container, strategy]);
  return (
    <PortalContext.Provider value={value}>
      <InsidePortalContext.Provider value={false}>{props.children}</InsidePortalContext.Provider>
    </PortalContext.Provider>
  );
}

export function Portal(props: PortalProps): React.ReactElement {
  const provided = usePortalRoot();
  return (
    <FloatingPortal root={props.root === undefined ? provided : props.root}>
      <InsidePortalContext.Provider value>{props.children}</InsidePortalContext.Provider>
    </FloatingPortal>
  );
}

export function useGetPortalContainer(): (() => HTMLElement | null) | undefined {
  const { container } = React.useContext(PortalContext);
  if (container === undefined) {
    return undefined;
  }
  return () => resolve(container);
}

function usePortalRoot(): HTMLElement | null | undefined {
  const provided = React.useContext(PortalContext).container;
  const container = React.useContext(InsidePortalContext) ? undefined : provided;
  const [root, setRoot] = React.useState<HTMLElement | null>(null);

  // eslint-disable-next-line react/exhaustive-deps -- A ref's `current` changes without a re-render, so every render checks it again; setting the same element is a no-op.
  React.useEffect(() => {
    if (container !== undefined) {
      setRoot(resolve(container));
    }
  });

  return container === undefined ? undefined : root;
}

function resolve(container: PortalContainer): HTMLElement | null {
  return container !== null && 'current' in container ? container.current : container;
}
