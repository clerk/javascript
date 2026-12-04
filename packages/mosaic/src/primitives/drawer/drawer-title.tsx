'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { DrawerContext } from './drawer-context';
import { useRequiredContext } from '../../utils/context';

/** Props for {@link DrawerTitle}. */
export type DrawerTitleProps = Omit<ComponentProps<'h2'>, 'id'>;

/** Accessible drawer heading. Wires its `id` to `aria-labelledby` on `Drawer.Popup`. */
export const DrawerTitle = React.forwardRef<HTMLHeadingElement, DrawerTitleProps>(function DrawerTitle(props, ref) {
  const { render, ...otherProps } = props;
  const { labelId } = useRequiredContext(DrawerContext, 'Drawer.Root');

  const defaultProps = {
    id: labelId,
  } satisfies DefaultProps<'h2'>;

  return useRender({
    defaultTagName: 'h2',
    render,
    ref,
    props: mergeProps<'h2'>(defaultProps, otherProps),
  });
});
