'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useMenuContext } from './menu-context';

export type MenuListProps = ComponentProps<'div'>;

export const MenuList = React.forwardRef<HTMLDivElement, MenuListProps>(function MenuList(props, ref) {
  const { render, ...otherProps } = props;
  const { listId } = useMenuContext();

  const ownProps = {
    role: 'menu',
    'aria-orientation': 'vertical',
  } satisfies DefaultProps<'div'>;

  const merged = mergeProps<'div'>(ownProps, otherProps);
  merged.id = listId;

  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: merged,
  });
});
