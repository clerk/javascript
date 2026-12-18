'use client';

import { useLatestRef } from '@floating-ui/react/utils';
import React, { type CSSProperties, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';

import { DirectionContext, readingDirectionKeys } from '../direction-provider';
import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useRequiredContext } from '../utils/context';
import { OtpContext } from './otp-context';
import {
  fitsPattern,
  focusSelection,
  inputModeForPattern,
  insertCode,
  isValidCode,
  keySelection,
  type OtpSelection,
  pastedCode,
  patternAttribute,
  pressSelection,
  slotSelection,
} from './otp-utils';

export type OtpInputProps = ComponentProps<'input'>;

const BADGES = [
  '[data-lastpass-icon-root]',
  'com-1password-button',
  '[data-dashlanecreated]',
  '[style$="2147483647 !important;"]',
].join(',');
const BADGE_SPACE = 48;

const overlayStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  margin: 0,
  padding: 0,
  border: 0,
  outline: 'none',
  boxShadow: 'none',
  appearance: 'none',
  background: 'transparent',
  color: 'transparent',
  WebkitTextFillColor: 'transparent',
  caretColor: 'transparent',
  forcedColorAdjust: 'none',
  fontSize: 16,
  fontFamily: 'monospace',
  letterSpacing: '-0.5em',
};

const pushedBadgeStyle: CSSProperties = {
  width: `calc(100% + ${BADGE_SPACE}px)`,
};

const clipStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  overflow: 'clip',
};

export const OtpInput = React.forwardRef<HTMLInputElement, OtpInputProps>(function OtpInput(props, forwardedRef) {
  const { render, ...otherProps } = props;
  const {
    maxLength: length,
    disabled,
    focusableWhenDisabled,
    required,
    pattern,
    mask,
    name,
    initialValue,
    inputRef,
  } = useRequiredContext(OtpContext, 'Otp.Root');
  const { tooShort, pushBadge, handlers } = useOtpInputBehavior();

  const nativeDisabled = disabled && !focusableWhenDisabled;

  const state = { disabled };

  const defaultProps = {
    type: mask ? 'password' : 'text',
    defaultValue: initialValue,
    name: disabled ? undefined : name,
    maxLength: length,
    inputMode: inputModeForPattern(pattern),
    autoComplete: 'one-time-code',
    autoCorrect: 'off',
    autoCapitalize: 'off',
    spellCheck: false,
    disabled: nativeDisabled,
    ...(disabled && focusableWhenDisabled ? { readOnly: true, 'aria-disabled': true } : null),
    ...(required ? { required, minLength: length, pattern: patternAttribute(pattern, length, tooShort) } : null),
    style: pushBadge ? { ...overlayStyle, ...pushedBadgeStyle } : overlayStyle,
    ...handlers,
  } satisfies DefaultProps<'input'>;

  const element = useRender({
    defaultTagName: 'input',
    render,
    ref: [inputRef, forwardedRef],
    state,
    stateAttributesMapping: {
      disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
    },
    props: mergeProps<'input'>(defaultProps, otherProps),
  });

  return <span style={clipStyle}>{element}</span>;
});

function boundaryKey(key: string, keys: { previousKey: string; nextKey: string }): string | null {
  if (key === keys.previousKey) {
    return 'Home';
  }
  if (key === keys.nextKey) {
    return 'End';
  }
  return null;
}

function isFocused(el: HTMLElement): boolean {
  const root = el.getRootNode();
  const active = root instanceof Document || root instanceof ShadowRoot ? root.activeElement : null;
  return active === el;
}

