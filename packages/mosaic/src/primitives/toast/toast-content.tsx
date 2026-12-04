'use client';

import React from 'react';

import { type ComponentProps, useRender } from '../utils';
import { ToastContext, ToastRootContext } from './toast-context';
import { useRequiredContext } from '../../utils/context';

export type ToastContentProps = ComponentProps<'div'>;

export const ToastContent = React.forwardRef<HTMLDivElement, ToastContentProps>(function ToastContent(props, ref) {
  const { render, ...otherProps } = props;
  const { expanded } = useRequiredContext(ToastContext, 'Toast.Provider');
  const { behind } = useRequiredContext(ToastRootContext, 'Toast.Root');

  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    state: { behind, expanded },
    stateAttributesMapping: {
      behind: v => (v ? { 'data-behind': '' } : null),
      expanded: v => (v ? { 'data-expanded': '' } : null),
    },
    props: otherProps,
  });
});
