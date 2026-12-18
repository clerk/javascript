import { createContext, type RefObject } from 'react';

import type { CartesianChartInstance, ChartInstance, ChartSize } from './types';

export interface ChartContextValue {
  chart: ChartInstance;
  ariaLabel: string;
  /** Marks the chart interactive while the returned cleanup has not run. */
  registerInteraction: () => () => void;
}

export const ChartContext = createContext<ChartContextValue | null>(null);

function hasValueAxis(chart: ChartInstance): chart is CartesianChartInstance {
  return 'scaleY' in chart;
}

/** The chart of a part that draws against the value axis, such as `Chart.YAxis`. */
export function assertCartesianChart(chart: ChartInstance, part: string): asserts chart is CartesianChartInstance {
  if (!hasValueAxis(chart)) {
    throw new Error(
      `<Chart.${part}> needs a chart with a value axis, such as one from Chart.useBarChart or Chart.useLineChart`,
    );
  }
}

export function hasArea(size: ChartSize) {
  return size.width > 0 && size.height > 0;
}

export interface SelectionContextValue {
  /** Spans the whole chart, so its client rect anchors the tooltip. */
  chartBoxRef: RefObject<HTMLElement | null>;
  /** Makes the surface focusable while the returned cleanup has not run. */
  registerTooltip: () => () => void;
}

export const SelectionContext = createContext<SelectionContextValue | null>(null);
