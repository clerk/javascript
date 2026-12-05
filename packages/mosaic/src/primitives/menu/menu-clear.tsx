'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useMenuContext } from './menu-context';

export type MenuClearProps = ComponentProps<'button'>;

export const MenuClear = React.forwardRef<HTMLButtonElement, MenuClearProps>(function MenuClear(props, ref) {
  const { render, ...otherProps } = props;
  const { inputValue, setInputValue, focusInput } = useMenuContext();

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

  const element = useRender({
    defaultTagName: 'button',
    render,
    ref,
    props: mergeProps<'button'>(defaultProps, otherProps),
  });

  return inputValue !== '' ? element : null;
});
