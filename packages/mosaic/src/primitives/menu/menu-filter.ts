import { useCallback, useState } from 'react';

export type MenuFilter = (label: string, query: string) => boolean;

let collator: Intl.Collator | null = null;

export function containsFilter(label: string, query: string): boolean {
  const needle = query.trim();
  if (needle === '') {
    return true;
  }
  collator ??= new Intl.Collator(undefined, { usage: 'search', sensitivity: 'base', ignorePunctuation: true });
  for (let start = 0; start + needle.length <= label.length; start++) {
    if (collator.compare(label.slice(start, start + needle.length), needle) === 0) {
      return true;
    }
  }
  return false;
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
