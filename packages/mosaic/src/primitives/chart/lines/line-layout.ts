import { plotArea, valueAxis } from '../internal/cartesian';
import { bandScale } from '../internal/scales';
import type { ChartCategory, ChartMargin, ChartPoint, ChartSize } from '../types';
import { monotonePath } from './monotone-path';
import type { ChartLineItem, LineSeries } from './types';

type PrepareOptions<TDatum> = Readonly<{
  data: readonly TDatum[];
  series: readonly LineSeries<TDatum>[];
  index: (datum: TDatum, index: number) => string;
}>;

/** The values of one series by datum index. Null is a gap. */
type PreparedLine = Readonly<{ key: string; label: string; values: readonly (number | null)[] }>;

export type PreparedLines = Readonly<{
  indexes: readonly string[];
  lines: readonly PreparedLine[];
  extent: readonly [number, number];
}>;

export function prepareLines<TDatum>({ data, series, index }: PrepareOptions<TDatum>): PreparedLines {
  let min = 0;
  let max = 0;
  const lines = series.map(({ key, label = key, value: read }) => ({
    key,
    label,
    values: data.map(datum => {
      const value = read(datum);
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        return null;
      }
      min = Math.min(min, value);
      max = Math.max(max, value);
      return value;
    }),
  }));
  return { indexes: data.map(index), lines, extent: [min, max] };
}

type PlacedPoint = ChartPoint & Readonly<{ datumIndex: number }>;

/** Splits the points at the gaps, into runs a line can connect. */
function unbrokenRuns(points: readonly (PlacedPoint | null)[]) {
  const runs: PlacedPoint[][] = [];
  let run: PlacedPoint[] | null = null;
  for (const point of points) {
    if (!point) {
      run = null;
    } else if (run) {
      run.push(point);
    } else {
      run = [point];
      runs.push(run);
    }
  }
  return runs;
}

/** The values a line would not show on its own: one with no neighbour, and the last one before the data ends early. */
function restingDots(runs: readonly (readonly PlacedPoint[])[], lastIndex: number) {
  const end = runs.at(-1)?.at(-1);
  return new Set(
    runs.flatMap(run =>
      run.flatMap(point =>
        run.length === 1 || (point === end && point.datumIndex < lastIndex) ? [point.datumIndex] : [],
      ),
    ),
  );
}

/** Projects scales, categories, ticks and one path per series for a measured frame. */
export function projectLines(
  { indexes: all, lines, extent }: PreparedLines,
  { size, margin }: Readonly<{ size: ChartSize; margin: ChartMargin }>,
  start = 0,
  end = all.length - 1,
) {
  const indexes = start === 0 && end === all.length - 1 ? all : all.slice(start, end + 1);
  const plot = plotArea(size, margin);
  const { scaleY, yTicks } = valueAxis(extent, plot);
  // Full inner padding leaves a band no width: the first and last points sit on the plot's edges.
  const scaleX = bandScale(indexes, [plot.x, plot.x + plot.width], { paddingInner: 1, paddingOuter: 0 });
  const categories = indexes.map((key, datumIndex): ChartCategory => {
    const x = scaleX.x(key) ?? plot.x;
    return { key, datumIndex: start + datumIndex, center: x, x, width: 0 };
  });
  return {
    plot,
    scaleY,
    yTicks,
    categories,
    lines: lines.map(({ key, values }) => {
      const points = categories.map(({ datumIndex, center }): PlacedPoint | null => {
        const value = values[datumIndex] ?? null;
        return value === null ? null : { datumIndex, x: center, y: scaleY(value) };
      });
      const runs = unbrokenRuns(points);
      return {
        key,
        points,
        path: runs.map(monotonePath).join(''),
        dots: restingDots(runs, end),
      };
    }),
  };
}

export type LineLayout = ReturnType<typeof projectLines>;

/** The lines with their dots, which are the only marks a selection changes. */
export function markSelection(
  { lines, categories }: Pick<LineLayout, 'lines' | 'categories'>,
  selectedIndex: number | undefined,
): ChartLineItem[] {
  return lines.map(({ key, path, points, dots }) => ({
    key,
    path,
    dots: points.flatMap((point, position) => {
      const active = point?.datumIndex === selectedIndex;
      const category = point && (active || dots.has(point.datumIndex)) ? categories[position] : undefined;
      return point && category ? [{ key: category.key, x: point.x, y: point.y, active }] : [];
    }),
  }));
}
