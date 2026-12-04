import React from 'react';

import type { ChartActive, ChartInstance } from '../../../primitives/chart';
import type { ChartLegendItem, ChartTooltipMetric, ChartTooltipRow } from '../chart-series';
import type { ChartFormat } from './use-chart-format';

/** What a tooltip shows for the selection. Everything but `active` spreads into `BarChart.TooltipContent`. */
export interface ChartTooltipData<TActive extends ChartActive = ChartActive> {
  active: TActive;
  heading: string;
  metrics: readonly ChartTooltipMetric[];
  /** The selected section's series with a value, top of the stack first. */
  rows: readonly ChartTooltipRow[];
}

/** What the styled parts read beyond the headless chart. A styled chart type computes it. */
export interface ChartStyle {
  /** Reflected as `data-chart` on the root. */
  type: 'bar';
  /** `colors[i]` is the value of `--_cl-chart-series-<i>` on the root. */
  colors: readonly string[];
  /** The series, then a labelled projection. */
  legend: readonly ChartLegendItem[];
  format: ChartFormat;
  empty: boolean;
  activatable: boolean;
  /** The tooltip body for the current selection, or null to hide the tooltip. */
  tooltip: React.ReactNode;
}

/** An axis that takes room beside the plot. */
export type ChartAxis = 'x' | 'y';

export interface ChartStyleContextValue {
  chart: ChartInstance;
  style: ChartStyle;
  ariaLabel: string;
  /** Reserves the axis gutter while the returned cleanup has not run. */
  registerAxis: (axis: ChartAxis) => () => void;
}

export const ChartStyleContext = React.createContext<ChartStyleContextValue | null>(null);

/** True inside `BarChart.Plot`, which renders the headless root the drawn parts need. */
export const ChartPlotContext = React.createContext(false);

/** For a part that reads the chart, such as `BarChart.Legend`. */
export function useChartStyle(part: string): ChartStyleContextValue {
  const context = React.useContext(ChartStyleContext);
  if (!context) {
    throw new Error(`<${part}> must be used within a chart root, such as <BarChart.Root>`);
  }
  return context;
}

/** For a part drawn on the plot, such as `BarChart.Grid`. */
export function usePlotStyle(part: string): ChartStyleContextValue {
  const context = useChartStyle(part);
  if (!React.useContext(ChartPlotContext)) {
    throw new Error(`<${part}> must be used within <BarChart.Plot>`);
  }
  return context;
}

/**
 * Which axes are mounted, so the plot leaves room only for those. An axis registers in a layout
 * effect, so the margin settles before the first paint.
 */
export function useAxisGutters() {
  const [counts, setCounts] = React.useState<Readonly<Record<ChartAxis, number>>>({ x: 0, y: 0 });
  const registerAxis = React.useCallback((axis: ChartAxis) => {
    setCounts(current => ({ ...current, [axis]: current[axis] + 1 }));
    return () => setCounts(current => ({ ...current, [axis]: current[axis] - 1 }));
  }, []);
  return { x: counts.x > 0, y: counts.y > 0, registerAxis };
}
