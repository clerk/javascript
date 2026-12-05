import { useCallback, useState } from 'react';

export type MenuFilter = (label: string, query: string) => boolean;

export function containsFilter(label: string, query: string): boolean {
  const needle = searchable(query);
  return needle === '' || searchable(label).includes(needle);
}

function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\p{M}\p{P}\s]/gu, '')
    .toLocaleLowerCase();
}

export function createMatcher(query: string, filter: MenuFilter | null): (label: string) => boolean {
  if (filter === null || query === '') {
    return () => true;
  }
  return label => filter(label, query);
}

export type RegisterLabel = (id: string, label: string) => () => void;

export function useLabelRegistry(): [ReadonlyMap<string, string>, RegisterLabel] {
  const [labels, setLabels] = useState<ReadonlyMap<string, string>>(() => new Map());

  const register = useCallback<RegisterLabel>((id, label) => {
    setLabels(prev => new Map(prev).set(id, label));
    return () => {
      setLabels(prev => {
        const next = new Map(prev);
        next.delete(id);
        return next;
      });
    };
  }, []);

  return [labels, register];
}

export function someMatch(labels: ReadonlyMap<string, string>, matches: (label: string) => boolean): boolean {
  for (const label of labels.values()) {
    if (matches(label)) {
      return true;
    }
  }
  return false;
}
