'use client';

import React, { useEffect, useId, useLayoutEffect, useRef } from 'react';

import { type ComponentProps, type DefaultProps, isHTMLElement, mergeProps, useRender } from '../utils';
import { useOrderedListItem } from '../utils/ordered-list';
import { useComboboxHighlightContext, useComboboxItemsContext } from './combobox-context';
import { ComboboxItemContext } from './combobox-item-context';

export interface ComboboxItemProps extends ComponentProps<'div'> {
  value: string;
  label?: string;
  disabled?: boolean;
}

export const ComboboxItem = React.forwardRef<HTMLDivElement, ComboboxItemProps>(function ComboboxItem(props, ref) {
  const { activeIndex, selectedValue } = useComboboxHighlightContext();
  const { ref: itemRef, index } = useOrderedListItem({ label: props.label ?? props.value });
  return (
    <ComboboxItemBody
      {...props}
      forwardedRef={ref}
      listItemRef={itemRef}
      index={index}
      isActive={activeIndex === index}
      isSelected={selectedValue === props.value}
    />
  );
});

interface ComboboxItemBodyProps extends ComboboxItemProps {
  forwardedRef: React.ForwardedRef<HTMLDivElement>;
  listItemRef: (node: HTMLElement | null) => void;
  index: number;
  isActive: boolean;
  isSelected: boolean;
}

const ComboboxItemBody = React.memo(function ComboboxItemBody(bodyProps: ComboboxItemBodyProps) {
  const { forwardedRef: ref, listItemRef: itemRef, index, isActive, isSelected, ...props } = bodyProps;
  const { render, value, label, disabled, id: idProp, ...otherProps } = props;
  const { getItemProps, handleSelect, valuesByIndexRef, registerSelectedIndex, registerItem, refs, setActiveItemId } =
    useComboboxItemsContext();

  const generatedId = useId();
  const id = idProp ?? generatedId;
  const nodeRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (isActive) {
      setActiveItemId(nodeRef.current?.id ?? id);
    }
  });
  useLayoutEffect(() => {
    if (!isActive) {
      return;
    }
    return () => setActiveItemId(null);
  }, [isActive, setActiveItemId]);
  const displayLabel = label ?? value;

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
    ref: [itemRef, nodeRef, ref],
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
