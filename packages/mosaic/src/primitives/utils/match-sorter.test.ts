import { describe, expect, it } from 'vitest';

import { matchRank, matchSorter, rankings } from './match-sorter';

describe('matchRank', () => {
  it.each([
    ['Edit', 'edit', rankings.equal],
    ['Edit profile', 'edit', rankings.startsWith],
    ['Read-only', 'only', rankings.wordStartsWith],
    ['Café settings', 'sett', rankings.wordStartsWith],
    ['Delete', 'let', rankings.contains],
    ['Delete', 'edit', rankings.none],
  ])('ranks %j against %j', (value, query, rank) => {
    expect(matchRank(value, query)).toBe(rank);
  });

  it.each([
    ['ignores case', 'EDIT', 'edit'],
    ['ignores accents', 'Café', 'cafe'],
    ['ignores punctuation in the value', 'Read-only', 'readonly'],
    ['ignores punctuation in the query', 'Email', 'e-mail'],
    ['ignores spaces', 'Read-only', 'read only'],
    ['matches a final sigma to a sigma', 'ΟΔΟΣ', 'οδοσ'],
    ['matches ß to ss', 'Straße', 'strasse'],
  ])('%s', (_, value, query) => {
    expect(matchRank(value, query)).toBe(rankings.equal);
  });

  it('matches every value for a query with no letters', () => {
    expect(matchRank('Edit', ' - ')).not.toBe(rankings.none);
  });
});

describe('matchSorter', () => {
  const countries = [
    { name: 'Australia', iso: 'au', code: '61' },
    { name: 'Belarus', iso: 'by', code: '375' },
    { name: 'United Kingdom', iso: 'gb', code: '44' },
    { name: 'United States', iso: 'us', code: '1' },
  ];
  const keys = (country: (typeof countries)[number]) => [country.name, country.iso, `+${country.code}`];

  it('returns every item in its order for an empty query', () => {
    expect(matchSorter(countries, '  ', keys)).toBe(countries);
  });

  it('orders matches by rank, best key first, keeping the original order within a rank', () => {
    expect(matchSorter(countries, 'us', keys).map(country => country.name)).toEqual([
      'United States',
      'Australia',
      'Belarus',
    ]);
    expect(matchSorter(countries, 'united', keys).map(country => country.name)).toEqual([
      'United Kingdom',
      'United States',
    ]);
  });

  it('matches any key', () => {
    expect(matchSorter(countries, '+44', keys).map(country => country.name)).toEqual(['United Kingdom']);
  });
});
