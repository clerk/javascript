'use client';

import React from 'react';

import { useMessages } from '../../../localization/context';
import {
  type ActiveBar,
  type BarChartInstance,
  Chart as Primitive,
  type UseBarChartOptions as PrimitiveUseBarChartOptions,
} from '../../../primitives/chart';
import type { ChartFormatPlace, ChartLegendItem, ChartSeries } from '../chart-series';
import type { ChartStyle, ChartTooltipData } from '../internal/chart-style';
import { bridgeSeries } from '../internal/series-bridge';
import { useChartFormat } from '../internal/use-chart-format';
import {
  barActivity,
  type BarChartHighlight,
  type BarChartProjection,
  barTooltip,
  categoryGapFor,
} from './bar-tooltip';

export interface BarChartOptions<TDatum> extends Omit<
  PrimitiveUseBarChartOptions<TDatum>,
  'series' | 'projection' | 'isBarActive' | 'formatCategory' | 'formatValue' | 'messages'
> {
  /** Stack order, bottom first. Define it at module level or memoize it. */
  series: readonly ChartSeries<TDatum>[];
  /** A projected total for one row, drawn when it rises above the row. `label` names it in the legend and tooltip. */
  projection?: BarChartProjection;
  /**
   * The bars that keep full strength. Every other bar is dimmed with an opaque mix toward
   * `--cl-color-surface`. Without it no bar is dimmed.
   */
  highlight?: BarChartHighlight | null;
  /** Formats a value. `place` is `'axis'` for a tick and `'tooltip'` for a tooltip row and announcements. */
  formatValue?: (value: number, place: ChartFormatPlace) => string;
  /**
   * Formats a category key. The `'tooltip'` form also names the period in announcements. Default:
   * a UTC date key such as `2026-01-05` as a date, any other key as is
   */
  formatCategory?: (key: string, place: ChartFormatPlace) => string;
  /** Renders the tooltip body. Return null to hide it. Default: `BarChart.TooltipContent` with the rows */
  tooltip?: (tooltip: ChartTooltipData<ActiveBar<TDatum>>) => React.ReactNode;
}

/** Which axes `BarChart.Plot` draws, so the margin leaves room only for those. */
type AxisGutters = Readonly<{ x: boolean; y: boolean }>;

const TOP_MARGIN = 8;
const X_AXIS_GUTTER = 32;
const Y_AXIS_GUTTER = 44;

const PROJECTION_COLOR = 'var(--cl-color-foreground-secondary)';

/**
 * Top to bottom as the bars draw: the stack above zero from its top, then the `negative` series
 * from the zero line down, which is the order the tooltip lists a period's rows in.
 */
function legendOrder<TDatum>(series: readonly ChartSeries<TDatum>[]): ChartLegendItem[] {
  return [...series.filter(entry => !entry.negative).reverse(), ...series.filter(entry => entry.negative)];
}

/** The headless bar chart, plus the colors, legend, formatting and tooltip the styled parts read. */
export function useBarChart<TDatum>(
  options: Omit<BarChartOptions<TDatum>, 'tooltip'>,
  axes: AxisGutters,
  renderTooltip: (tooltip: ChartTooltipData<ActiveBar<TDatum>>) => React.ReactNode,
): { chart: BarChartInstance<TDatum>; style: ChartStyle } {
  const { data, index, series, projection, highlight, formatValue, formatCategory, categoryGap, margin, ...selection } =
    options;
  const bridge = React.useMemo(() => bridgeSeries(series), [series]);
  const format = useChartFormat({ formatValue, formatCategory });

  const { category, section, series: highlightSeries } = highlight ?? {};
  const isBarActive = React.useMemo(
    () => barActivity(bridge, index, { category, section, series: highlightSeries }),
    [bridge, index, category, section, highlightSeries],
  );
  const projectionCategory = projection?.category;
  const projectionIndex = React.useMemo(
    () =>
      projectionCategory === undefined
        ? -1
        : data.findIndex((datum, position) => index(datum, position) === projectionCategory),
    [data, index, projectionCategory],
  );
  const projectionValue = projection?.value;
  const projectionLabel = projection?.label;
  const projectionDescription = projection?.description;
  const projected = React.useMemo(
    () =>
      projectionIndex === -1 || projectionValue === undefined
        ? undefined
        : { datumIndex: projectionIndex, value: projectionValue, label: projectionLabel },
    [projectionIndex, projectionLabel, projectionValue],
  );

  const announceCategory = React.useCallback((key: string) => format.category(key, 'tooltip'), [format]);
  const announceValue = React.useCallback((value: number) => format.value(value, 'tooltip'), [format]);
  const text = useMessages('chart');
  const chart = Primitive.useBarChart({
    ...selection,
    data,
    index,
    series: bridge.positioned,
    projection: projected,
    isBarActive,
    categoryGap: categoryGap ?? categoryGapFor(data.length),
    margin: {
      top: TOP_MARGIN,
      right: 0,
      bottom: axes.x ? X_AXIS_GUTTER : 0,
      left: axes.y ? Y_AXIS_GUTTER : 0,
      ...margin,
    },
    formatCategory: announceCategory,
    formatValue: announceValue,
    messages: {
      navigate: text.keyboardNavigate,
      vertical: text.keyboardSections,
      activate: text.keyboardActivate,
      dismiss: text.keyboardDismiss,
      noValues: text.noValues,
      positiveValues: text.positiveValues,
      negativeValues: text.negativeValues,
      projected: text.projected,
    },
  });

  const legendProjection = projected?.label;
  const legend = React.useMemo(
    (): readonly ChartLegendItem[] =>
      legendProjection === undefined
        ? legendOrder(series)
        : [
            ...legendOrder(series),
            {
              key: 'projection',
              label: legendProjection,
              description: projectionDescription,
              color: PROJECTION_COLOR,
              swatch: 'dashed',
            },
          ],
    [legendProjection, projectionDescription, series],
  );
  const active = chart.selected;
  const tooltipData = React.useMemo(
    () => (active ? barTooltip({ active, series, projection: projected, format }) : null),
    [active, series, projected, format],
  );
  const tooltip = tooltipData ? renderTooltip(tooltipData) : null;
  const empty = data.length === 0;
  const activatable = selection.onActivate !== undefined;
  const style = React.useMemo(
    (): ChartStyle => ({ type: 'bar', colors: bridge.colors, legend, format, empty, activatable, tooltip }),
    [activatable, bridge.colors, empty, format, legend, tooltip],
  );
  return { chart, style };
}
