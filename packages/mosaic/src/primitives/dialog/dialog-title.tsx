'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { DialogContext } from './dialog-context';
import { useRequiredContext } from '../../utils/context';

/** Props for {@link DialogTitle}. */
export type DialogTitleProps = Omit<ComponentProps<'h2'>, 'id'>;

/** Accessible dialog heading. Wires its `id` to `aria-labelledby` on `Dialog.Popup`. */
export const DialogTitle = React.forwardRef<HTMLHeadingElement, DialogTitleProps>(function DialogTitle(props, ref) {
  const { render, ...otherProps } = props;
  const { labelId } = useRequiredContext(DialogContext, 'Dialog.Root');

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
