'use client';

import { useListItem } from '@floating-ui/react';
import React, { useEffect } from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { SelectHighlightContext, SelectItemsContext } from './select-context';
import { SelectItemContext } from './select-item-context';
import { useRequiredContext } from '../../utils/context';

export interface SelectItemProps extends Omit<ComponentProps<'button'>, 'value'> {
  value: unknown;
  label?: string;
  disabled?: boolean;
}

export const SelectItem = React.forwardRef<HTMLButtonElement, SelectItemProps>(function SelectItem(props, ref) {
  const { activeIndex, selectedValues } = useRequiredContext(SelectHighlightContext, 'Select.Root');
  const { ref: itemRef, index } = useListItem({ label: props.label ?? String(props.value) });
  return (
    <SelectItemBody
      {...props}
      forwardedRef={ref}
      listItemRef={itemRef}
      index={index}
      isActive={activeIndex === index}
      isSelected={selectedValues.some(selected => Object.is(selected, props.value))}
      isAnchor={Object.is(selectedValues.at(-1), props.value)}
    />
  );
});

interface SelectItemBodyProps extends SelectItemProps {
  forwardedRef: React.ForwardedRef<HTMLButtonElement>;
  listItemRef: (node: HTMLElement | null) => void;
  index: number;
  isActive: boolean;
  isSelected: boolean;
  isAnchor: boolean;
}

const SelectItemBody = React.memo(function SelectItemBody(bodyProps: SelectItemBodyProps) {
  const { forwardedRef: ref, listItemRef: itemRef, index, isActive, isSelected, isAnchor, ...props } = bodyProps;
  const { render, value, label, disabled, ...otherProps } = props;
  const { setSelectedIndex, getItemProps, handleSelect, registerItem, valueToLabelRef, selectedItemRef } =
    useRequiredContext(SelectItemsContext, 'Select.Root');

  const displayLabel = label ?? String(value);

  useEffect(() => {
    const map = valueToLabelRef.current;
    map.set(value, displayLabel);
    return () => {
      map.delete(value);
    };
  }, [value, displayLabel, valueToLabelRef]);

  useEffect(() => registerItem(value, !!disabled), [value, disabled, registerItem]);

  useEffect(() => {
    if (isAnchor) {
      setSelectedIndex(index);
    }
  }, [index, isAnchor, setSelectedIndex]);

  const state = {
    selected: isSelected,
    active: isActive,
    disabled: !!disabled,
  };

  const ownProps = {
    type: 'button',
    role: 'option',
    'aria-selected': isSelected,
    'aria-disabled': disabled || undefined,
    tabIndex: isActive ? 0 : -1,
  } satisfies DefaultProps<'button'>;

  const defaultProps = {
    ...ownProps,
    ...getItemProps({
      onClick() {
        if (!disabled) {
          handleSelect(value, index);
        }
      },
    }),
  };

  const element = useRender({
    defaultTagName: 'button',
    render,
    state,
    stateAttributesMapping: {
      selected: (v: boolean) => (v ? { 'data-selected': '' } : null),
      active: (v: boolean) => (v ? { 'data-active': '' } : null),
      disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
    },
    ref: [itemRef, isAnchor ? selectedItemRef : null, ref],
    props: mergeProps<'button'>(defaultProps, otherProps),
  });

  return <SelectItemContext.Provider value={isSelected}>{element}</SelectItemContext.Provider>;
});
