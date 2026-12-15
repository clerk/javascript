import type { CartesianChartInstance, ChartMargin, ChartPlot, ChartSize } from '../types';
import { type Domain, linearScale, niceDomain, ticks } from './scales';

const Y_TICK_COUNT = 5;

/** The plot rectangle inside the margin, empty when the margin leaves no room. */
export function plotArea(size: ChartSize, margin: ChartMargin): ChartPlot {
  return {
    x: margin.left,
    y: margin.top,
    width: Math.max(0, size.width - margin.left - margin.right),
    height: Math.max(0, size.height - margin.top - margin.bottom),
  };
}

/** A value axis over `extent`, widened to contain zero and then to round ticks at both ends. */
export function valueAxis(extent: Domain, plot: ChartPlot): Pick<CartesianChartInstance, 'scaleY' | 'yTicks'> {
  const min = Math.min(0, extent[0]);
  const max = Math.max(0, extent[1]);
  const domain = niceDomain([min, min === max ? min + 1 : max], Y_TICK_COUNT);
  const scaleY = linearScale(domain, [plot.y + plot.height, plot.y]);
  return { scaleY, yTicks: ticks(domain, Y_TICK_COUNT).map(value => ({ value, y: scaleY(value) })) };
}
