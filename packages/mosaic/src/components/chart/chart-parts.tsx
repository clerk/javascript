'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import {
  Chart as Primitive,
  type ChartGridProps as PrimitiveChartGridProps,
  type ChartTooltipProps as PrimitiveChartTooltipProps,
  type ChartXAxisProps as PrimitiveChartXAxisProps,
  type ChartXTickProps as PrimitiveChartXTickProps,
  type ChartYAxisProps as PrimitiveChartYAxisProps,
  type ChartYLineProps as PrimitiveChartYLineProps,
  type ChartYTickProps as PrimitiveChartYTickProps,
} from '../../primitives/chart';
import { useRequiredContext } from '../../primitives/utils/context';
import type { MosaicStyleProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { reset } from '../../styles/reset.styles';
import { cursorStyles, partStyles, yLineStyles } from './chart-parts.styles';
import { zoomStyles } from './chart-zoom.styles';
import { type ChartAxis, ChartPlotContext, type ChartType } from './internal/chart-style';

type Styled<Props> = Omit<Props, 'className' | 'style'> & MosaicStyleProps;

/** Reserves an axis gutter beside the plot while the axis is mounted. */
function useAxisGutter(axis: ChartAxis) {
  const context = useRequiredContext(ChartPlotContext, 'Plot');
  const { registerAxis } = context;
  React.useLayoutEffect(() => registerAxis(axis), [axis, registerAxis]);
  return context;
}

export type ChartGridProps = Styled<PrimitiveChartGridProps>;

/** Dotted lines at the Y ticks, below the marks. Children replace the lines. */
export const ChartGrid = React.forwardRef<SVGSVGElement, ChartGridProps>(function ChartGrid(
  { children, xstyle, ...rest },
  ref,
) {
  useRequiredContext(ChartPlotContext, 'Plot');
  return (
    <Primitive.Grid
      ref={ref}
      {...mergeStyleProps(themeProps('chart-grid'), stylex.props(xstyle), rest)}
    >
      {children ??
        (ticks =>
          ticks.map(tick => (
            <Primitive.YLine
              key={tick.value}
              value={tick.value}
              {...mergeStyleProps(themeProps('chart-grid-line'), stylex.props(partStyles.gridLine))}
            />
          )))}
    </Primitive.Grid>
  );
});

export type ChartYLineProps = Styled<PrimitiveChartYLineProps>;

/** A solid line at a Y value, such as the zero line inside `BarChart.Bars` or `LineChart.Lines`. */
export const ChartYLine = React.forwardRef<SVGLineElement, ChartYLineProps>(function ChartYLine(
  { xstyle, ...rest },
  ref,
) {
  const { style } = useRequiredContext(ChartPlotContext, 'Plot');
  return (
    <Primitive.YLine
      ref={ref}
      {...mergeStyleProps(themeProps('chart-y-line'), stylex.props(yLineStyles[style.type], xstyle), rest)}
    />
  );
});

export type ChartYTickProps = Styled<PrimitiveChartYTickProps>;

export const ChartYTick = React.forwardRef<SVGTextElement, ChartYTickProps>(function ChartYTick(
  { xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.YTick
      ref={ref}
      {...mergeStyleProps(themeProps('chart-y-tick'), stylex.props(partStyles.tick, xstyle), rest)}
    />
  );
});

export type ChartYAxisProps = Styled<PrimitiveChartYAxisProps>;

/**
 * Value labels beside the plot, formatted with the chart's `formatValue`. Leaves them out while
 * the chart has no rows. Children replace the labels.
 */
export const ChartYAxis = React.forwardRef<SVGSVGElement, ChartYAxisProps>(function ChartYAxis(
  { format, children, xstyle, ...rest },
  ref,
) {
  const { style } = useAxisGutter('y');
  const formatValue = style.format.value;
  const formatTick = React.useCallback((value: number) => formatValue(value, 'axis'), [formatValue]);
  return (
    <Primitive.YAxis
      ref={ref}
      format={format ?? formatTick}
      {...mergeStyleProps(themeProps('chart-y-axis'), stylex.props(xstyle), rest)}
    >
      {children ??
        (ticks =>
          style.empty
            ? null
            : ticks.map(tick => (
                <ChartYTick
                  key={tick.value}
                  tick={tick}
                />
              )))}
    </Primitive.YAxis>
  );
});

export type ChartXTickProps = Styled<PrimitiveChartXTickProps>;

export const ChartXTick = React.forwardRef<SVGTextElement, ChartXTickProps>(function ChartXTick(
  { xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.XTick
      ref={ref}
      {...mergeStyleProps(themeProps('chart-x-tick'), stylex.props(partStyles.tick, xstyle), rest)}
    />
  );
});

export type ChartXAxisProps = Styled<PrimitiveChartXAxisProps>;

/** Category labels below the plot, formatted with the chart's `formatCategory`. Children replace the labels. */
export const ChartXAxis = React.forwardRef<SVGSVGElement, ChartXAxisProps>(function ChartXAxis(
  { format, children, xstyle, ...rest },
  ref,
) {
  const { style } = useAxisGutter('x');
  const formatCategory = style.format.category;
  const formatTick = React.useCallback((key: string) => formatCategory(key, 'axis'), [formatCategory]);
  return (
    <Primitive.XAxis
      ref={ref}
      format={format ?? formatTick}
      {...mergeStyleProps(themeProps('chart-x-axis'), stylex.props(xstyle), rest)}
    >
      {children ??
        (ticks =>
          ticks.map(tick => (
            <ChartXTick
              key={tick.key}
              tick={tick}
            />
          )))}
    </Primitive.XAxis>
  );
});

/** Shows the selected period behind the marks: a band for bars, a rule for lines. */
function ChartCursor({ type }: Readonly<{ type: ChartType }>) {
  return <Primitive.Cursor {...mergeStyleProps(themeProps('chart-cursor'), stylex.props(cursorStyles[type]))} />;
}

/** A bar ends where it is painted. A point needs room for its dot and the line around it. */
const TOOLTIP_OFFSET: Readonly<Record<ChartType, number>> = { bar: 4, line: 12 };

export type ChartTooltipProps = Styled<Omit<PrimitiveChartTooltipProps, 'children'>> & {
  /**
   * Draws the hover band behind the bars, or the rule behind the lines.
   *
   * @default true
   */
  cursor?: boolean;
};

/**
 * Pointer and keyboard selection, the hover band or rule and the tooltip, which shows what the chart's
 * `tooltip` prop renders. Leave it out for a chart that takes no focus.
 */
export const ChartTooltip = React.forwardRef<HTMLDivElement, ChartTooltipProps>(function ChartTooltip(
  { cursor = true, xstyle, ...rest },
  ref,
) {
  const { style, chart, disabled } = useRequiredContext(ChartPlotContext, 'Plot');
  const brush = chart.brush;
  return (
    <Primitive.Selection
      {...mergeStyleProps(
        themeProps('chart-selection'),
        stylex.props(
          partStyles.selection,
          focusOutline.within,
          style.activatable && partStyles.activatable,
          !disabled && chart.zoom && chart.categories.length > 2 && zoomStyles.selectable,
        ),
      )}
    >
      {cursor && !brush ? <ChartCursor type={style.type} /> : null}
      <Primitive.Tooltip
        ref={ref}
        sideOffset={TOOLTIP_OFFSET[style.type]}
        {...mergeStyleProps(themeProps('chart-tooltip'), stylex.props(reset.base, partStyles.tooltip, xstyle), rest)}
      >
        {() => (brush ? null : style.tooltip)}
      </Primitive.Tooltip>
    </Primitive.Selection>
  );
});
