'use client';

import React, { useCallback } from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useRequiredContext } from '../utils/context';
import { OtpContext } from './otp-context';

export interface OtpSlotProps extends ComponentProps<'div'> {
  /** Which character of the code this slot shows, `0`-based (typically from `useOtp().slots`). */
  index: number;
}

export const OtpSlot = React.forwardRef<HTMLDivElement, OtpSlotProps>(function OtpSlot(props, forwardedRef) {
  const { render, index, ...otherProps } = props;
  const { slots, disabled, mask, registerSlot } = useRequiredContext(OtpContext, 'Otp.Root');
  const slot = slots[index];
  const char = slot?.char ?? null;

  const registerRef = useCallback(
    (element: HTMLDivElement | null) => registerSlot(index, element),
    [registerSlot, index],
  );

  const state = {
    active: slot?.active ?? false,
    filled: char !== null,
    fakeCaret: slot?.hasFakeCaret ?? false,
    disabled,
  };

  const defaultProps = {
    'aria-hidden': true,
    children: mask && char ? '•' : char,
  } satisfies DefaultProps<'div'>;

  return useRender({
    defaultTagName: 'div',
    render,
    ref: [registerRef, forwardedRef],
    state,
    stateAttributesMapping: {
      active: (v: boolean) => (v ? { 'data-active': '' } : null),
      filled: (v: boolean) => (v ? { 'data-filled': '' } : null),
      fakeCaret: (v: boolean) => (v ? { 'data-fake-caret': '' } : null),
      disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
    },
    props: mergeProps<'div'>(defaultProps, otherProps),
  });
});
