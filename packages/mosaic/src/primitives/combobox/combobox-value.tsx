'use client';

import type { ReactNode } from 'react';

import { useComboboxContext } from './combobox-context';

export interface ComboboxValueProps {
  /** Renders the selection, in the order it was picked. */
  children: (value: string[]) => ReactNode;
}

export function ComboboxValue({ children }: ComboboxValueProps) {
  const { selectedValues } = useComboboxContext();
  return <>{children(selectedValues)}</>;
}
