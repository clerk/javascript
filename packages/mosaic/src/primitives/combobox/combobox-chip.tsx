'use client';

import React from 'react';

import { ChipRoot, type ChipRootProps } from '../chip/chip-root';
import { mergeProps } from '../utils';
import { useComboboxContext } from './combobox-context';

export type ComboboxChipProps = ChipRootProps;

export const ComboboxChip = React.forwardRef<HTMLDivElement, ComboboxChipProps>(function ComboboxChip(props, ref) {
  const { setOpen } = useComboboxContext();

  return (
    <ChipRoot
      ref={ref}
      {...mergeProps<'div'>({ onFocus: () => setOpen(false) }, props)}
      value={props.value}
    />
  );
});
