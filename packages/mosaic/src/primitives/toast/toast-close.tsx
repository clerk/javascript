'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { ToastContext, ToastRootContext } from './toast-context';
import { useRequiredContext } from '../../utils/context';

export type ToastCloseProps = ComponentProps<'button'>;

export const ToastClose = React.forwardRef<HTMLButtonElement, ToastCloseProps>(function ToastClose(props, ref) {
  const { render, ...otherProps } = props;
  const { close } = useRequiredContext(ToastContext, 'Toast.Provider');
  const { toast } = useRequiredContext(ToastRootContext, 'Toast.Root');

  const defaultProps = {
    type: 'button',
    onClick: () => close(toast.id),
  } satisfies DefaultProps<'button'>;

  return useRender({
    defaultTagName: 'button',
    render,
    ref,
    props: mergeProps<'button'>(defaultProps, otherProps),
  });
});
