import type { BarSection } from '../../../primitives/chart';
import type { ChartLegendItem, ChartSeries } from '../chart-series';

export type SidedSeries<TDatum> = Readonly<{
  series: ChartSeries<TDatum>;
  side: BarSection;
}>;

function isPositive(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function sideSeries<TDatum>(
  data: readonly TDatum[],
  series: readonly ChartSeries<TDatum>[],
): readonly SidedSeries<TDatum>[] {
  return series.map(entry => ({
    series: entry,
    side: data.some(datum => isPositive(entry.value(datum))) ? 'positive' : 'negative',
  }));
}

/**
 * Top to bottom as the bars draw: the stack above zero from its top, then the series with no
 * positive value from the zero line down, which is the order the tooltip lists a period's rows in.
 */
export function legendOrder<TDatum>(series: readonly SidedSeries<TDatum>[]): ChartLegendItem[] {
  const above = series.filter(entry => entry.side === 'positive').reverse();
  const below = series.filter(entry => entry.side === 'negative');
  return [...above, ...below].map(entry => entry.series);
}
