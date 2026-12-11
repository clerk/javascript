import { createContext, useContext } from 'react';

import { ChartContext } from '../chart-context';
import type { CartesianChartInstance, ChartInstance } from '../types';
import type { BarStyleElement } from './bar-canvas';
import type { BarGeometry, PreparedStackedBars, StackedBarLayout } from './bar-layout';
import type { ActiveBar, BarCategory, BarIdentity, BarSelection } from './types';

/** Only `useBarChart` sets it, so a chart that carries it came from `useBarChart`. */
export const BAR_LAYOUT: unique symbol = Symbol('bar layout');

/** What the bar marks paint from. Read by the bar parts only. */
export type BarLayout<TDatum> = Readonly<{
  prepared: PreparedStackedBars<TDatum>;
  projection: StackedBarLayout<TDatum>['projection'];
  isBarActive: ((bar: BarIdentity<TDatum>) => boolean) | undefined;
  bar: BarStyleElement | null;
  /** Registers the `Chart.Bar` element whose computed `color` paints bars. */
  setBar: (element: BarStyleElement | null) => void;
  geometry: BarGeometry;
  pixelRatio: number;
}>;

/** The measured layout and selection of one stacked bar chart, returned by `Chart.useBarChart`. */
export type BarChartInstance<TDatum = unknown> = CartesianChartInstance<ActiveBar<TDatum>, BarSelection, BarCategory> &
  Readonly<{ [BAR_LAYOUT]: BarLayout<TDatum> }>;

function isBarChart(chart: ChartInstance): chart is BarChartInstance {
  return BAR_LAYOUT in chart;
}

export function useBarChartContext(part: string) {
  const context = useContext(ChartContext);
  if (!context) {
    throw new Error(`<Chart.${part}> must be used within <Chart.Root>`);
  }
  const { chart, ariaLabel } = context;
  if (!isBarChart(chart)) {
    throw new Error(`<Chart.${part}> needs a chart from Chart.useBarChart`);
  }
  return { chart, layout: chart[BAR_LAYOUT], ariaLabel };
}

export interface BarsContextValue {
  /** Registers the `Chart.ProjectionOutline` element whose computed stroke outlines the projection. */
  setProjectionOutline: (element: BarStyleElement | null) => void;
}

export const BarsContext = createContext<BarsContextValue | null>(null);

export function useBarsContext(part: string) {
  const context = useContext(BarsContext);
  if (!context) {
    throw new Error(`<Chart.${part}> must be used within <Chart.Bars>`);
  }
  return context;
}
