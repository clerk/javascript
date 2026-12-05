'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useMenuContext } from './menu-context';

export type MenuEmptyProps = ComponentProps<'div'>;

export const MenuEmpty = React.forwardRef<HTMLDivElement, MenuEmptyProps>(function MenuEmpty(props, ref) {
  const { render, children, ...otherProps } = props;
  const { filteredItems } = useMenuContext();

  const ownProps = {
    role: 'status',
    'aria-live': 'polite',
    'aria-atomic': true,
    children: filteredItems.length === 0 ? children : null,
  } satisfies DefaultProps<'div'>;

  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>(ownProps, otherProps),
  });
});
