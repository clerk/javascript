'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { DrawerContext } from './drawer-context';
import { useRequiredContext } from '../../utils/context';

/** Props for {@link DrawerDescription}. */
export type DrawerDescriptionProps = Omit<ComponentProps<'p'>, 'id'>;

/** Accessible drawer description. Wires its `id` to `aria-describedby` on `Drawer.Popup`. */
export const DrawerDescription = React.forwardRef<HTMLParagraphElement, DrawerDescriptionProps>(
  function DrawerDescription(props, ref) {
    const { render, ...otherProps } = props;
    const { descriptionId } = useRequiredContext(DrawerContext, 'Drawer.Root');

    const defaultProps = {
      id: descriptionId,
    } satisfies DefaultProps<'p'>;

    return useRender({
      defaultTagName: 'p',
      render,
      ref,
      props: mergeProps<'p'>(defaultProps, otherProps),
    });
  },
);
