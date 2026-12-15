'use client';

import {
  autoUpdate,
  detectOverflow,
  hide,
  type Middleware,
  offset,
  type Placement,
  shift,
  size,
  useFloating,
} from '@floating-ui/react';
import React from 'react';

import { useTransition } from '../hooks/use-transition';
import { Portal } from '../portal';
import { type ComponentProps, type DefaultProps, Freeze, mergeProps, useRender } from '../utils';
import { useRequiredContext } from '../utils/context';
import { getWindow } from '../utils/dom';
import { parsePlacement } from '../utils/side-offset';
import { ChartContext, SelectionContext } from './chart-context';
import type { ChartActive } from './types';

type Side = 'left' | 'right';

const opposite = { left: 'right', right: 'left' } as const;

export type ChartTooltipProps<TActive extends ChartActive = ChartActive> = Omit<ComponentProps<'div'>, 'children'> & {
  /** Content for the selected category, such as an `ActiveBar` from a bar chart. Return null to hide the tooltip. */
  children: (active: TActive) => React.ReactNode;
  /**
   * The side tried first, then the other one. The tooltip goes above the plot when neither has room,
   * or below it when there is no room above. Default: 'right'
   */
  side?: Side;
  /** Gap in px between the selected marks and the tooltip. Default: 4 */
  sideOffset?: number;
  /** Space in px kept between the tooltip and the edges of `collisionBoundary`. Default: 8 */
  collisionPadding?: number;
  /** Element the tooltip stays inside. Default: the chart */
  collisionBoundary?: React.RefObject<HTMLElement | null>;
  /**
   * Pins the tooltip to the top left of `collisionBoundary`, where it can cover the selection.
   * Default: false
   */
  pinned?: boolean;
};

type BoundaryRef = React.RefObject<HTMLElement | null>;

function useMoving(open: boolean, datumIndex: number | undefined) {
  const [openedAt, setOpenedAt] = React.useState<number | undefined>(undefined);
  const [moved, setMoved] = React.useState(false);
  if (!open) {
    if (openedAt !== undefined || moved) {
      setOpenedAt(undefined);
      setMoved(false);
    }
  } else if (openedAt === undefined) {
    setOpenedAt(datumIndex);
  } else if (!moved && datumIndex !== openedAt) {
    setMoved(true);
  }
  return open && moved;
}

/** Reads the boundary when floating-ui computes a position, not during render. */
function boundaryReader(collisionBoundary: BoundaryRef | undefined, chartBoxRef: BoundaryRef) {
  return () => collisionBoundary?.current ?? chartBoxRef.current ?? undefined;
}

/**
 * Keeps the tooltip off the selected marks: beside them where the boundary has room, otherwise above
 * the plot, or below it when the viewport has no room above.
 */
function clearOfSelection(getBoundary: () => Element | undefined, gap: number, padding: number): Middleware {
  return {
    name: 'clearOfSelection',
    async fn(state) {
      const { x, y, rects, placement, initialPlacement } = state;
      const { reference, floating } = rects;
      const inBoundary = await detectOverflow(state, { boundary: getBoundary(), padding });
      const inViewport = await detectOverflow(state, { boundary: [], padding });
      const fits = {
        left: reference.x - gap - floating.width >= x + inBoundary.left,
        right: reference.x + reference.width + gap + floating.width <= x + floating.width - inBoundary.right,
      };
      const preferred: Side = parsePlacement(initialPlacement).side === 'left' ? 'left' : 'right';
      const side = [preferred, opposite[preferred]].find(candidate => fits[candidate]);
      const above = reference.y - gap - floating.height >= y + inViewport.top;
      const next: Placement = side ? `${side}-start` : above ? 'top' : 'bottom';
      return next === placement ? {} : { reset: { placement: next } };
    },
  };
}

function tooltipMiddleware(
  getBoundary: () => Element | undefined,
  pinned: boolean,
  sideOffset: number,
  padding: number,
) {
  return [
    offset(pinned ? 0 : sideOffset),
    pinned ? null : clearOfSelection(getBoundary, sideOffset, padding),
    shift(() => ({ boundary: getBoundary(), padding, crossAxis: pinned })),
    size(() => ({
      boundary: getBoundary(),
      padding,
      apply({ elements }) {
        const boundary = getBoundary()?.getBoundingClientRect();
        const viewportWidth = getWindow(elements.floating).document.documentElement.clientWidth;
        const left = Math.max(padding, (boundary?.left ?? 0) + padding);
        const right = Math.min(viewportWidth - padding, (boundary?.right ?? viewportWidth) - padding);
        elements.floating.style.maxWidth = `${Math.max(0, right - left)}px`;
      },
    })),
    hide(),
  ];
}

