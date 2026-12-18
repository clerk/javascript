import { scaleBand, scaleLinear } from 'd3-scale';
import { describe, expect, it } from 'vitest';

import { bandScale, type Domain, linearScale, niceDomain, ticks } from '../scales';

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = seeded(10953);
const magnitude = () => Math.pow(10, Math.floor(random() * 24) - 9);

const fixedDomains: Domain[] = [
  [0, 1],
  [0, 0.3],
  [0, 10],
  [0, 97],
  [-3, 0],
  [-0.1, 1e9],
  [0, 3e-7],
  [-123.456, 0],
  [-17, 42],
  [0, 1e15],
  [1e-12, 2e-12],
  [5, 5],
];

const randomDomains: Domain[] = Array.from({ length: 2000 }, () => {
  const low = random() < 0.4 ? 0 : -random() * magnitude();
  const high = random() < 0.2 ? 0 : random() * magnitude();
  return low === high ? [low, low + 1] : [low, high];
});

const domains = [...fixedDomains, ...randomDomains];
const counts = [1, 2, 3, 5, 7, 10];

describe('niceDomain and ticks', () => {
  it('widen domains and pick ticks exactly as d3-scale does', () => {
    for (const domain of domains) {
      for (const count of counts) {
        const reference = scaleLinear().domain(domain).nice(count);
        const nice = niceDomain(domain, count);
        expect(nice, `nice ${domain.join(',')} / ${count}`).toEqual(reference.domain());
        expect(ticks(nice, count), `ticks ${nice.join(',')} / ${count}`).toEqual(reference.ticks(count));
      }
    }
  });

  it('returns no ticks for a count that is not positive', () => {
    expect(ticks([0, 10], 0)).toEqual([]);
    expect(ticks([0, 10], NaN)).toEqual([]);
  });
});

describe('linearScale', () => {
  it('maps values exactly as d3-scale does, onto an upward or downward range', () => {
    for (const domain of domains.filter(([start, stop]) => start < stop)) {
      const range: Domain = random() < 0.5 ? [300, 12] : [12, 300];
      const scale = linearScale(domain, range);
      const reference = scaleLinear().domain(domain).range(range);
      for (const value of [domain[0], domain[1], 0, (domain[0] + domain[1]) / 2, domain[1] * 2]) {
        expect(scale(value)).toBe(reference(value));
      }
    }
  });
});

describe('bandScale', () => {
  it('places bands exactly as d3-scale does', () => {
    for (let trial = 0; trial < 1000; trial++) {
      const keys = Array.from({ length: Math.floor(random() * 40) }, () => `k${Math.floor(random() * 50)}`);
      const start = random() * 100;
      const range: Domain = [start, start + (random() < 0.1 ? 0 : random() * 2000)];
      const paddingInner = random() * 0.95;
      const paddingOuter = random() * 0.5;
      const scale = bandScale(keys, range, { paddingInner, paddingOuter });
      const reference = scaleBand<string>()
        .domain(keys)
        .range(range)
        .paddingInner(paddingInner)
        .paddingOuter(paddingOuter);
      expect(scale.bandwidth).toBe(reference.bandwidth());
      for (const key of [...keys, 'missing']) {
        expect(scale.x(key)).toBe(reference(key));
      }
    }
  });

  it('gives a repeated key the band of its first occurrence', () => {
    const scale = bandScale(['a', 'b', 'a'], [0, 200], { paddingInner: 0, paddingOuter: 0 });
    expect(scale.bandwidth).toBe(100);
    expect(scale.x('a')).toBe(0);
    expect(scale.x('b')).toBe(100);
  });
});
