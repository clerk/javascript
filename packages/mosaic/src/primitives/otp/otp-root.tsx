'use client';

import React, { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useControllableState } from '../hooks/use-controllable-state';
import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { type OtpCommitCause, OtpContext, type OtpContextValue, type OtpSlot } from './otp-context';
import { isActiveSlot, type OtpPattern, type OtpSelection, pressSelection, sanitize } from './otp-utils';

export interface OtpProps extends Omit<ComponentProps<'div'>, 'value' | 'defaultValue' | 'onChange'> {
  /** The number of slots (characters) in the code. */
  maxLength: number;
  /** Controlled value. */
  value?: string;
  /** Initial value (uncontrolled). A form reset returns here. @default '' */
  defaultValue?: string;
  /** Called with the full value whenever it changes. */
  onValueChange?: (value: string) => void;
  /** Called with the value when typing, pasting or autofill fills every slot, or a full code is pasted again. */
  onComplete?: (value: string) => void;
  /** Allowed character set; other characters are ignored. @default 'digits' */
  pattern?: OtpPattern;
  /** Makes `<Otp.Input>` a password input and `<Otp.Slot>` show a bullet. @default false */
  mask?: boolean;
  /** Submits the value under this `name` from `<Otp.Input>`, so the field works inside a plain `<form>`. */
  name?: string;
  /** Disables the field. @default false */
  disabled?: boolean;
  /** Keeps a disabled field focusable: read-only and `aria-disabled` rather than natively disabled. @default false */
  focusableWhenDisabled?: boolean;
  /** Requires a whole code before the enclosing form submits. @default false */
  required?: boolean;
  children: ReactNode;
}

export const OtpRoot = React.forwardRef<HTMLDivElement, OtpProps>(function OtpRoot(props, forwardedRef) {
  const {
    render,
    maxLength: length,
    value: valueProp,
    defaultValue = '',
    onValueChange,
    onComplete,
    pattern = 'digits',
    mask = false,
    name,
    disabled = false,
    focusableWhenDisabled = false,
    required = false,
    children,
    ...otherProps
  } = props;

  const [rawValue, setRawValue] = useControllableState(valueProp, defaultValue, onValueChange);
  const value = sanitize(rawValue, pattern, length);
  const initialValue = sanitize(defaultValue, pattern, length);
  const [selection, setSelection] = useState<OtpSelection | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const slotElements = useRef(new Map<number, HTMLElement>());
  const pendingCompleteRef = useRef<string | null>(null);

  const registerSlot = useCallback((index: number, element: HTMLElement | null) => {
    if (element) {
      slotElements.current.set(index, element);
    } else {
      slotElements.current.delete(index);
    }
  }, []);

  const slotIndexAt = useCallback((x: number, y: number) => {
    const hits = document.elementsFromPoint(x, y);
    for (const [index, element] of slotElements.current) {
      if (hits.some(hit => element === hit || element.contains(hit))) {
        return index;
      }
    }
    return null;
  }, []);

  const commit = useCallback(
    (next: string, cause: OtpCommitCause) => {
      const completes = next.length === length && (value.length < length || cause === 'insert');
      if (next === value) {
        if (completes && cause === 'insert') {
          onComplete?.(next);
        }
        return;
      }
      pendingCompleteRef.current = completes ? next : null;
      setRawValue(next);
    },
    [length, value, onComplete, setRawValue],
  );

  useEffect(() => {
    const pending = pendingCompleteRef.current;
    pendingCompleteRef.current = null;
    if (pending === value) {
      onComplete?.(value);
    }
  }, [value, onComplete]);

  const focus = useCallback(
    (index: number) => {
      const input = inputRef.current;
      if (!input) {
        return;
      }
      input.focus({ preventScroll: true });
      const next = pressSelection(Math.max(0, index), input.value.length, length);
      input.setSelectionRange(next.start, next.end);
      setSelection(next);
    },
    [length],
  );

  const clear = useCallback(() => {
    commit('', 'type');
    inputRef.current?.focus({ preventScroll: true });
  }, [commit]);

  const slots = useMemo<OtpSlot[]>(
    () =>
      Array.from({ length }, (_, index) => {
        const char = value[index] ?? null;
        const active = isActiveSlot(index, selection);
        return { index, char, active, hasFakeCaret: active && char === null };
      }),
    [length, value, selection],
  );
  const activeIndex = slots.find(slot => slot.active)?.index ?? null;
  const complete = value.length === length;
  const controlled = valueProp !== undefined;

  const contextValue = useMemo<OtpContextValue>(
    () => ({
      value,
      maxLength: length,
      disabled,
      complete,
      slots,
      activeIndex,
      clear,
      focus,
      pattern,
      mask,
      required,
      focusableWhenDisabled,
      name,
      initialValue,
      controlled,
      commit,
      selection,
      setSelection,
      inputRef,
      rootRef,
      registerSlot,
      slotIndexAt,
    }),
    [
      value,
      length,
      disabled,
      complete,
      slots,
      activeIndex,
      clear,
      focus,
      pattern,
      mask,
      required,
      focusableWhenDisabled,
      name,
      initialValue,
      controlled,
      commit,
      selection,
      registerSlot,
      slotIndexAt,
    ],
  );

  const state = { disabled, complete, empty: value.length === 0 };

  const defaultProps = {
    style: { position: 'relative' },
    children,
  } satisfies DefaultProps<'div'>;

  return (
    <OtpContext.Provider value={contextValue}>
      {useRender({
        defaultTagName: 'div',
        ref: [rootRef, forwardedRef],
        render,
        state,
        stateAttributesMapping: {
          disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
          complete: (v: boolean) => (v ? { 'data-complete': '' } : null),
          empty: (v: boolean) => (v ? { 'data-empty': '' } : null),
        },
        props: mergeProps<'div'>(defaultProps, otherProps),
      })}
    </OtpContext.Provider>
  );
});
