'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useMessages } from '../../localization/context';
import { Chart as Primitive, type ChartInstance } from '../../primitives/chart';
import { useRequiredContext } from '../../primitives/utils/context';
import type { MosaicElementProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { zoomStyles } from './chart-zoom.styles';
import { ChartPlotContext, ChartStyleContext } from './internal/chart-style';

export const useZoom = Primitive.useZoom;

export type ChartOverviewProps = Omit<MosaicElementProps<'div'>, 'children'>;
export type ChartBrushProps = Omit<MosaicElementProps<'div'>, 'children'>;

export function ZoomMarks({
  zoom,
  chart,
  children,
}: Readonly<{ zoom: NonNullable<ChartInstance['zoom']>; chart: ChartInstance; children: React.ReactNode }>) {
  const layer = React.useRef<HTMLDivElement>(null);
  const start = zoom.window?.start ?? 0;
  const end = zoom.window?.end ?? zoom.keys.length - 1;
  const { x, width } = chart.plot;
  const bands = chart.categories[0]?.width ? 1 : 0;
  const { keys } = zoom;
  const previous = React.useRef({ start, end, keys });
  React.useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { start, end, keys };
    const element = layer.current;
    const span = before.end - before.start + bands;
    if (
      !element ||
      end <= start ||
      span <= 0 ||
      start < before.start ||
      end > before.end ||
      (start === before.start && end === before.end) ||
      keys.length !== before.keys.length ||
      (keys !== before.keys && keys.some((key, i) => key !== before.keys[i]))
    ) {
      return;
    }
    const style = getComputedStyle(element);
    const duration = parseFloat(style.animationDuration) * 1000;
    if (!duration) {
      return;
    }
    const scale = (end - start + bands) / span;
    const offset = x * (1 - scale) + (width * (start - before.start)) / span;
    const animation = element.animate(
      { transform: [`translateX(${offset}px) scaleX(${scale})`, 'none'] },
      { duration, easing: style.animationTimingFunction },
    );
    return () => animation.cancel();
  }, [start, end, keys, bands, x, width]);
  return (
    <div
      ref={layer}
      {...stylex.props(zoomStyles.marks)}
    >
      {children}
    </div>
  );
}

export const ChartBrush = React.forwardRef<HTMLDivElement, ChartBrushProps>(function ChartBrush(
  { xstyle, ...rest },
  ref,
) {
  const { chart } = useRequiredContext(ChartPlotContext, 'Plot');
  const { brush, plot } = chart;
  if (!brush) {
    return null;
  }
  return (
    <div
      ref={ref}
      dir='ltr'
      aria-hidden='true'
      {...mergeStyleProps(
        themeProps('chart-brush'),
        stylex.props(zoomStyles.band, zoomStyles.bounds(plot.x + brush.left, plot.y, brush.width, plot.height), xstyle),
        rest,
      )}
    />
  );
});

export const ChartOverview = React.forwardRef<HTMLDivElement, ChartOverviewProps>(function ChartOverview(
  { xstyle, 'aria-label': ariaLabel, ...rest },
  ref,
) {
  const { chart, style, disabled, overview } = useRequiredContext(ChartStyleContext, 'Root');
  const { zoom } = chart;
  const text = useMessages('chart');
  if (!zoom || !overview) {
    return null;
  }
  const { keys } = zoom;
  const { start, end } = zoom.window ?? { start: 0, end: keys.length - 1 };
  const label = [keys[start], keys[end]].map(key => style.format.category(key ?? '', 'axis')).join(' – ');
  const count = end - start + 1;
  return (
    <div
      ref={ref}
      {...mergeStyleProps(
        themeProps('chart-overview'),
        stylex.props(zoomStyles.overview, focusOutline.within, xstyle),
        rest,
      )}
    >
      <div
        aria-hidden='true'
        {...stylex.props(zoomStyles.preview)}
      >
        {overview}
      </div>
      {zoom.window ? (
        <input
          dir='ltr'
          type='range'
          min={0}
          max={keys.length - count}
          value={start}
          aria-label={ariaLabel ?? text.zoomPan}
          aria-valuetext={label}
          disabled={disabled}
          onChange={event => {
            const from = event.currentTarget.valueAsNumber;
            const first = keys[from];
            const last = keys[from + count - 1];
            if (first !== undefined && last !== undefined) {
              zoom.setRange({ start: first, end: last }, { replace: true });
            }
          }}
          {...stylex.props(zoomStyles.slider, zoomStyles.span((count / keys.length) * 100))}
        />
      ) : null}
    </div>
  );
});
