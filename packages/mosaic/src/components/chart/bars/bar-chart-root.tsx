'use client';

import React from 'react';

import { ChartTooltipContent } from '../chart';
import { ChartFrame, type ChartFrameProps } from '../chart-root';
import { type ChartTooltipData, useAxisGutters } from '../internal/chart-style';
import { type BarChartOptions, useBarChart } from './use-bar-chart';

export type BarChartRootProps<TDatum> = ChartFrameProps & BarChartOptions<TDatum>;

function renderTooltipContent({ heading, metrics, rows }: ChartTooltipData) {
  return (
    <ChartTooltipContent
      heading={heading}
      metrics={metrics}
      rows={rows}
    />
  );
}

/**
 * A stacked bar chart. Without children it draws the legend, a grid, the bars, both axes and a
 * tooltip; with children, place `BarChart.Legend` and `BarChart.Plot` yourself.
 */
// eslint-disable-next-line typescript/consistent-type-assertions -- The ref wrapper drops the row type parameter, which `data` sets for `series` and `tooltip`.
export const BarChartRoot = React.forwardRef<HTMLDivElement, BarChartRootProps<unknown>>(
  function BarChartRoot(props, ref) {
    const {
      data,
      index,
      series,
      projection,
      highlight,
      formatValue,
      formatCategory,
      categoryGap,
      margin,
      tooltip = renderTooltipContent,
      selection,
      defaultSelection,
      onSelectionChange,
      onActivate,
      disabled,
      ...frame
    } = props;
    const { x, y, registerAxis } = useAxisGutters();
    const { chart, style } = useBarChart(
      {
        data,
        index,
        series,
        projection,
        highlight,
        formatValue,
        formatCategory,
        categoryGap,
        margin,
        selection,
        defaultSelection,
        onSelectionChange,
        onActivate,
        disabled,
      },
      { x, y },
      tooltip,
    );
    return (
      <ChartFrame
        {...frame}
        chart={chart}
        chartStyle={style}
        registerAxis={registerAxis}
        forwardedRef={ref}
      />
    );
  },
) as <TDatum>(props: BarChartRootProps<TDatum> & { ref?: React.Ref<HTMLDivElement> }) => React.ReactElement | null;
