'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useMenuContext } from './menu-context';

export interface MenuClearProps extends ComponentProps<'button'> {
  /**
   * Keeps the element in the DOM while the input has no text, marked `data-empty`, so it holds its space.
   *
   * @default false
   */
  keepMounted?: boolean;
}

export const MenuClear = React.forwardRef<HTMLButtonElement, MenuClearProps>(function MenuClear(props, ref) {
  const { render, keepMounted = false, ...otherProps } = props;
  const { inputValue, setInputValue, focusInput } = useMenuContext();
  const empty = inputValue === '';

  const defaultProps = {
    type: 'button',
    tabIndex: -1,
    'aria-label': 'Clear',
    onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
      event.preventDefault();
    },
    onClick() {
      setInputValue('');
      focusInput();
    },
  } satisfies DefaultProps<'button'>;

  return useRender({
    defaultTagName: 'button',
    render,
    ref,
    enabled: keepMounted || !empty,
    state: { empty },
    stateAttributesMapping: {
      empty: (v: boolean) => (v ? { 'data-empty': '' } : null),
    },
    props: mergeProps<'button'>(defaultProps, otherProps),
  });
});
