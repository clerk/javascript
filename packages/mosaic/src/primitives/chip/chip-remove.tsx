'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useChipListContext, useChipValue } from './chip-context';

export type ChipRemoveProps = ComponentProps<'button'>;

export const ChipRemove = React.forwardRef<HTMLButtonElement, ChipRemoveProps>(
  function ChipRemove(props, forwardedRef) {
    const { render, ...otherProps } = props;
    const { removeChip, disabled } = useChipListContext();
    const value = useChipValue();

    const defaultProps = {
      type: 'button',
      tabIndex: -1,
      disabled,
      onMouseDown: (event: React.MouseEvent<HTMLButtonElement>) => event.preventDefault(),
      onClick: () => removeChip(value),
    } satisfies DefaultProps<'button'>;

    return useRender({
      defaultTagName: 'button',
      render,
      ref: forwardedRef,
      props: mergeProps<'button'>(defaultProps, otherProps),
    });
  },
);
