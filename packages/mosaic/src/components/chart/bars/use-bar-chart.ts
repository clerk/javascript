'use client';

import React from 'react';

import { useMessages } from '../../../localization/context';
import {
  type ActiveBar,
  type BarChartInstance as PrimitiveBarChartInstance,
  Chart as Primitive,
  type UseBarChartOptions as PrimitiveUseBarChartOptions,
} from '../../../primitives/chart';
import type { ChartFormatPlace, ChartLegendItem, ChartSeries } from '../chart-series';
import { CHART_STYLE, type ChartStyle } from '../internal/chart-style';
import { bridgeSeries } from '../internal/series-bridge';
import { useChartFormat } from '../internal/use-chart-format';
import {
  barActivity,
  type BarChartHighlight,
  type BarChartProjection,
  barTooltip,
  categoryGapFor,
} from './bar-tooltip';

export interface UseBarChartOptions<TDatum> extends Omit<
  PrimitiveUseBarChartOptions<TDatum>,
  'series' | 'projection' | 'isBarActive' | 'formatCategory' | 'formatValue' | 'messages'
> {
  /** Stack order, bottom first. Define it at module level or memoize it. */
  series: readonly ChartSeries<TDatum>[];
  /** A projected total, drawn when it rises above its row. `label` names it in the legend and tooltip. */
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
}

/** A styled stacked bar chart from `Chart.useBarChart`. */
export type BarChartInstance<TDatum = unknown> = PrimitiveBarChartInstance<TDatum> &
  Readonly<{
    /**
     * The entries the chart's legend shows, top to bottom as the bars draw. Pass it to
     * `Chart.Legend items` to place the legend outside `Chart.Root`.
     */
    legend: readonly ChartLegendItem[];
    [CHART_STYLE]: ChartStyle<ActiveBar<TDatum>>;
  }>;

/** Room for the axes the styled parts draw. */
const MARGIN = { top: 8, right: 0, bottom: 32, left: 44 };

const PROJECTION_COLOR = 'var(--cl-color-foreground-secondary)';

/**
 * Top to bottom as the bars draw: the stack above zero from its top, then the `negative` series
 * from the zero line down, which is the order the tooltip lists a period's rows in.
 */
function legendOrder<TDatum>(series: readonly ChartSeries<TDatum>[]): ChartLegendItem[] {
  return [...series.filter(entry => !entry.negative).reverse(), ...series.filter(entry => entry.negative)];
}

/**
 * The headless `Chart.useBarChart` with series colors, a highlight, formatting and the legend and
 * tooltip content the styled parts render. Pass the result to `Chart.Root`.
 */
export function useBarChart<TDatum>(options: UseBarChartOptions<TDatum>): BarChartInstance<TDatum> {
  const { data, index, series, projection, highlight, formatValue, formatCategory, categoryGap, margin, ...selection } =
    options;
  const bridge = React.useMemo(() => bridgeSeries(series), [series]);
  const format = useChartFormat({ formatValue, formatCategory });

  const { category, section, series: highlightSeries } = highlight ?? {};
  const isBarActive = React.useMemo(
    () => barActivity(bridge, index, { category, section, series: highlightSeries }),
    [bridge, index, category, section, highlightSeries],
  );
  const announceCategory = React.useCallback((key: string) => format.category(key, 'tooltip'), [format]);
  const announceValue = React.useCallback((value: number) => format.value(value, 'tooltip'), [format]);
  const text = useMessages('chart');
  const chart = Primitive.useBarChart({
    ...selection,
    data,
    index,
    series: bridge.positioned,
    projection,
    isBarActive,
    categoryGap: categoryGap ?? categoryGapFor(data.length),
    margin: { ...MARGIN, ...margin },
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

  const projectionLabel = projection?.label;
  const projectionDescription = projection?.description;
  const legend = React.useMemo(
    (): readonly ChartLegendItem[] =>
      projectionLabel === undefined
        ? legendOrder(series)
        : [
            ...legendOrder(series),
            {
              key: 'projection',
              label: projectionLabel,
              description: projectionDescription,
              color: PROJECTION_COLOR,
              swatch: 'dashed',
            },
          ],
    [projectionDescription, projectionLabel, series],
  );
  const active = chart.selected;
  const tooltip = React.useMemo(
    () => (active ? barTooltip({ active, series, projection, format }) : null),
    [active, series, projection, format],
  );
  const empty = data.length === 0;
  const activatable = selection.onActivate !== undefined;
  const style = React.useMemo(
    (): ChartStyle<ActiveBar<TDatum>> => ({
      type: 'bar',
      colors: bridge.colors,
      legend,
      format,
      empty,
      activatable,
      tooltip,
    }),
    [activatable, bridge.colors, empty, format, legend, tooltip],
  );
  return { ...chart, legend, [CHART_STYLE]: style };
}
