const rankings = {
  none: 0,
  contains: 1,
  wordStartsWith: 2,
  startsWith: 3,
  equal: 4,
} as const;

type Ranking = (typeof rankings)[keyof typeof rankings];

interface Searchable {
  text: string;
  wordStarts: ReadonlySet<number>;
}

const separator = /[\p{P}\s]/u;

function toSearchable(value: string): Searchable {
  const letters = value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleUpperCase();
  let text = '';
  const wordStarts = new Set<number>();
  let atWordStart = true;
  for (const char of letters) {
    if (separator.test(char)) {
      atWordStart = true;
      continue;
    }
    if (atWordStart) {
      wordStarts.add(text.length);
      atWordStart = false;
    }
    text += char;
  }
  return { text, wordStarts };
}

function rank(value: string, needle: string): Ranking {
  const { text, wordStarts } = toSearchable(value);
  if (text === needle) {
    return rankings.equal;
  }
  let index = text.indexOf(needle);
  if (index === -1) {
    return rankings.none;
  }
  if (index === 0) {
    return rankings.startsWith;
  }
  while (index !== -1) {
    if (wordStarts.has(index)) {
      return rankings.wordStartsWith;
    }
    index = text.indexOf(needle, index + 1);
  }
  return rankings.contains;
}

export function matchSorter<Item>(
  items: readonly Item[],
  query: string,
  keys: (item: Item) => readonly string[],
): readonly Item[] {
  const needle = toSearchable(query).text;
  if (needle === '') {
    return items;
  }
  return items
    .map(item => ({ item, rank: Math.max(...keys(item).map(key => rank(key, needle))) }))
    .filter(entry => entry.rank > rankings.none)
    .sort((a, b) => b.rank - a.rank)
    .map(entry => entry.item);
}
