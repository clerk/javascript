'use client';

import React, { useLayoutEffect } from 'react';

import { useDirection } from '../direction-provider';
import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useMenuContext } from './menu-context';

export type MenuInputProps = Omit<ComponentProps<'input'>, 'value' | 'defaultValue'>;

type KeyHandler = (event: React.KeyboardEvent<HTMLInputElement>, input: HTMLInputElement) => void;

export const MenuInput = React.forwardRef<HTMLInputElement, MenuInputProps>(function MenuInput(props, ref) {
  const { render, ...otherProps } = props;
  const {
    inputValue,
    setInputValue,
    setHasInput,
    inputRef,
    listId,
    activeIndex,
    activeItemId,
    floatingContext,
    isNested,
    triggerId,
  } = useMenuContext();
  const direction = useDirection();

  useLayoutEffect(() => {
    setHasInput(true);
    return () => setHasInput(false);
  }, [setHasInput]);

  const activeId = activeIndex == null ? undefined : (activeItemId ?? undefined);

  function getActiveItem(input: HTMLInputElement) {
    return activeId == null ? null : input.ownerDocument.getElementById(activeId);
  }

  const activate: KeyHandler = (event, input) => {
    event.preventDefault();
    event.stopPropagation();
    getActiveItem(input)?.click();
  };

  const openSubmenu: KeyHandler = (event, input) => {
    event.stopPropagation();
    const activeItem = getActiveItem(input);
    if (caretAt(input, 'end') && activeItem?.getAttribute('aria-haspopup') != null) {
      event.preventDefault();
      activeItem.dispatchEvent(new KeyboardEvent('keydown', { key: event.key, bubbles: true }));
    }
  };

  const focusTrigger = (input: HTMLInputElement) => {
    input.ownerDocument.getElementById(triggerId)?.focus();
  };

  const closeSubmenu: KeyHandler = (event, input) => {
    event.stopPropagation();
    if (!isNested || !caretAt(input, 'start')) {
      return;
    }
    event.preventDefault();
    floatingContext.onOpenChange(false, event.nativeEvent, 'list-navigation');
    focusTrigger(input);
  };

  const jump: KeyHandler = (event, input) => {
    if (input.value !== '' || activeIndex == null) {
      event.stopPropagation();
    }
  };

  const keyHandlers: Record<string, KeyHandler> = {
    Enter: activate,
    ' ': (event, input) => (input.value === '' ? activate(event, input) : event.stopPropagation()),
    Tab: (event, input) => {
      if (!event.shiftKey) {
        return;
      }
      event.preventDefault();
      floatingContext.onOpenChange(false, event.nativeEvent, 'focus-out');
      if (isNested) {
        focusTrigger(input);
      }
    },
    Home: jump,
    End: jump,
    [direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight']: openSubmenu,
    [direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft']: closeSubmenu,
  };

  const ownProps = {
    type: 'text',
    role: 'searchbox',
    autoComplete: 'off',
    spellCheck: false,
    value: inputValue,
    'aria-controls': listId,
    'aria-activedescendant': activeId,
    onChange(event: React.ChangeEvent<HTMLInputElement>) {
      setInputValue(event.target.value);
    },
    onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
      if (event.nativeEvent.isComposing || event.key === 'Process') {
        event.stopPropagation();
        return;
      }
      const handler = keyHandlers[event.key];
      if (handler) {
        handler(event, event.currentTarget);
        return;
      }
      if (isPrintable(event)) {
        event.stopPropagation();
      }
    },
  } satisfies DefaultProps<'input'>;

  return useRender({
    defaultTagName: 'input',
    render,
    ref: [inputRef, ref],
    props: mergeProps<'input'>(ownProps, otherProps),
  });
});

function caretAt(input: HTMLInputElement, edge: 'start' | 'end') {
  const position = edge === 'start' ? 0 : input.value.length;
  return input.selectionStart === position && input.selectionEnd === position;
}

function isPrintable(event: React.KeyboardEvent) {
  return event.key.length === 1 && !event.ctrlKey && !event.metaKey;
}
