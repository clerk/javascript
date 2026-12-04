'use client';

import { useListItem } from '@floating-ui/react';
import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { MenuContext } from './menu-context';
import { useRequiredContext } from '../../utils/context';

export type MenuTriggerProps = ComponentProps<'button'>;

export const MenuTrigger = React.forwardRef<HTMLButtonElement, MenuTriggerProps>(function MenuTrigger(props, ref) {
  const { render, ...otherProps } = props;
  const { open, isNested, refs, getReferenceProps, parentContext } = useRequiredContext(MenuContext, 'Menu.Root');

  const item = useListItem();

  const state = { open };

  let referenceProps: Record<string, unknown>;

  if (isNested && parentContext) {
    referenceProps = getReferenceProps(parentContext.getItemProps());
  } else {
    referenceProps = getReferenceProps();
  }

  const ownProps = {
    type: 'button',
    ...(isNested && {
      role: 'menuitem',
      tabIndex: parentContext?.activeIndex === item.index ? 0 : -1,
    }),
  } satisfies DefaultProps<'button'>;

  const defaultProps = { ...ownProps, ...referenceProps };

  return useRender({
    defaultTagName: 'button',
    render,
    // eslint-disable-next-line @typescript-eslint/unbound-method -- floating-ui types `setReference` as a method, but it is a stable callback that does not use `this`.
    ref: [refs.setReference, isNested ? item.ref : null, ref ?? null],
    state,
    stateAttributesMapping: {
      open: (v: boolean): Record<string, string> | null => (v ? { 'data-open': '' } : { 'data-closed': '' }),
    },
    props: mergeProps<'button'>(defaultProps, otherProps),
  });
});
