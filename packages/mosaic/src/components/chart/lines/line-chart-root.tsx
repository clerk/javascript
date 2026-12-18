'use client';

import React from 'react';

import { renderTooltipContent } from '../chart';
import { ChartFrame, type ChartFrameProps, ChartPlot } from '../chart-root';
import { useAxisGutters } from '../internal/chart-style';
import { ChartLines } from './chart-lines';
import { type LineChartOptions, useLineChart } from './use-line-chart';

export type LineChartRootProps<TDatum> = Omit<ChartFrameProps, 'onRenderError'> & LineChartOptions<TDatum>;

/**
 * A line chart. Without children it draws the legend, a grid, the lines, both axes and a tooltip;
 * with children, place `LineChart.Legend` and `LineChart.Plot` yourself.
 */
// eslint-disable-next-line typescript/consistent-type-assertions -- The ref wrapper drops the row type parameter, which `data` sets for `series` and `tooltip`.
export const LineChartRoot = React.forwardRef<HTMLDivElement, LineChartRootProps<unknown>>(
  function LineChartRootImpl(props, ref) {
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
      zoom,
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
            <LineChartRoot
              aria-label={frame['aria-label']}
              data={data}
              index={index}
              series={series}
              height='100%'
            >
              <ChartPlot>
                <ChartLines />
              </ChartPlot>
            </LineChartRoot>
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
) as <TDatum>(props: LineChartRootProps<TDatum> & { ref?: React.Ref<HTMLDivElement> }) => React.ReactElement | null;
