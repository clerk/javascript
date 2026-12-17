'use client';

import React from 'react';

import { renderTooltipContent } from '../chart';
import { ChartFrame, type ChartFrameProps, ChartPlot } from '../chart-root';
import { useAxisGutters } from '../internal/chart-style';
import { ChartBars } from './chart-bars';
import { type BarChartOptions, useBarChart } from './use-bar-chart';

export type BarChartRootProps<TDatum> = ChartFrameProps & BarChartOptions<TDatum>;

/**
 * A stacked bar chart. Without children it draws the legend, a grid, the bars, both axes and a
 * tooltip; with children, place `BarChart.Legend` and `BarChart.Plot` yourself.
 */
// eslint-disable-next-line typescript/consistent-type-assertions -- The ref wrapper drops the row type parameter, which `data` sets for `series` and `tooltip`.
export const BarChartRoot = React.forwardRef<HTMLDivElement, BarChartRootProps<unknown>>(
  function BarChartRootImpl(props, ref) {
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
      zoom,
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
        zoom,
      },
      { x, y },
      tooltip,
    );
    return (
      <ChartFrame
        {...frame}
        overview={
          chart.zoom && data.length > 0 ? (
            <BarChartRoot
              aria-label={frame['aria-label']}
              data={data}
              index={index}
              series={series}
              height='100%'
              projection={projection}
              categoryGap={categoryGap}
            >
              <ChartPlot>
                <ChartBars />
              </ChartPlot>
            </BarChartRoot>
          ) : null
        }
        disabled={disabled}
        chart={chart}
        chartStyle={style}
        registerAxis={registerAxis}
        forwardedRef={ref}
      />
    );
  },
) as <TDatum>(props: BarChartRootProps<TDatum> & { ref?: React.Ref<HTMLDivElement> }) => React.ReactElement | null;
