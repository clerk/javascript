import { afterEach, describe, expect, it } from 'vitest';

import { encodeHeadData, readHeadData } from '../head-data';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CODE_UNIT_POOLS = [
  [0x00, 0x7f],
  [0x80, 0x7ff],
  [0x800, 0xd7ff],
  [0xd800, 0xdfff],
  [0xe000, 0xffff],
] as const;

function randomString(random: () => number) {
  const length = Math.floor(random() * 12);
  let out = '';
  for (let i = 0; i < length; i++) {
    const pick = random();
    if (pick < 0.15) {
      out += String.fromCodePoint(0x10000 + Math.floor(random() * 0xfffff));
    } else if (pick < 0.3) {
      out += '<>"\'`&=/ \n'[Math.floor(random() * 10)];
    } else {
      const [lo, hi] = CODE_UNIT_POOLS[Math.floor(random() * CODE_UNIT_POOLS.length)] ?? CODE_UNIT_POOLS[0];
      out += String.fromCharCode(lo + Math.floor(random() * (hi - lo + 1)));
    }
  }
  return out;
}

function randomJson(random: () => number, depth: number): Json {
  const kind = Math.floor(random() * (depth > 3 ? 4 : 6));
  switch (kind) {
    case 0:
      return null;
    case 1:
      return random() < 0.5;
    case 2:
      return random() < 0.5 ? Math.floor(random() * 2 ** 53) - 2 ** 52 : (random() - 0.5) * 1e300;
    case 3:
      return randomString(random);
    case 4:
      return Array.from({ length: Math.floor(random() * 4) }, () => randomJson(random, depth + 1));
    default: {
      const out: { [key: string]: Json } = {};
      for (let i = Math.floor(random() * 4); i > 0; i--) {
        out[randomString(random)] = randomJson(random, depth + 1);
      }
      return out;
    }
  }
}

function placeInHead(name: string, encoded: string) {
  document.head.innerHTML = `<meta name=${name} content=${encoded}><meta name=after content=x>`;
}

describe('head data encoding properties', () => {
  afterEach(() => {
    document.head.innerHTML = '';
  });

  it('round-trips 500 seeded random JSON values through an unquoted meta attribute, including lone surrogates and astral characters', () => {
    const random = seeded(20261208);
    for (let n = 0; n < 500; n++) {
      const value = randomJson(random, 0);
      const encoded = encodeHeadData(value);
      expect(encoded).toMatch(/^[A-Za-z0-9_-]*$/);
      placeInHead('clerk-property', encoded);
      expect(document.head.children).toHaveLength(2);
      expect(readHeadData('clerk-property')).toEqual(value);
    }
  });

  it('round-trips every lone surrogate code unit', () => {
    for (let unit = 0xd800; unit <= 0xdfff; unit++) {
      const value = { s: `a${String.fromCharCode(unit)}b` };
      placeInHead('clerk-property', encodeHeadData(value));
      expect(readHeadData('clerk-property')).toEqual(value);
    }
  });

  it('reads back undefined when the encoded value is undefined', () => {
    placeInHead('clerk-property', encodeHeadData(undefined));
    expect(document.head.children).toHaveLength(2);
    expect(readHeadData('clerk-property')).toBeUndefined();
  });
});
