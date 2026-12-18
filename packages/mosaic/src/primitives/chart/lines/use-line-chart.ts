'use client';

import React from 'react';

import { useChartFrame, useChartInstance } from '../internal/use-chart-instance';
import type { ChartActive, ChartOptions, ChartSelection } from '../types';
import { resolveZoom } from '../use-zoom';
import { markSelection, prepareLines, projectLines } from './line-layout';
import { lineSelectionModel } from './line-selection';
import type { LineChartInstance, LineSeries } from './types';

export interface UseLineChartOptions<TDatum> extends ChartOptions<ChartSelection, ChartActive<TDatum>> {
  data: readonly TDatum[];
  /** One line each. Memoize it: a new array reads every value again. */
  series: readonly LineSeries<TDatum>[];
  /** Returns a unique, stable category key. Memoize it: a new function reads every value again. */
  index: (datum: TDatum, index: number) => string;
}

/**
 * Measures, lays out and selects a line chart. Pass the result to `Chart.Root`, or render from it
 * directly.
 */
export function useLineChart<TDatum>(options: UseLineChartOptions<TDatum>): LineChartInstance<TDatum> {
  const { data, series, index, formatValue = String } = options;
  const frame = useChartFrame(options.margin);
  const { size, margin } = frame;
  const prepared = React.useMemo(() => prepareLines({ data, series, index }), [data, index, series]);
  const zoom = React.useMemo(() => resolveZoom(options.zoom, prepared.indexes), [options.zoom, prepared.indexes]);
  const start = zoom?.window?.start;
  const end = zoom?.window?.end;
  const layout = React.useMemo(
    () => projectLines(prepared, { size, margin }, start, end),
    [margin, prepared, size, start, end],
  );
  const model = React.useMemo(
    () => lineSelectionModel({ prepared, layout, data, formatValue }),
    [data, formatValue, layout, prepared],
  );
  const instance = useChartInstance({ frame, layout, model, options, zoom });
  const selectedIndex = instance.selected?.datumIndex;
  const lines = React.useMemo(() => markSelection(layout, selectedIndex), [layout, selectedIndex]);

  return { ...instance, scaleY: layout.scaleY, yTicks: layout.yTicks, lines };
}
