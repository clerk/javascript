'use client';

import { useListItem } from '@floating-ui/react';
import React, { useCallback, useEffect, useId } from 'react';

import { type ComponentProps, type DefaultProps, isHTMLElement, mergeProps, useRender } from '../utils';
import { useComboboxContext, useComboboxHighlightContext, useComboboxItemsContext } from './combobox-context';

export interface ComboboxSelectAllProps extends ComponentProps<'div'> {
  /** Matched by typeahead. */
  label?: string;
}

/**
 * An item that selects every enabled item that matches the search, or clears them once all are
 * selected. Disabled items keep their state. Renders nothing unless the Combobox is `multiple`.
 */
export const ComboboxSelectAll = React.forwardRef<HTMLDivElement, ComboboxSelectAllProps>(
  function ComboboxSelectAll(props, ref) {
    const { multiple } = useComboboxContext();
    return multiple ? (
      <ComboboxSelectAllBody
        {...props}
        forwardedRef={ref}
      />
    ) : null;
  },
);

interface ComboboxSelectAllBodyProps extends ComboboxSelectAllProps {
  forwardedRef: React.ForwardedRef<HTMLDivElement>;
}

function ComboboxSelectAllBody(bodyProps: ComboboxSelectAllBodyProps) {
  const { forwardedRef: ref, render, label, ...otherProps } = bodyProps;
  const { enabledValues, toggleAll, maxSelected, disabled: rootDisabled } = useComboboxContext();
  const { activeIndex, selectedValues } = useComboboxHighlightContext();
  const { getItemProps, registerSelectAll, refs } = useComboboxItemsContext();
  const { ref: itemRef, index } = useListItem({ label: label ?? null });
  const id = useId();

  const selectedCount = enabledValues.filter(value => selectedValues.includes(value)).length;
  const checked = enabledValues.length > 0 && selectedCount === enabledValues.length;
  const indeterminate = selectedCount > 0 && !checked;
  const overLimit =
    maxSelected !== undefined && selectedValues.length + enabledValues.length - selectedCount > maxSelected;
  const disabled = rootDisabled || enabledValues.length === 0 || (!checked && overLimit);

  const toggle = useCallback(() => {
    if (!disabled) {
      toggleAll();
    }
  }, [disabled, toggleAll]);

  const press = () => {
    if (disabled) {
      return;
    }
    toggleAll();
    const reference = refs.domReference.current;
    if (isHTMLElement(reference)) {
      reference.focus();
    }
  };

  useEffect(() => registerSelectAll(index, toggle), [index, toggle, registerSelectAll]);

  const state = {
    checked,
    indeterminate,
    active: activeIndex === index,
    disabled,
  };

  const ownProps = {
    id,
    role: 'option',
    'aria-selected': checked,
    'aria-checked': indeterminate ? 'mixed' : checked,
    'aria-disabled': disabled || undefined,
  } satisfies DefaultProps<'div'>;

  const merged = mergeProps<'div'>({ ...ownProps, ...getItemProps({ onClick: press }) }, otherProps);
  merged.id = id;

  return useRender({
    defaultTagName: 'div',
    render,
    ref: [itemRef, ref],
    state,
    stateAttributesMapping: {
      checked: (v: boolean) => (v ? { 'data-checked': '' } : null),
      indeterminate: (v: boolean) => (v ? { 'data-indeterminate': '' } : null),
      active: (v: boolean) => (v ? { 'data-active': '' } : null),
      disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
    },
    props: merged,
  });
}
