'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../../utils';
import { useRequiredContext } from '../../utils/context';
import { ChartContext, hasArea } from '../chart-context';
import type { ChartInstance } from '../types';
import type { ChartLineItem, LineChartInstance } from './types';

export type ChartLinesProps = Omit<ComponentProps<'svg'>, 'children'> & {
  /** Renders the marks, usually a `Chart.Line` and its `Chart.Dot`s per entry. Later entries paint on top. */
  children?: (lines: readonly ChartLineItem[]) => React.ReactNode;
};

function isLineChart(chart: ChartInstance): chart is LineChartInstance {
  return 'lines' in chart;
}

export const ChartLines = React.forwardRef<SVGSVGElement, ChartLinesProps>(function ChartLines(props, ref) {
  const { children, render, ...otherProps } = props;
  const { chart, ariaLabel } = useRequiredContext(ChartContext, 'Chart.Root');
  if (!isLineChart(chart)) {
    throw new Error('<Chart.Lines> needs a chart from Chart.useLineChart');
  }
  const { size, lines } = chart;

  const ownProps = {
    role: 'img',
    'aria-label': ariaLabel,
    width: size.width,
    height: size.height,
    style: { position: 'absolute', inset: 0, display: 'block', pointerEvents: 'none' },
    children: children?.(lines),
  } satisfies DefaultProps<'svg'>;

  return useRender({
    defaultTagName: 'svg',
    render,
    ref,
    enabled: hasArea(size),
    props: mergeProps<'svg'>(ownProps, otherProps),
  });
});
