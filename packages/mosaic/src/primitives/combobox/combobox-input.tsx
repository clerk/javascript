'use client';

import React from 'react';

import { useChipListContext } from '../chip/chip-context';
import { type ComponentProps, mergeProps, useRender } from '../utils';
import { useComboboxContext } from './combobox-context';

export type ComboboxInputProps = ComponentProps<'input'>;

export const ComboboxInput = React.forwardRef<HTMLInputElement, ComboboxInputProps>(function ComboboxInput(props, ref) {
  const { render, ...otherProps } = props;
  const {
    open,
    multiple,
    selectedValues,
    setSelectedValues,
    inputValue,
    activeIndex,
    refs,
    getReferenceProps,
    handleInputChange,
    handleSelect,
    labelsRef,
    valuesByIndexRef,
    selectAllRef,
    disabled,
  } = useComboboxContext();
  const { inputKeyDown } = useChipListContext();

  const state = { open, disabled };

  const defaultProps = {
    ...getReferenceProps({
      value: inputValue,
      disabled,
      'aria-autocomplete': 'list' as const,
      onChange(event: React.ChangeEvent<HTMLInputElement>) {
        handleInputChange(event.target.value);
      },
      onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
        if (event.key === 'Enter' && activeIndex != null) {
          event.preventDefault();
          const selectAll = selectAllRef.current;
          if (selectAll?.index === activeIndex) {
            selectAll.toggle();
            return;
          }
          const value = valuesByIndexRef.current.get(activeIndex);
          const label = labelsRef.current[activeIndex];
          if (value != null) {
            handleSelect(value, activeIndex, label ?? value);
          }
          return;
        }
        if (!multiple) {
          return;
        }
        if (event.key === 'Escape' && !open && selectedValues.length > 0) {
          setSelectedValues([]);
          return;
        }
        inputKeyDown(event);
      },
    }),
  };

  return useRender({
    defaultTagName: 'input',
    render,
    // eslint-disable-next-line @typescript-eslint/unbound-method -- floating-ui types `setReference` as a method, but it is a stable callback that does not use `this`.
    ref: [refs.setReference, ref],
    state,
    stateAttributesMapping: {
      open: (v: boolean): Record<string, string> | null => (v ? { 'data-open': '' } : { 'data-closed': '' }),
      disabled: (v: boolean): Record<string, string> | null => (v ? { 'data-disabled': '' } : null),
    },
    props: mergeProps<'input'>(defaultProps, otherProps),
  });
});
