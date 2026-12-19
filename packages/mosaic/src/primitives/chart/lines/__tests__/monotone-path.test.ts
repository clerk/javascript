import { curveMonotoneX, line } from 'd3-shape';
import { describe, expect, it } from 'vitest';

import { monotonePath } from '../monotone-path';

const reference = line<{ x: number; y: number }>()
  .x(point => point.x)
  .y(point => point.y)
  .curve(curveMonotoneX);

const spaced = (values: readonly number[], step = 37.5) => values.map((y, i) => ({ x: 12 + i * step, y }));

describe('monotonePath', () => {
  it.each([
    { name: 'two values', values: [10, 40] },
    { name: 'a peak and a valley', values: [10, 80, 20, 60] },
    { name: 'a plateau', values: [10, 50, 50, 50, 90] },
    { name: 'a steep step beside a shallow one', values: [100, 99, 3, 2.5, 2.4] },
    { name: 'a steady climb', values: [0, 10, 20, 30, 40, 50] },
  ])('draws $name exactly as d3-shape does', ({ values }) => {
    const points = spaced(values);
    expect(monotonePath(points)).toBe(reference(points));
  });

  it('draws unevenly spaced values exactly as d3-shape does', () => {
    const points = [3, 4, 60, 61.5, 200].map((x, i) => ({ x, y: Math.sin(i * 2) * 100 }));
    expect(monotonePath(points)).toBe(reference(points));
  });

  it('draws a finite path when the plot has no width', () => {
    expect(monotonePath(spaced([1, 5, 2], 0))).not.toMatch(/NaN|Infinity/);
  });
});
