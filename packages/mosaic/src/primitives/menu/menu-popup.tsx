'use client';

import { inertProps } from '@clerk/shared/inert';
import React from 'react';

import { type ComponentProps, Freeze, mergeProps, useRender } from '../utils';
import { MenuContext } from './menu-context';
import { useRequiredContext } from '../../utils/context';

export type MenuPopupProps = ComponentProps<'div'>;

export const MenuPopup = React.forwardRef<HTMLDivElement, MenuPopupProps>(function MenuPopup(props, ref) {
  const { render, children, ...otherProps } = props;
  const { open, popupRef, transitionProps } = useRequiredContext(MenuContext, 'Menu.Root');

  const defaultProps = {
    ...transitionProps,
    ...inertProps(!open),
    children: <Freeze frozen={!open}>{children}</Freeze>,
  };

  return useRender({
    defaultTagName: 'div',
    render,
    ref: [popupRef, ref],
    props: mergeProps<'div'>(defaultProps, otherProps),
  });
});
