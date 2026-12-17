import type { CartesianChartInstance, ChartActive, ChartPoint, ChartSelection } from '../types';

export type LineSeries<TDatum> = Readonly<{
  key: string;
  /** Names the series in announcements. Default: `key` */
  label?: string;
  /** A missing or non-finite value leaves a gap in the line. */
  value: (datum: TDatum) => number | null | undefined;
}>;

/** A value marked with a dot: one the line would not show on its own, or the selected one. */
export type ChartDotItem = ChartPoint &
  Readonly<{
    /** The category key. */
    key: string;
    /** True at the selected category. */
    active: boolean;
  }>;

/** One series, laid out. */
export type ChartLineItem = Readonly<{
  /** The series key. */
  key: string;
  /** The `d` of the line, with a subpath per unbroken run of values. Empty when no two neighbours have values. */
  path: string;
  /**
   * In category order: each value with no neighbour, the last value of a line that stops before the
   * final category, and the value at the selected category.
   */
  dots: readonly ChartDotItem[];
}>;

/** The measured layout and selection of one line chart, returned by `Chart.useLineChart`. */
export type LineChartInstance<TDatum = unknown> = CartesianChartInstance<ChartActive<TDatum>, ChartSelection> &
  Readonly<{
    /** One entry per series, in order. */
    lines: readonly ChartLineItem[];
  }>;
