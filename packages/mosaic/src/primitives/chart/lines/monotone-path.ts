/*!
 * The tangents follow `curveMonotoneX` in d3-shape 3.2.0.
 *
 * Copyright 2010-2026 Mike Bostock
 *
 * Permission to use, copy, modify, and/or distribute this software for any purpose
 * with or without fee is hereby granted, provided that the above copyright notice
 * and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
 * REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
 * FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
 * INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
 * OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
 * TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
 * THIS SOFTWARE.
 */

import type { ChartPoint } from '../types';

const sign = (value: number) => (value < 0 ? -1 : 1);

// A plot with no width puts every point on one x.
const slope = (from: ChartPoint, to: ChartPoint) => (to.x === from.x ? 0 : (to.y - from.y) / (to.x - from.x));

/** The tangent at an inner point, flat at a peak or a valley so the curve never passes a value. */
function innerTangent(before: ChartPoint, point: ChartPoint, after: ChartPoint) {
  const widthBefore = point.x - before.x;
  const widthAfter = after.x - point.x;
  const slopeBefore = slope(before, point);
  const slopeAfter = slope(point, after);
  const weighted = (slopeBefore * widthAfter + slopeAfter * widthBefore) / (widthBefore + widthAfter);
  return (
    (sign(slopeBefore) + sign(slopeAfter)) *
      Math.min(Math.abs(slopeBefore), Math.abs(slopeAfter), 0.5 * Math.abs(weighted)) || 0
  );
}

const round = (value: number) => Math.round(value * 1000) / 1000;
const at = (x: number, y: number) => `${round(x)},${round(y)}`;

/** The SVG path of a monotone curve through `points`, which run left to right. Empty below two points. */
export function monotonePath(points: readonly ChartPoint[]): string {
  const [first, second] = points;
  if (!first || !second) {
    return '';
  }
  if (points.length === 2) {
    return `M${at(first.x, first.y)}L${at(second.x, second.y)}`;
  }
  const inner = points.slice(1, -1).map((point, i) => innerTangent(points[i] ?? point, point, points[i + 2] ?? point));
  const endTangent = (from: ChartPoint, to: ChartPoint, neighbour: number) => (3 * slope(from, to) - neighbour) / 2;
  const tangents = [
    endTangent(first, second, inner[0] ?? 0),
    ...inner,
    endTangent(points.at(-2) ?? first, points.at(-1) ?? second, inner.at(-1) ?? 0),
  ];
  const segments = points.slice(1).map((to, i) => {
    const from = points[i] ?? to;
    const third = (to.x - from.x) / 3;
    const leaving = at(from.x + third, from.y + third * (tangents[i] ?? 0));
    const arriving = at(to.x - third, to.y - third * (tangents[i + 1] ?? 0));
    return `C${leaving},${arriving},${at(to.x, to.y)}`;
  });
  return `M${at(first.x, first.y)}${segments.join('')}`;
}
