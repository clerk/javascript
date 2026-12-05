'use client';

import React from 'react';

import { type ComponentProps, mergeProps, useRender } from '../utils';
import { useMenuContext } from './menu-context';

export type MenuSeparatorProps = ComponentProps<'div'>;

export const MenuSeparator = React.forwardRef<HTMLDivElement, MenuSeparatorProps>(function MenuSeparator(props, ref) {
  const { render, ...otherProps } = props;
  const { isFiltering } = useMenuContext();

  const defaultProps = {
    role: 'separator' as const,
    ...(isFiltering && { hidden: true }),
  };

  return useRender({
    defaultTagName: 'div',
    ref,
    render,
    props: mergeProps<'div'>(defaultProps, otherProps),
  });
});