// eslint-disable-next-line typescript/consistent-type-assertions -- The ref wrapper drops the active type parameter; the caller names the type its chart-type hook selects.
export const ChartTooltip = React.forwardRef<HTMLDivElement, ChartTooltipProps>(function ChartTooltip(props, ref) {
  const {
    children,
    side = 'right',
    sideOffset = 4,
    collisionPadding = 8,
    collisionBoundary,
    pinned = false,
    render,
    ...otherProps
  } = props;
  const { registerTooltip, chartBoxRef } = useRequiredContext(SelectionContext, 'Chart.Selection');
  const { chart } = useRequiredContext(ChartContext, 'Chart.Root');
  const { plot, selected: active } = chart;
  const chartWidth = chart.size.width;
  const chartHeight = chart.size.height;
  React.useLayoutEffect(registerTooltip, [registerTooltip]);

  const anchor = chart.tooltipAnchor;
  const content = active && anchor ? children(active) : null;
  const open = content !== null && content !== undefined;
  const anchorLeft = anchor?.left;
  const anchorRight = anchor?.right;
  const anchorY = anchor?.y;
  const plotBottom = plot.y + plot.height;

  const popupRef = React.useRef<HTMLDivElement | null>(null);
  const middleware = React.useMemo(
    () =>
      // eslint-disable-next-line react/refs -- The middleware reads the boundary refs when floating-ui computes a position, not during render.
      tooltipMiddleware(boundaryReader(collisionBoundary, chartBoxRef), pinned, sideOffset, collisionPadding),
    [chartBoxRef, collisionBoundary, collisionPadding, pinned, sideOffset],
  );

  const [lastSide, setLastSide] = React.useState<Side>(side);
  const {
    refs,
    floatingStyles,
    placement: resolvedPlacement,
    isPositioned,
    middlewareData,
  } = useFloating({
    open,
    strategy: 'fixed',
    transform: false,
    placement: pinned ? 'bottom-start' : `${lastSide}-start`,
    middleware,
    whileElementsMounted: autoUpdate,
  });
  const resolvedSide = parsePlacement(resolvedPlacement).side;
  // Starting from the side chosen last time stops the tooltip crossing the selection twice near an edge.
  if (!pinned && (resolvedSide === 'left' || resolvedSide === 'right') && resolvedSide !== lastSide) {
    setLastSide(resolvedSide);
  }

  React.useLayoutEffect(() => {
    const box = chartBoxRef.current;
    if (
      anchorLeft === undefined ||
      anchorRight === undefined ||
      anchorY === undefined ||
      !box ||
      chartWidth <= 0 ||
      chartHeight <= 0
    ) {
      return;
    }
    const getBoundingClientRect = () => {
      const chartRect = box.getBoundingClientRect();
      if (pinned) {
        const boundary = boundaryReader(collisionBoundary, chartBoxRef)()?.getBoundingClientRect() ?? chartRect;
        return new DOMRect(boundary.left + collisionPadding, boundary.top + collisionPadding, 0, 0);
      }
      const scaleX = chartRect.width / chartWidth;
      const left = chartRect.left + anchorLeft * scaleX;
      const scaleY = chartRect.height / chartHeight;
      const top = chartRect.top + anchorY * scaleY;
      return new DOMRect(left, top, (anchorRight - anchorLeft) * scaleX, (plotBottom - anchorY) * scaleY);
    };
    refs.setReference({ getBoundingClientRect, contextElement: box });
  }, [
    anchorLeft,
    anchorRight,
    anchorY,
    chartBoxRef,
    chartHeight,
    chartWidth,
    collisionBoundary,
    collisionPadding,
    pinned,
    plotBottom,
    refs,
  ]);

  const { mounted, transitionProps } = useTransition({ open, ref: popupRef });
  const moving = useMoving(open, active?.datumIndex);
  const anchorHidden = middlewareData.hide?.referenceHidden === true;

  const ownProps = {
    ...transitionProps,
    'data-side': resolvedSide,
    ...(moving ? { 'data-moving': '' } : null),
    ...(anchorHidden ? { 'data-anchor-hidden': '' } : null),
    style: {
      ...floatingStyles,
      pointerEvents: 'none',
      ...(isPositioned && !anchorHidden ? null : { visibility: 'hidden' }),
      ...transitionProps.style,
    },
    children: <Freeze frozen={!open}>{open ? content : null}</Freeze>,
  } satisfies DefaultProps<'div'>;

  const element = useRender({
    defaultTagName: 'div',
    render,
    enabled: mounted,
    ref: [refs.setFloating, popupRef, ref],
    props: mergeProps<'div'>(ownProps, otherProps),
  });

  return mounted ? <Portal>{element}</Portal> : null;
}) as <TActive extends ChartActive = ChartActive>(
  props: ChartTooltipProps<TActive> & { ref?: React.Ref<HTMLDivElement> },
) => React.ReactElement | null;
