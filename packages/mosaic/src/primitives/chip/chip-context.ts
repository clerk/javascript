'use client';

import { createContext, useContext } from 'react';

import type { UseChipListReturn } from './use-chip-list';

export const ChipListContext = createContext<UseChipListReturn | null>(null);

export const ChipListProvider = ChipListContext.Provider;

export function useChipListContext(): UseChipListReturn {
  const ctx = useContext(ChipListContext);
  if (!ctx) {
    throw new Error('Chip parts must be used within <Chip.Provider>');
  }
  return ctx;
}

export const ChipValueContext = createContext<string | null>(null);

export function useChipValue(): string {
  const value = useContext(ChipValueContext);
  if (value === null) {
    throw new Error('<Chip.Remove> must be used within <Chip.Root>');
  }
  return value;
}
