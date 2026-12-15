'use client';

import React from 'react';

import { renderTooltipContent } from '../chart';
import { ChartFrame, type ChartFrameProps } from '../chart-root';
import { useAxisGutters } from '../internal/chart-style';
import { type LineChartOptions, useLineChart } from './use-line-chart';

export type LineChartRootProps<TDatum> = Omit<ChartFrameProps, 'onRenderError'> & LineChartOptions<TDatum>;

/**
 * A line chart. Without children it draws the legend, a grid, the lines, both axes and a tooltip;
 * with children, place `LineChart.Legend` and `LineChart.Plot` yourself.
 */
// eslint-disable-next-line typescript/consistent-type-assertions -- The ref wrapper drops the row type parameter, which `data` sets for `series` and `tooltip`.
export const LineChartRoot = React.forwardRef<HTMLDivElement, LineChartRootProps<unknown>>(
  function LineChartRoot(props, ref) {
    const {
      data,
      index,
      series,
      formatValue,
      formatCategory,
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
    const { chart, style } = useLineChart(
      {
        data,
        index,
        series,
        formatValue,
        formatCategory,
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
) as <TDatum>(props: LineChartRootProps<TDatum> & { ref?: React.Ref<HTMLDivElement> }) => React.ReactElement | null;
