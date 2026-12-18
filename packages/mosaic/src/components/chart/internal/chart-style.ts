import React from 'react';

import type { ChartActive, ChartInstance } from '../../../primitives/chart';
import type { ChartLegendItem, ChartTooltipMetric, ChartTooltipRow } from '../chart-series';
import type { ChartFormat } from './use-chart-format';

/** What a tooltip shows for the selection. Everything but `active` spreads into `TooltipContent`. */
export interface ChartTooltipData<TActive extends ChartActive = ChartActive> {
  active: TActive;
  heading: string;
  metrics: readonly ChartTooltipMetric[];
  /** The selected series with a value: for bars the selected section's, top of the stack first, and for lines in series order. */
  rows: readonly ChartTooltipRow[];
}

export type ChartType = 'bar' | 'line';

/** What the styled parts read beyond the headless chart. A styled chart type computes it. */
export interface ChartStyle {
  /** Reflected as `data-chart` on the root. */
  type: ChartType;
  /** The marks layer `Plot` draws without children. */
  marks: React.ComponentType;
  /** `colors[i]` is the value of `--_cl-chart-series-<i>` on the root, for marks styled by position. */
  colors: readonly string[];
  /** The series, then a bar chart's labelled projection. */
  legend: readonly ChartLegendItem[];
  format: ChartFormat;
  empty: boolean;
  activatable: boolean;
  /** The tooltip body for the current selection, or null to hide the tooltip. */
  tooltip: React.ReactNode;
}

/** An axis that takes room beside the plot. */
export type ChartAxis = 'x' | 'y';

/** Which axes the plot draws, so its margin leaves room only for those. */
export type ChartAxes = Readonly<Record<ChartAxis, boolean>>;

export const X_AXIS_GUTTER = 32;
/** Fits a `100%` label in the macOS system font. */
export const Y_AXIS_GUTTER = 48;

export interface ChartStyleContextValue {
  chart: ChartInstance;
  disabled: boolean;
  overview: React.ReactNode;
  style: ChartStyle;
  ariaLabel: string;
  /** Reserves the axis gutter while the returned cleanup has not run. */
  registerAxis: (axis: ChartAxis) => () => void;
}

export const ChartStyleContext = React.createContext<ChartStyleContextValue | null>(null);

/** The chart style inside `Plot`, which renders the headless root the drawn parts need. */
export const ChartPlotContext = React.createContext<ChartStyleContextValue | null>(null);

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
