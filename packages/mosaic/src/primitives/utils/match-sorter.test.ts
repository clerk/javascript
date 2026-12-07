import { afterEach, describe, expect, it, vi } from 'vitest';

import { matchSorter } from './match-sorter';

const byName = (name: string) => [name];

describe('matchSorter', () => {
  it('orders an exact label, then a prefix, then a word start, then a match anywhere', () => {
    expect(matchSorter(['Delete', 'Read-only', 'Only child', 'Only', 'Edit'], 'only', byName)).toEqual([
      'Only',
      'Only child',
      'Read-only',
    ]);
    expect(matchSorter(['Delete', 'Edit profile', 'Credit', 'Café settings', 'Edit'], 'edit', byName)).toEqual([
      'Edit',
      'Edit profile',
      'Credit',
    ]);
    expect(matchSorter(['Toilet', 'Let it be', 'Delete', 'Inlet'], 'let', byName)).toEqual([
      'Let it be',
      'Toilet',
      'Delete',
      'Inlet',
    ]);
  });

  it('ranks a later word start above a match inside an earlier word', () => {
    expect(matchSorter(['Settled', 'Café settings'], 'sett', byName)).toEqual(['Settled', 'Café settings']);
    expect(matchSorter(['Bassett', 'Café settings'], 'sett', byName)).toEqual(['Café settings', 'Bassett']);
    expect(matchSorter(['Settle sett', 'Ossett settings'], 'sett', byName)).toEqual(['Settle sett', 'Ossett settings']);
  });

  it('leaves out items that do not match', () => {
    expect(matchSorter(['Delete', 'Rename'], 'edit', byName)).toEqual([]);
  });

  it.each([
    ['ignores case', 'EDIT', 'edit'],
    ['ignores accents', 'Café', 'cafe'],
    ['ignores punctuation in the value', 'Read-only', 'readonly'],
    ['ignores punctuation in the query', 'Email', 'e-mail'],
    ['ignores spaces', 'Read-only', 'read only'],
    ['matches a final sigma to a sigma', 'ΟΔΟΣ', 'οδοσ'],
    ['matches ß to ss', 'Straße', 'strasse'],
  ])('%s, ranking it as an exact label', (_, value, query) => {
    expect(matchSorter([`${value} extra`, value], query, byName)).toEqual([value, `${value} extra`]);
  });

  const countries = [
    { name: 'Australia', iso: 'au', code: '61' },
    { name: 'Belarus', iso: 'by', code: '375' },
    { name: 'United Kingdom', iso: 'gb', code: '44' },
    { name: 'United States', iso: 'us', code: '1' },
  ];
  const keys = (country: (typeof countries)[number]) => [country.name, country.iso, `+${country.code}`];

  it.each([
    ['an empty query', ''],
    ['a query with no letters', ' - '],
  ])('returns every item in its order for %s', (_, query) => {
    expect(matchSorter(countries, query, keys)).toBe(countries);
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

describe('matchSorter in a Turkish runtime', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ignores case the same way whatever the default locale', () => {
    const upper = String.prototype.toLocaleUpperCase;
    vi.spyOn(String.prototype, 'toLocaleUpperCase').mockImplementation(function (this: string, locales) {
      return upper.call(this, locales ?? 'tr');
    });

    expect(matchSorter(['EDIT', 'Edit'], 'edit', byName)).toEqual(['EDIT', 'Edit']);
    expect(matchSorter(['Edit'], 'EDIT', byName)).toEqual(['Edit']);
  });
});
