'use client';

import { useLatestRef } from '@floating-ui/react/utils';
import React from 'react';

import { readingDirectionKeys, useDirection } from '../direction-provider';

export interface UseChipListOptions {
  /** Selected values in chip order. Leave out values whose chips are animating out. */
  values: string[];
  remove: (value: string) => void;
  getInput: () => HTMLElement | null;
  disabled: boolean;
  /** Runs on ArrowUp or ArrowDown from a chip, before focus returns to the input. */
  onVerticalKey?: () => void;
}

export interface UseChipListReturn {
  registerChip: (value: string, element: HTMLElement | null) => void;
  focusChip: (value: string) => void;
  chipKeyDown: (event: React.KeyboardEvent<HTMLElement>, value: string) => void;
  inputKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  removeChip: (value: string) => void;
  disabled: boolean;
}

/**
 * Keyboard and focus for removable chips beside a text input. Chips stay out of the tab order.
 *
 * @example
 * const chips = useChipList({ values, remove, getInput: () => inputRef.current, disabled });
 * <div ref={el => chips.registerChip(value, el)} tabIndex={-1} onKeyDown={e => chips.chipKeyDown(e, value)} />
 * <input onKeyDown={chips.inputKeyDown} />
 */
export function useChipList(options: UseChipListOptions): UseChipListReturn {
  const { previousKey, nextKey } = readingDirectionKeys(useDirection());
  const optionsRef = useLatestRef({ ...options, previousKey, nextKey });
  const chips = React.useRef(new Map<string, HTMLElement>());

  const registerChip = React.useCallback((value: string, element: HTMLElement | null) => {
    if (element) {
      chips.current.set(value, element);
    } else {
      chips.current.delete(value);
    }
  }, []);

  const focus = React.useCallback(
    (value: string | undefined) => {
      const target = value === undefined ? optionsRef.current.getInput() : chips.current.get(value);
      target?.focus();
    },
    [optionsRef],
  );

  const chipKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLElement>, value: string) => {
      const { values, remove, disabled, onVerticalKey, previousKey, nextKey } = optionsRef.current;
      if (disabled || event.target !== event.currentTarget) {
        return;
      }
      const index = values.indexOf(value);
      if (index === -1) {
        return;
      }
      const { key } = event;
      if (key === previousKey || key === nextKey) {
        event.preventDefault();
        focus(values[key === previousKey ? index - 1 : index + 1]);
      } else if (key === 'Home' || key === 'End') {
        event.preventDefault();
        focus(key === 'Home' ? values[0] : values.at(-1));
      } else if (key === 'Backspace' || key === 'Delete') {
        event.preventDefault();
        focus(values[index + 1] ?? values[index - 1]);
        remove(value);
      } else if (key === 'Enter' || key === ' ' || key === 'Escape') {
        event.preventDefault();
        focus(undefined);
      } else if ((key === 'ArrowUp' || key === 'ArrowDown') && onVerticalKey) {
        event.preventDefault();
        onVerticalKey();
        focus(undefined);
      } else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        focus(undefined);
      }
    },
    [optionsRef, focus],
  );

  const inputKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      const { values, remove, disabled, previousKey } = optionsRef.current;
      const last = values.at(-1);
      if (disabled || last === undefined) {
        return;
      }
      const { value: text, selectionStart, selectionEnd } = event.currentTarget;
      if (event.key === 'Backspace' && text === '') {
        event.preventDefault();
        remove(last);
      } else if (event.key === previousKey && selectionStart === 0 && selectionEnd === 0) {
        event.preventDefault();
        focus(last);
      }
    },
    [optionsRef, focus],
  );

  const removeChip = React.useCallback(
    (value: string) => {
      const { remove, disabled } = optionsRef.current;
      if (disabled) {
        return;
      }
      focus(undefined);
      remove(value);
    },
    [optionsRef, focus],
  );

  const { disabled } = options;

  return React.useMemo(
    () => ({ registerChip, focusChip: focus, chipKeyDown, inputKeyDown, removeChip, disabled }),
    [registerChip, focus, chipKeyDown, inputKeyDown, removeChip, disabled],
  );
}
