'use client';

import React from 'react';

import {
  Chart as Primitive,
  type ChartActive,
  type LineChartInstance,
  type UseLineChartOptions as PrimitiveUseLineChartOptions,
} from '../../../primitives/chart';
import {
  assertUniqueKeys,
  type ChartFormatPlace,
  type ChartLegendItem,
  type ChartSeries,
  type ChartTooltipRow,
} from '../chart-series';
import { type ChartAxes, type ChartStyle, type ChartTooltipData, X_AXIS_GUTTER } from '../internal/chart-style';
import { type ChartFormat, useChartFormat } from '../internal/use-chart-format';
import { useChartText } from '../internal/use-chart-text';
import { ChartLines } from './chart-lines';

/** A series drawn as a line. A plain `ChartSeries` is one. */
export interface LineChartSeries<TDatum> extends ChartSeries<TDatum> {
  /**
   * Dashes the line and its swatch, for a goal or an estimate beside measured values.
   *
   * @default false
   */
  dashed?: boolean;
}

export interface LineChartOptions<TDatum> extends Omit<
  PrimitiveUseLineChartOptions<TDatum>,
  'series' | 'formatCategory' | 'formatValue' | 'messages'
> {
  /** One line each, the first on top. Define it at module level or memoize it. */
  series: readonly LineChartSeries<TDatum>[];
  /** Formats a value. `place` is `'axis'` for a tick and `'tooltip'` for a tooltip row and announcements. */
  formatValue?: (value: number, place: ChartFormatPlace) => string;
  /**
   * Formats a category key. The `'tooltip'` form also names the period in announcements. Default:
   * a UTC date key such as `2026-01-05` as a date, any other key as is
   */
  formatCategory?: (key: string, place: ChartFormatPlace) => string;
  /** Renders the tooltip body. Return null to hide it. Default: `LineChart.TooltipContent` with the rows */
  tooltip?: (tooltip: ChartTooltipData<ChartActive<TDatum>>) => React.ReactNode;
}

/** Room for a dot at the edge of a plot without an axis there. */
const DOT_ROOM = 4;
/** Room for the upper half of the top value label. */
const LABEL_ROOM = 8;

/** Fits a `100%` label, which the bar chart's gutter cuts off. */
const PERCENT_GUTTER = 48;

const NO_COLORS: readonly string[] = [];

/** One row per series with a value, in series order. */
function tooltipRows<TDatum>(
  series: readonly LineChartSeries<TDatum>[],
  datum: TDatum,
  format: ChartFormat,
): ChartTooltipRow[] {
  return series.flatMap(({ key, label, color, dashed, value: read }) => {
    const value = read(datum);
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return [];
    }
    return [{ key, label, color, swatch: dashed ? 'dashed' : 'line', value: format.value(value, 'tooltip') }];
  });
}

/** The headless line chart, plus the legend, formatting and tooltip the styled parts read. */
export function useLineChart<TDatum>(
  options: Omit<LineChartOptions<TDatum>, 'tooltip'>,
  axes: ChartAxes,
  renderTooltip: (tooltip: ChartTooltipData<ChartActive<TDatum>>) => React.ReactNode,
): { chart: LineChartInstance<TDatum>; style: ChartStyle } {
  const { data, index, series, formatValue, formatCategory, margin, ...selection } = options;
  const format = useChartFormat({ formatValue, formatCategory });
  const text = useChartText(format);
  const chart = Primitive.useLineChart({
    ...selection,
    ...text,
    data,
    index,
    series,
    margin: {
      top: axes.y ? LABEL_ROOM : DOT_ROOM,
      right: DOT_ROOM,
      bottom: axes.x ? X_AXIS_GUTTER : DOT_ROOM,
      left: axes.y ? PERCENT_GUTTER : DOT_ROOM,
      ...margin,
    },
  });

  const legend = React.useMemo((): readonly ChartLegendItem[] => {
    assertUniqueKeys(series);
    return series.map(({ key, label, color, description, dashed }) => ({
      key,
      label,
      color,
      description,
      swatch: dashed ? 'dashed' : 'line',
    }));
  }, [series]);
  const active = chart.selected;
  const tooltipData = React.useMemo(
    (): ChartTooltipData<ChartActive<TDatum>> | null =>
      active && {
        active,
        heading: format.category(active.category, 'tooltip'),
        metrics: [],
        rows: tooltipRows(series, active.datum, format),
      },
    [active, format, series],
  );
  const tooltip = tooltipData ? renderTooltip(tooltipData) : null;
  const empty = data.length === 0;
  const activatable = selection.onActivate !== undefined;
  const style = React.useMemo(
    (): ChartStyle => ({
      type: 'line',
      marks: ChartLines,
      colors: NO_COLORS,
      legend,
      format,
      empty,
      activatable,
      tooltip,
    }),
    [activatable, empty, format, legend, tooltip],
  );
  return { chart, style };
}
