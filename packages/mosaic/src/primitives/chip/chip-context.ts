'use client';

import { createContext, useContext } from 'react';

import type { UseChipListReturn } from './use-chip-list';

export const ChipListContext = createContext<UseChipListReturn | null>(null);

export const ChipListProvider = ChipListContext.Provider;

export function useChipListContext(): UseChipListReturn {
  const ctx = useContext(ChipListContext);
  if (!ctx) {
    throw new Error('A chip must be used within <TagInput.Root> or <Combobox.Root>');
  }
  return ctx;
}

export const ChipValueContext = createContext<string | null>(null);

export function useChipValue(): string {
  const value = useContext(ChipValueContext);
  if (value === null) {
    throw new Error('A chip remove button must be used within <TagInput.Tag> or <Combobox.Chip>');
  }
  return value;
}