function useOtpInputBehavior() {
  const context = useRequiredContext(OtpContext, 'Otp.Root');
  const {
    value,
    maxLength: length,
    disabled,
    pattern,
    initialValue,
    controlled,
    commit,
    setSelection,
    inputRef,
    slotIndexAt,
  } = context;
  const keys = readingDirectionKeys(React.useContext(DirectionContext));
  const [tooShort, setTooShort] = useState(false);
  const [pushBadge, setPushBadge] = useState(false);
  const [, requestSync] = useReducer((count: number) => count + 1, 0);

  const valueRef = useRef(value);
  const selectionRef = useRef<OtpSelection | null>(null);
  const insertingRef = useRef(false);
  const writingRef = useRef(false);
  const afterDeleteRef = useRef(false);
  const pointerTypeRef = useRef('');
  const badgeObserverRef = useRef<MutationObserver | null>(null);
  const badgeFrameRef = useRef(0);

  const editable = !disabled;

  function storeSelection(next: OtpSelection | null) {
    const previous = selectionRef.current;
    if (previous?.start === next?.start && previous?.end === next?.end) {
      return;
    }
    selectionRef.current = next;
    setSelection(next);
  }

  function select(el: HTMLInputElement, next: OtpSelection, direction?: 'forward' | 'backward') {
    el.setSelectionRange(next.start, next.end, direction);
    storeSelection({ start: next.start, end: next.end });
  }

  function syncSelection(el: HTMLInputElement) {
    if (!isFocused(el)) {
      return;
    }
    const current = { start: el.selectionStart ?? 0, end: el.selectionEnd ?? 0 };
    const deleted = afterDeleteRef.current && current.start === current.end;
    const next = deleted ? null : slotSelection(current, selectionRef.current, el.value.length, length);
    if (next) {
      select(el, next, next.direction);
    } else {
      storeSelection(current);
    }
  }

  function restore(el: HTMLInputElement, next: string) {
    const inserted = el.value.length - next.length;
    const caret = Math.max(0, (el.selectionStart ?? el.value.length) - Math.max(0, inserted));
    writingRef.current = true;
    el.value = next;
    writingRef.current = false;
    el.setSelectionRange(caret, caret);
  }

  function typed(el: HTMLInputElement, event: Event) {
    if (writingRef.current) {
      return;
    }
    const inputType = event instanceof InputEvent ? event.inputType : '';
    afterDeleteRef.current = inputType.startsWith('delete');
    const previous = valueRef.current;
    let next = el.value;
    if (!editable) {
      restore(el, previous);
      return;
    }
    if (next !== previous && !isValidCode(next, pattern, length)) {
      if (event instanceof InputEvent && event.isComposing) {
        return;
      }
      next = pastedCode(next, pattern)?.slice(0, length) ?? previous;
      restore(el, next);
    }
    if (next !== previous) {
      const typing = inputType === 'insertText' || inputType.startsWith('delete');
      valueRef.current = next;
      commit(next, typing && !insertingRef.current ? 'type' : 'insert');
    }
    requestSync();
    syncSelection(el);
  }

  function insert(el: HTMLInputElement, next: string) {
    insertingRef.current = true;
    try {
      el.setSelectionRange(0, el.value.length);
      // eslint-disable-next-line typescript/no-deprecated -- `insertText` is the only way to replace the value that the browser's undo stack records.
      const inserted = el.ownerDocument.execCommand?.('insertText', false, next);
      if (!inserted || el.value !== next) {
        el.value = next;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } finally {
      insertingRef.current = false;
    }
  }

  function insertMany(el: HTMLInputElement, text: string) {
    const code = pastedCode(text, pattern);
    if (!code) {
      return;
    }
    const previous = valueRef.current;
    const range = { start: el.selectionStart ?? previous.length, end: el.selectionEnd ?? previous.length };
    const next = insertCode(previous, range, code, length);
    if (next === previous) {
      commit(next, 'insert');
      return;
    }
    insert(el, next);
  }

  function pressSlot(el: HTMLInputElement, event: React.MouseEvent<HTMLInputElement>) {
    afterDeleteRef.current = false;
    const index = slotIndexAt(event.clientX, event.clientY);
    if (index === null || disabled) {
      return;
    }
    if (event.type === 'mousedown') {
      event.preventDefault();
      el.focus({ preventScroll: true });
    }
    select(el, pressSelection(index, el.value.length, length));
  }

  function checkBadge(el: HTMLInputElement): boolean {
    if (!el.ownerDocument.querySelector(BADGES)) {
      return false;
    }
    setPushBadge(true);
    return true;
  }

  function watchBadge(el: HTMLInputElement) {
    badgeObserverRef.current?.disconnect();
    if (checkBadge(el)) {
      return;
    }
    const observer = new MutationObserver(() => {
      if (checkBadge(el)) {
        observer.disconnect();
      }
    });
    observer.observe(el.ownerDocument.documentElement, { childList: true, subtree: true });
    badgeObserverRef.current = observer;
  }

  function beforeInput(el: HTMLInputElement, event: InputEvent) {
    const type = event.inputType;
    if (insertingRef.current || !type.startsWith('insert')) {
      return;
    }
    if (type === 'insertCompositionText' || type === 'insertFromPaste') {
      return;
    }
    const text = event.data ?? event.dataTransfer?.getData('text/plain') ?? '';
    if (text.length <= 1 && fitsPattern(text, pattern)) {
      return;
    }
    event.preventDefault();
    if (editable) {
      insertMany(el, text);
    }
  }

  function formReset(el: HTMLInputElement, event: Event) {
    setTimeout(() => {
      if (event.defaultPrevented) {
        return;
      }
      const next = controlled ? valueRef.current : initialValue;
      writingRef.current = true;
      el.value = next;
      writingRef.current = false;
      if (!controlled) {
        valueRef.current = next;
        commit(next, 'reset');
      }
      setTooShort(el.validity.tooShort);
      if (isFocused(el)) {
        select(el, focusSelection(next.length, length));
      }
      requestSync();
    });
  }

  function startWatchingBadge(el: HTMLInputElement) {
    cancelAnimationFrame(badgeFrameRef.current);
    badgeFrameRef.current = requestAnimationFrame(() => watchBadge(el));
  }

  function stopWatchingBadge() {
    cancelAnimationFrame(badgeFrameRef.current);
    badgeObserverRef.current?.disconnect();
  }

  useLayoutEffect(() => {
    valueRef.current = value;
    const el = inputRef.current;
    if (!el || el.value === value) {
      return;
    }
    writingRef.current = true;
    el.value = value;
    writingRef.current = false;
    if (isFocused(el)) {
      const next = focusSelection(value.length, length);
      el.setSelectionRange(next.start, next.end);
    }
  });

  useLayoutEffect(() => {
    setTooShort(inputRef.current?.validity.tooShort ?? false);
  }, [inputRef, value]);

  const nativeHandlers = useLatestRef({ beforeInput, syncSelection, formReset, startWatchingBadge });

  useEffect(() => {
    const el = inputRef.current;
    if (!el) {
      return;
    }
    const doc = el.ownerDocument;
    const onBeforeInput = (event: InputEvent) => nativeHandlers.current.beforeInput(el, event);
    const onSelection = () => nativeHandlers.current.syncSelection(el);
    const onReset = (event: Event) => {
      if (event.target === el.form) {
        nativeHandlers.current.formReset(el, event);
      }
    };
    el.addEventListener('beforeinput', onBeforeInput);
    el.addEventListener('select', onSelection);
    doc.addEventListener('selectionchange', onSelection);
    doc.addEventListener('reset', onReset, true);
    if (isFocused(el)) {
      nativeHandlers.current.startWatchingBadge(el);
    }
    return () => {
      cancelAnimationFrame(badgeFrameRef.current);
      badgeObserverRef.current?.disconnect();
      el.removeEventListener('beforeinput', onBeforeInput);
      el.removeEventListener('select', onSelection);
      doc.removeEventListener('selectionchange', onSelection);
      doc.removeEventListener('reset', onReset, true);
    };
  }, [inputRef, nativeHandlers]);

  const handlers = {
    onInput: (event: React.FormEvent<HTMLInputElement>) => typed(event.currentTarget, event.nativeEvent),
    onCompositionEnd: (event: React.CompositionEvent<HTMLInputElement>) =>
      typed(event.currentTarget, event.nativeEvent),
    onPaste: (event: React.ClipboardEvent<HTMLInputElement>) => {
      const text = event.clipboardData.getData('text/plain');
      if (!text) {
        return;
      }
      event.preventDefault();
      if (editable) {
        insertMany(event.currentTarget, text);
      }
    },
    onFocus: (event: React.FocusEvent<HTMLInputElement>) => {
      const el = event.currentTarget;
      select(el, focusSelection(el.value.length, length));
      startWatchingBadge(el);
    },
    onBlur: () => {
      stopWatchingBadge();
      storeSelection(null);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        afterDeleteRef.current = false;
      }
      if (event.nativeEvent.isComposing || event.shiftKey || event.altKey) {
        return;
      }
      const el = event.currentTarget;
      const boundary = event.ctrlKey || event.metaKey;
      if (boundary && event.key === 'Backspace') {
        event.preventDefault();
        if (editable && el.value) {
          insert(el, '');
        }
        return;
      }
      const key = boundary ? boundaryKey(event.key, keys) : event.key;
      if (key === null) {
        return;
      }
      const next = keySelection(key, selectionRef.current ?? { start: 0, end: 0 }, el.value.length, length, keys);
      if (!next) {
        return;
      }
      event.preventDefault();
      select(el, next);
    },
    onPointerDown: (event: React.PointerEvent<HTMLInputElement>) => {
      pointerTypeRef.current = event.pointerType;
    },
    onMouseDown: (event: React.MouseEvent<HTMLInputElement>) => {
      if (pointerTypeRef.current === 'mouse' && event.button === 0) {
        pressSlot(event.currentTarget, event);
      }
    },
    onClick: (event: React.MouseEvent<HTMLInputElement>) => {
      if (pointerTypeRef.current !== 'mouse') {
        pressSlot(event.currentTarget, event);
      }
    },
  };
  return {
    tooShort,
    pushBadge,
    handlers,
  };
}
