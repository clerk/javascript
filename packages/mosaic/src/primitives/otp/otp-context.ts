'use client';

import { createContext, type RefObject, useContext } from 'react';

import type { OtpPattern, OtpSelection } from './otp-utils';

/** A single Otp slot, as read through {@link useOtp}. */
export interface OtpSlot {
  /** The slot's position, `0`-based. */
  index: number;
  /** The character in this slot, or `null` when empty. */
  char: string | null;
  /** Whether typing goes to this slot: it holds the caret or its character is selected. */
  active: boolean;
  /** Whether this slot should draw a caret: it is active and empty. The real caret is hidden. */
  hasFakeCaret: boolean;
}

export type OtpCommitCause = 'type' | 'insert';

export interface OtpContextValue {
  value: string;
  maxLength: number;
  disabled: boolean;
  complete: boolean;
  slots: OtpSlot[];
  activeIndex: number | null;
  clear: () => void;
  focus: (index: number) => void;
  pattern: OtpPattern;
  mask: boolean;
  required: boolean;
  focusableWhenDisabled: boolean;
  name: string | undefined;
  initialValue: string;
  controlled: boolean;
  commit: (next: string, cause: OtpCommitCause) => void;
  selection: OtpSelection | null;
  setSelection: (selection: OtpSelection | null) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  rootRef: RefObject<HTMLDivElement | null>;
  registerSlot: (index: number, element: HTMLElement | null) => void;
  slotIndexAt: (x: number, y: number) => number | null;
}

export const OtpContext = createContext<OtpContextValue | null>(null);

export function useOtpContext(): OtpContextValue {
  const ctx = useContext(OtpContext);
  if (!ctx) {
    throw new Error('Otp compound components must be used within <Otp.Root>');
  }
  return ctx;
}

/**
 * Reads the current Otp state and actions. Use it to render one `<Otp.Slot>` per slot, show a
 * completion state, or drive a custom clear button. Must be called inside `<Otp.Root>`.
 */
export function useOtp(): Pick<
  OtpContextValue,
  'value' | 'maxLength' | 'disabled' | 'complete' | 'slots' | 'activeIndex' | 'clear' | 'focus'
> {
  const { value, maxLength, disabled, complete, slots, activeIndex, clear, focus } = useOtpContext();
  return { value, maxLength, disabled, complete, slots, activeIndex, clear, focus };
}
