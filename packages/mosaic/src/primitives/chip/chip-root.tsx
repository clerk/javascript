'use client';

import React, { useCallback } from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { ChipValueContext, useChipListContext } from './chip-context';

export interface ChipRootProps extends ComponentProps<'div'> {
  value: string;
}

export const ChipRoot = React.forwardRef<HTMLDivElement, ChipRootProps>(function ChipRoot(props, forwardedRef) {
  const { render, value, ...otherProps } = props;
  const { registerChip, chipKeyDown, disabled } = useChipListContext();

  const registerRef = useCallback(
    (element: HTMLDivElement | null) => registerChip(value, element),
    [registerChip, value],
  );

  const defaultProps = {
    tabIndex: -1,
    'data-value': value,
    onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => chipKeyDown(event, value),
  } satisfies DefaultProps<'div'>;

  const element = useRender({
    defaultTagName: 'div',
    render,
    ref: [registerRef, forwardedRef],
    state: { disabled },
    stateAttributesMapping: {
      disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
    },
    props: mergeProps<'div'>(defaultProps, otherProps),
  });

  return <ChipValueContext.Provider value={value}>{element}</ChipValueContext.Provider>;
});
