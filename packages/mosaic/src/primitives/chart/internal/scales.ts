/*!
 * The tick, nice, linear and band math follows d3-array 3.2.5 and d3-scale 4.0.2.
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

export type Domain = readonly [number, number];

const e10 = Math.sqrt(50);
const e5 = Math.sqrt(10);
const e2 = Math.sqrt(2);

/**
 * Steps of 1, 2 or 5 times a power of ten. A negative `increment` is the inverse of a fractional
 * step, so ticks divide whole numbers instead of multiplying by a rounded fraction.
 */
function tickSpec(start: number, stop: number, count: number): [first: number, last: number, increment: number] {
  const step = (stop - start) / Math.max(0, count);
  const power = Math.floor(Math.log10(step));
  const error = step / Math.pow(10, power);
  const factor = error >= e10 ? 10 : error >= e5 ? 5 : error >= e2 ? 2 : 1;
  const spec =
    power < 0
      ? fractionalSpec(start, stop, Math.pow(10, -power) / factor)
      : wholeSpec(start, stop, Math.pow(10, power) * factor);
  if (spec[1] < spec[0] && 0.5 <= count && count < 2) {
    return tickSpec(start, stop, count * 2);
  }
  return spec;
}

/** The ticks `n / inverse` inside `[start, stop]`, with the increment negated to mark it inverted. */
function fractionalSpec(start: number, stop: number, inverse: number): [number, number, number] {
  let first = Math.round(start * inverse);
  let last = Math.round(stop * inverse);
  if (first / inverse < start) {
    ++first;
  }
  if (last / inverse > stop) {
    --last;
  }
  return [first, last, -inverse];
}

/** The ticks `n * increment` inside `[start, stop]`. */
function wholeSpec(start: number, stop: number, increment: number): [number, number, number] {
  let first = Math.round(start / increment);
  let last = Math.round(stop / increment);
  if (first * increment < start) {
    ++first;
  }
  if (last * increment > stop) {
    --last;
  }
  return [first, last, increment];
}

/** About `count` round values from `start` to `stop`, both inclusive. Expects `start <= stop`. */
export function ticks([start, stop]: Domain, count: number): number[] {
  if (!(count > 0)) {
    return [];
  }
  if (start === stop) {
    return [start];
  }
  const [first, last, increment] = tickSpec(start, stop, count);
  if (!(last >= first)) {
    return [];
  }
  return Array.from({ length: last - first + 1 }, (_, i) =>
    increment < 0 ? (first + i) / -increment : (first + i) * increment,
  );
}

/**
 * Widens the domain to round values that `ticks` then lands on at both ends. Expects `start <= stop`.
 * Keeps the domain as given when the tick step does not settle within ten rounds.
 */
export function niceDomain(domain: Domain, count: number): Domain {
  let [start, stop] = domain;
  let previous: number | undefined;
  for (let attempt = 0; attempt < 10; attempt++) {
    const increment = tickSpec(start, stop, count)[2];
    if (increment === previous) {
      return [start, stop];
    }
    if (increment > 0) {
      start = Math.floor(start / increment) * increment;
      stop = Math.ceil(stop / increment) * increment;
    } else if (increment < 0) {
      start = Math.ceil(start * increment) / increment;
      stop = Math.floor(stop * increment) / increment;
    } else {
      break;
    }
    previous = increment;
  }
  return domain;
}

/** Maps the domain onto the range in a straight line. Expects `domain[0] < domain[1]`; the range may run either way. */
export function linearScale([d0, d1]: Domain, [r0, r1]: Domain) {
  return (value: number) => {
    const t = (value - d0) / (d1 - d0);
    return r0 * (1 - t) + r1 * t;
  };
}

type BandOptions = Readonly<{
  /** The gap between bands, as a fraction of the step from one band to the next. */
  paddingInner: number;
  /** The space before the first band and after the last, as a fraction of the step. */
  paddingOuter: number;
}>;

/**
 * Splits `[start, stop]` into equal bands, one per distinct key in order, centered in the range.
 * `x` returns undefined for a key that has no band.
 */
export function bandScale(keys: readonly string[], [start, stop]: Domain, { paddingInner, paddingOuter }: BandOptions) {
  const positions = new Map<string, number>();
  for (const key of keys) {
    if (!positions.has(key)) {
      positions.set(key, positions.size);
    }
  }
  const count = positions.size;
  const step = (stop - start) / Math.max(1, count - paddingInner + paddingOuter * 2);
  const first = start + (stop - start - step * (count - paddingInner)) * 0.5;
  return {
    bandwidth: step * (1 - paddingInner),
    x: (key: string) => {
      const position = positions.get(key);
      return position === undefined ? undefined : first + step * position;
    },
  };
}
