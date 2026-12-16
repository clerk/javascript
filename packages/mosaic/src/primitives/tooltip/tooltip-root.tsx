'use client';

import {
  arrow,
  autoUpdate,
  flip,
  FloatingNode,
  FloatingTree,
  offset,
  type Placement,
  shift,
  useDelayGroup,
  useDismiss,
  useFloating,
  useFloatingNodeId,
  useFloatingParentNodeId,
  useFocus,
  useHover,
  useInteractions,
  useRole,
} from '@floating-ui/react';
import { type ReactNode, useContext, useMemo, useRef } from 'react';

import { useControllableState } from '../hooks/use-controllable-state';
import { useTransition } from '../hooks/use-transition';
import { PortalContext } from '../portal/portal';
import { cssVars } from '../utils/css-vars';
import { TooltipContext, type TooltipContextValue } from './tooltip-context';
import { TooltipGroupContext } from './tooltip-group';

export interface TooltipProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  placement?: Placement;
  sideOffset?: number;
  /** Delay in ms before the tooltip opens on hover. Ignored inside a `Tooltip.Group`. Default: 200 */
  delay?: number;
  /** Delay in ms before the tooltip closes on hover out. Ignored inside a `Tooltip.Group`. Default: 0 */
  closeDelay?: number;
  children: ReactNode;
}

function TooltipInner(props: TooltipProps) {
  const nodeId = useFloatingNodeId();

  const { placement: placementProp = 'top', sideOffset = 4, delay = 200, closeDelay = 0, children } = props;

  const [open, setOpen] = useControllableState(props.open, props.defaultOpen ?? false, props.onOpenChange);

  const arrowRef = useRef<SVGSVGElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);

  const {
    refs,
    floatingStyles,
    context: floatingContext,
    placement,
  } = useFloating({
    nodeId,
    strategy: useContext(PortalContext).strategy,
    open,
    onOpenChange: setOpen,
    placement: placementProp,
    middleware: [
      offset(sideOffset),
      flip({
        crossAxis: placementProp.includes('-'),
        fallbackAxisSideDirection: 'start',
        padding: 5,
      }),
      shift({ padding: 5 }),
      // eslint-disable-next-line react/refs -- This ref holds an imperative resource or the latest callback outside React state.
      arrow({ element: arrowRef }),
      cssVars({ sideOffset }),
    ],
    whileElementsMounted: autoUpdate,
  });

  const { mounted, transitionProps } = useTransition({
    open,
    ref: popupRef,
  });

  const inGroup = useContext(TooltipGroupContext);
  const { delay: groupDelay } = useDelayGroup(floatingContext, { id: nodeId });

  const hover = useHover(floatingContext, {
    move: false,
    delay: inGroup ? groupDelay : { open: delay, close: closeDelay },
  });
  const focus = useFocus(floatingContext);
  const dismiss = useDismiss(floatingContext);
  const role = useRole(floatingContext, { role: 'tooltip' });

  const { getReferenceProps, getFloatingProps } = useInteractions([hover, focus, dismiss, role]);

  const contextValue = useMemo<TooltipContextValue>(
    () => ({
      open,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getReferenceProps,
      getFloatingProps,
      popupRef,
      arrowRef,
      mounted,
      transitionProps,
    }),
    [
      open,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getReferenceProps,
      getFloatingProps,
      mounted,
      transitionProps,
    ],
  );

  return (
    <FloatingNode id={nodeId}>
      <TooltipContext.Provider value={contextValue}>{children}</TooltipContext.Provider>
    </FloatingNode>
  );
}

export function TooltipRoot(props: TooltipProps) {
  const parentId = useFloatingParentNodeId();

  if (parentId === null) {
    return (
      <FloatingTree>
        <TooltipInner {...props} />
      </FloatingTree>
    );
  }

  return <TooltipInner {...props} />;
}
