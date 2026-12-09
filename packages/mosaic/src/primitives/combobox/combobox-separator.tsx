'use client';

import React from 'react';

import { type ComponentProps, mergeProps, useRender } from '../utils';

export type ComboboxSeparatorProps = ComponentProps<'div'>;

export const ComboboxSeparator = React.forwardRef<HTMLDivElement, ComboboxSeparatorProps>(
  function ComboboxSeparator(props, ref) {
    const { render, ...otherProps } = props;

    const defaultProps = {
      role: 'presentation' as const,
    };

    return useRender({
      defaultTagName: 'div',
      ref,
      render,
      props: mergeProps<'div'>(defaultProps, otherProps),
    });
  },
);
