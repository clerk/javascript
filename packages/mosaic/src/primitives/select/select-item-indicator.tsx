'use client';

import React from 'react';

import { type ComponentProps, mergeProps, useRender } from '../utils';
import { SelectItemContext } from './select-item-context';
import { useRequiredContext } from '../../utils/context';

export interface SelectItemIndicatorProps extends ComponentProps<'span'> {
  keepMounted?: boolean;
}

export const SelectItemIndicator = React.forwardRef<HTMLSpanElement, SelectItemIndicatorProps>(
  function SelectItemIndicator({ render, keepMounted = false, ...props }, ref) {
    const selected = useRequiredContext(SelectItemContext, 'Select.Item');
    return useRender({
      defaultTagName: 'span',
      render,
      ref,
      enabled: keepMounted || selected,
      state: { selected },
      stateAttributesMapping: {
        selected: (v: boolean) => (v ? { 'data-selected': '' } : null),
      },
      props: mergeProps<'span'>({ 'aria-hidden': true }, props),
    });
  },
);
