import { describe, expect, it } from 'vitest';

import {
  decodePairValue,
  decodeParts,
  decodeValue,
  encodeParts,
  encodeValue,
  formatHash,
  readHash,
  readPair,
  splitHashPairs,
  withPairs,
  withReturnParams,
  writePair,
} from '../url-params';

const awkward = ['a/b', '100%', 'two words', 'a+b', 'a&b', 'a=b', 'a#b', 'a?b', 'åäö', '日本', '%2F'];

describe('encodeParts and decodeParts', () => {
  it.each(awkward)('round-trips %j as one part', value => {
    const parts = ['billing', value];
    expect(decodeParts(encodeParts(parts))).toEqual(parts);
  });

  it('splits on the encoded form, so an encoded slash stays inside its part', () => {
    expect(decodeParts('billing/st%2F1')).toEqual(['billing', 'st/1']);
  });

  it('decodes each part exactly once', () => {
    expect(decodeParts('a%2520b')).toEqual(['a%20b']);
  });

  it('reads the empty segment as no parts', () => {
    expect(decodeParts('')).toEqual([]);
    expect(encodeParts([])).toBe('');
  });

  it('reads a malformed escape as no parts', () => {
    expect(decodeParts('billing/%E0%A4%A')).toEqual([]);
    expect(decodeParts('%')).toEqual([]);
  });

  it('leaves a plus sign as it is', () => {
    expect(decodeParts('a+b')).toEqual(['a+b']);
  });
});

describe('encodeValue and decodeValue', () => {
  it('writes the parts after a slash, which leaves the slashes between them unencoded', () => {
    expect(encodeValue(['billing', 'st/1'])).toBe('/billing/st%2F1');
    expect(encodeValue([])).toBe('/');
  });

  it.each(awkward)('round-trips %j', value => {
    expect(decodeValue(encodeValue(['billing', value]))).toEqual(['billing', value]);
  });

  it('reads a value that does not start with a slash as not a route', () => {
    expect(decodeValue('security')).toBeUndefined();
    expect(decodeValue('')).toBeUndefined();
    expect(decodeValue('https://example.com/x')).toBeUndefined();
  });

  it('reads a value whose slashes were all encoded, as URLSearchParams writes it', () => {
    expect(decodeValue('%2Fbilling%2Fplans')).toEqual(['billing', 'plans']);
    expect(decodeValue('%2f')).toEqual([]);
  });

  it('keeps a plus sign in a path-like value, and reads it as a space in a pair, in either spelling', () => {
    expect(decodeValue('/two+words')).toEqual(['two+words']);
    expect(decodePairValue('/two+words')).toEqual(['two words']);
    expect(decodePairValue('%2Ftwo+words')).toEqual(['two words']);
    expect(decodePairValue(encodeValue(['a+b']))).toEqual(['a+b']);
  });

  it('reads a trailing slash as none, as the pathname does', () => {
    expect(decodeValue('/security/')).toEqual(['security']);
    expect(decodeValue('%2Fsecurity%2F')).toEqual(['security']);
  });
});

describe('readPair', () => {
  it('reads the raw value of the last pair with the name', () => {
    expect(readPair('a=1&route=/billing/st%201&b=2', 'route')).toBe('/billing/st%201');
    expect(readPair('route=/a&route=/b', 'route')).toBe('/b');
  });

  it('reads nothing when no pair has exactly the name', () => {
    expect(readPair('a=1&routes=/x&xroute=/y', 'route')).toBeUndefined();
    expect(readPair('', 'route')).toBeUndefined();
    expect(readPair('route', 'route')).toBeUndefined();
  });
});

describe('writePair', () => {
  const others = 'q=a+b&path=%2Fx%2Fy&flag&&e=%C3%A9';

  it('replaces its pair in place and leaves every other pair as it was written', () => {
    expect(writePair(`${others}&route=/x&z=1`, 'route', '/security')).toBe(`${others}&route=/security&z=1`);
  });

  it('adds its pair last when there is none', () => {
    expect(writePair(others, 'route', '/security')).toBe(`${others}&route=/security`);
    expect(writePair('', 'route', '/')).toBe('route=/');
  });

  it('removes its pair, and repeats of it', () => {
    expect(writePair(`route=/a&${others}&route=/b`, 'route', undefined)).toBe(others);
    expect(writePair('route=/a', 'route', undefined)).toBe('');
  });
});

describe('withPairs', () => {
  it('replaces the pairs with one of their names in place, and appends the rest', () => {
    expect(withPairs('a=1&redirect_url=old&b=2&redirect_url=older', 'redirect_url=new&c=3')).toBe(
      'a=1&redirect_url=new&b=2&c=3',
    );
    expect(withPairs('', 'a=1&a=2')).toBe('a=1&a=2');
    expect(withPairs('a=1', '')).toBe('a=1');
  });
});

describe('readHash and formatHash', () => {
  it.each([
    { hash: '/security', slots: { path: '/security', pairs: '' } },
    { hash: '/security?billing=/plans', slots: { path: '/security', pairs: 'billing=/plans' } },
    { hash: 'billing=/plans', slots: { path: undefined, pairs: 'billing=/plans' } },
  ])('reads $hash and writes it back', ({ hash, slots }) => {
    expect(readHash(hash)).toEqual(slots);
    expect(formatHash(slots)).toBe(hash);
  });

  it('reads an empty part of the path as none', () => {
    expect(readHash('//tasks//choose?a=1')).toEqual({ path: '/tasks/choose', pairs: 'a=1' });
  });

  it('reads an empty hash and an anchor as no slots', () => {
    expect(readHash('')).toBeUndefined();
    expect(readHash('section')).toBeUndefined();
  });
});

describe('splitHashPairs', () => {
  it("takes Clerk's params out by name and leaves every other pair to the hash", () => {
    expect(
      splitHashPairs(
        'redirect_url=/dashboard&billing=/plans&email_address=a%40b.c&__clerk_status=verified&next=x&org=%2Fmembers&top',
      ),
    ).toEqual({
      flow: 'redirect_url=/dashboard&email_address=a%40b.c&__clerk_status=verified',
      kept: 'billing=/plans&next=x&org=%2Fmembers&top',
    });
  });
});

describe('withReturnParams', () => {
  it("keeps the page's params but Clerk's, and sets the returned ones", () => {
    expect(
      withReturnParams(
        'a=1&__clerk_status=verified&route=/x&redirect_url=old',
        new URLSearchParams({ redirect_url: 'new' }),
      ),
    ).toBe('a=1&route=/x&redirect_url=new');
  });
});
