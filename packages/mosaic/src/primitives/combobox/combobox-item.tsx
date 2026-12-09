'use client';

import { useListItem } from '@floating-ui/react';
import React, { useEffect, useId } from 'react';

import { type ComponentProps, type DefaultProps, isHTMLElement, mergeProps, useRender } from '../utils';
import { useComboboxHighlightContext, useComboboxItemsContext } from './combobox-context';
import { ComboboxItemContext } from './combobox-item-context';

export interface ComboboxItemProps extends ComponentProps<'div'> {
  value: string;
  label?: string;
  disabled?: boolean;
}

export const ComboboxItem = React.forwardRef<HTMLDivElement, ComboboxItemProps>(function ComboboxItem(props, ref) {
  const { activeIndex, selectedValues, maxReached } = useComboboxHighlightContext();
  const { ref: itemRef, index } = useListItem({ label: props.label ?? props.value });
  const isSelected = selectedValues.includes(props.value);
  return (
    <ComboboxItemBody
      {...props}
      disabled={props.disabled || (maxReached && !isSelected)}
      ownDisabled={!!props.disabled}
      forwardedRef={ref}
      listItemRef={itemRef}
      index={index}
      isActive={activeIndex === index}
      isSelected={isSelected}
    />
  );
});

interface ComboboxItemBodyProps extends ComboboxItemProps {
  forwardedRef: React.ForwardedRef<HTMLDivElement>;
  listItemRef: (node: HTMLElement | null) => void;
  index: number;
  isActive: boolean;
  isSelected: boolean;
  ownDisabled: boolean;
}

const ComboboxItemBody = React.memo(function ComboboxItemBody(bodyProps: ComboboxItemBodyProps) {
  const { forwardedRef: ref, listItemRef: itemRef, index, isActive, isSelected, ownDisabled, ...props } = bodyProps;
  const { render, value, label, disabled, ...otherProps } = props;
  const { getItemProps, handleSelect, valuesByIndexRef, registerSelectedIndex, registerItem, registerOption, refs } =
    useComboboxItemsContext();

  const id = useId();
  const displayLabel = label ?? value;

  useEffect(() => registerOption(value, ownDisabled), [value, ownDisabled, registerOption]);

  useEffect(() => {
    const map = valuesByIndexRef.current;
    if (!disabled) {
      map.set(index, value);
    }
    const unregisterSelectedIndex = registerSelectedIndex(index, value, displayLabel, isSelected);
    registerItem(index);
    return () => {
      map.delete(index);
      unregisterSelectedIndex?.();
    };
  }, [index, value, displayLabel, disabled, isSelected, valuesByIndexRef, registerSelectedIndex, registerItem]);

  const state = {
    selected: isSelected,
    active: isActive,
    disabled: !!disabled,
  };

  const ownProps = {
    id,
    role: 'option',
    'aria-selected': isSelected,
    'aria-disabled': disabled || undefined,
  } satisfies DefaultProps<'div'>;

  const defaultProps = {
    ...ownProps,
    ...getItemProps({
      onClick() {
        if (!disabled) {
          handleSelect(value, index, displayLabel);
          const reference = refs.domReference.current;
          if (isHTMLElement(reference)) {
            reference.focus();
          }
        }
      },
    }),
  };

  const merged = mergeProps<'div'>(defaultProps, otherProps);
  // The item id is owned by the primitive and drives the input's
  // aria-activedescendant linkage: a consumer-supplied id must not override it.
  merged.id = id;

  const element = useRender({
    defaultTagName: 'div',
    render,
    ref: [itemRef, ref],
    state,
    stateAttributesMapping: {
      selected: (v: boolean) => (v ? { 'data-selected': '' } : null),
      active: (v: boolean) => (v ? { 'data-active': '' } : null),
      disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
    },
    props: merged,
  });
  return <ComboboxItemContext.Provider value={isSelected}>{element}</ComboboxItemContext.Provider>;
});
