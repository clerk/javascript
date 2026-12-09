'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useComboboxContext } from './combobox-context';

export type ComboboxChipsProps = ComponentProps<'div'>;

export const ComboboxChips = React.forwardRef<HTMLDivElement, ComboboxChipsProps>(function ComboboxChips(props, ref) {
  const { render, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledBy, ...otherProps } = props;
  const { selectedValues, setChipsElement, focusInput, setOpen, openOnInputClick, disabled } = useComboboxContext();

  const hasChips = selectedValues.length > 0;

  const defaultProps = {
    role: hasChips ? 'toolbar' : undefined,
    'aria-label': hasChips ? ariaLabel : undefined,
    'aria-labelledby': hasChips ? ariaLabelledBy : undefined,
    onMouseDown(event: React.MouseEvent<HTMLDivElement>) {
      if (disabled || event.target !== event.currentTarget) {
        return;
      }
      event.preventDefault();
      focusInput();
      if (openOnInputClick) {
        setOpen(true);
      }
    },
  } satisfies DefaultProps<'div'>;

  return useRender({
    defaultTagName: 'div',
    render,
    ref: [ref, setChipsElement],
    state: { disabled },
    stateAttributesMapping: {
      disabled: (v: boolean): Record<string, string> | null => (v ? { 'data-disabled': '' } : null),
    },
    props: mergeProps<'div'>(defaultProps, otherProps),
  });
});
