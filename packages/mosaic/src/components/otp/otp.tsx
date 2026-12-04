'use client';

import { useMergeRefs } from '@floating-ui/react';
import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useSpinDelay } from '../../hooks/use-spin-delay';
import type { OtpProps as PrimitiveOtpProps } from '../../primitives/otp';
import { Otp as Primitive } from '../../primitives/otp';
import { autoUpdate } from '../../primitives/utils/dom';
import type { MosaicStyleProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { inputStyles } from '../../styles/input.styles';
import { reset } from '../../styles/reset.styles';
import { CODE_LENGTH } from '../../utils/verification';
import { useOptionalFieldControlProps } from '../field/field.context';
import { sizes, styles } from './otp.styles';

/** How the entered code currently reads back to the user. */
export type OtpStatus = 'neutral' | 'success' | 'error';

export type OtpSize = 'sm' | 'md';

export interface OtpProps
  extends Omit<PrimitiveOtpProps, 'children' | 'length' | 'className' | 'style' | 'ref'>, MosaicStyleProps {
  /** The number of boxes in the code. @default 6 */
  length?: number;
  /** Colours every slot for the verification outcome. Defaults to the enclosing `Field`'s validity. */
  status?: OtpStatus;
  /** The size of each slot. @default 'md' */
  size?: OtpSize;
  /** Splits the slots into groups of this many, with a dash between groups. */
  groupSize?: number;
}

const RAPID_ENTRY_MS = 150;
const RAPID_GLIDE_SHARE = 0.8;
const RAPID_GLIDE_MIN_MS = 16;
const RAPID_GLIDE_MAX_MS = 80;

const subscribeNothing = () => () => undefined;

function useSlotElements() {
  const elements = React.useRef<Array<HTMLInputElement | null>>([]);
  const refFor = React.useCallback(
    (index: number) => (element: HTMLInputElement | null) => {
      elements.current[index] = element;
    },
    [],
  );
  return { elements, refFor };
}

function OtpSlots({
  status,
  size,
  groupSize,
  dimmed,
  firstSlotRef,
}: {
  status: OtpStatus;
  size: OtpSize;
  groupSize: number | undefined;
  dimmed: boolean;
  firstSlotRef: React.ForwardedRef<HTMLInputElement>;
}) {
  const { slots, disabled, activeIndex } = Primitive.useOtp();
  const { elements, refFor } = useSlotElements();
  const firstRef = useMergeRefs([firstSlotRef, refFor(0)]);
  const ringRef = React.useRef<HTMLSpanElement>(null);
  const lastMove = React.useRef<{ index: number | null; at: number }>({ index: null, at: 0 });
  const glides = React.useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  React.useLayoutEffect(() => {
    const ring = ringRef.current;
    const slot = activeIndex === null ? null : elements.current[activeIndex];
    if (!ring || activeIndex === null || !slot) {
      lastMove.current = { index: null, at: 0 };
      return;
    }
    const now = performance.now();
    const previous = lastMove.current;
    const distance = previous.index === null ? null : Math.abs(activeIndex - previous.index);
    const elapsed = now - previous.at;
    const rapid = distance === 1 && elapsed < RAPID_ENTRY_MS;
    ring.toggleAttribute('data-snap', distance === null || distance > 1);
    ring.toggleAttribute('data-rapid', rapid);
    if (rapid) {
      const glide = Math.min(RAPID_GLIDE_MAX_MS, Math.max(RAPID_GLIDE_MIN_MS, elapsed * RAPID_GLIDE_SHARE));
      ring.style.setProperty('--_cl-otp-ring-duration', `${Math.round(glide)}ms`);
    } else {
      ring.style.removeProperty('--_cl-otp-ring-duration');
    }
    const place = () => {
      ring.style.setProperty('--_cl-otp-ring-x', `${slot.offsetLeft}px`);
      ring.style.setProperty('--_cl-otp-ring-width', `${slot.offsetWidth}px`);
      ring.style.setProperty('--_cl-otp-ring-height', `${slot.offsetHeight}px`);
    };
    lastMove.current = { index: activeIndex, at: now };
    return autoUpdate(slot, place);
  }, [activeIndex, elements, glides]);

  return (
    <>
      {slots.map(slot => (
        <React.Fragment key={slot.index}>
          {groupSize && slot.index > 0 && slot.index % groupSize === 0 ? (
            <span
              aria-hidden
              {...mergeStyleProps(themeProps('otp-separator'), stylex.props(reset.base, styles.separator))}
            >
              -
            </span>
          ) : null}
          <Primitive.Input
            index={slot.index}
            ref={slot.index === 0 ? firstRef : refFor(slot.index)}
            aria-invalid={status === 'error' ? true : undefined}
            {...mergeStyleProps(
              themeProps('otp-slot', { status, disabled }),
              stylex.props(
                reset.base,
                inputStyles.base,
                styles.slot,
                sizes[size],
                glides && styles.ringed,
                status === 'success' && styles.success,
                dimmed && inputStyles.disabled,
              ),
            )}
          />
        </React.Fragment>
      ))}
      {glides ? (
        <span
          ref={ringRef}
          aria-hidden
          data-status={status}
          data-visible={activeIndex !== null && status !== 'success' && !dimmed ? '' : undefined}
          {...stylex.props(reset.base, styles.ring)}
        />
      ) : null}
    </>
  );
}

/**
 * A fixed-length verification code field: one styled box per character, with focus
 * advancing as the code is typed and a pasted code spread across the boxes. The ref
 * points at the first slot, the input a label targets and where focus lands.
 */
export const Otp = React.forwardRef<HTMLInputElement, OtpProps>(function MosaicOtp(
  {
    length = CODE_LENGTH,
    status: statusProp,
    size = 'md',
    groupSize,
    disabled: disabledProp,
    required: requiredProp,
    id,
    'aria-invalid': ariaInvalidProp,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    xstyle,
    ...rest
  },
  ref,
) {
  const fieldProps = useOptionalFieldControlProps({
    id,
    disabled: disabledProp,
    required: requiredProp,
    ariaInvalid: ariaInvalidProp,
    ariaLabelledBy,
    ariaDescribedBy,
  });
  const disabled = fieldProps?.disabled ?? disabledProp ?? false;
  const required = fieldProps?.required ?? requiredProp;
  const ariaInvalid = fieldProps?.['aria-invalid'] ?? ariaInvalidProp;
  const status = statusProp ?? (ariaInvalid === true || ariaInvalid === 'true' ? 'error' : 'neutral');
  const focusableWhenDisabled = Boolean(fieldProps?.focusableWhenDisabled);
  const pending = disabled && focusableWhenDisabled;
  const slowCheck = useSpinDelay(pending || null) !== null;
  const [seenStatus, setSeenStatus] = React.useState(status);
  const [rejected, setRejected] = React.useState(false);
  if (status !== seenStatus) {
    setSeenStatus(status);
    setRejected(status === 'error');
  }

  return (
    <Primitive.Root
      {...rest}
      length={length}
      disabled={disabled}
      focusableWhenDisabled={focusableWhenDisabled}
      required={required}
      data-rejected={rejected ? '' : undefined}
      id={fieldProps?.id ?? id}
      {...mergeStyleProps(
        themeProps('otp', { status, size, disabled, pending }),
        stylex.props(reset.base, styles.root, styles.rejected, xstyle),
      )}
      aria-labelledby={fieldProps?.['aria-labelledby'] ?? ariaLabelledBy}
      aria-describedby={fieldProps?.['aria-describedby'] ?? ariaDescribedBy}
    >
      <OtpSlots
        status={status}
        size={size}
        groupSize={groupSize}
        dimmed={(disabled && !focusableWhenDisabled) || slowCheck}
        firstSlotRef={ref}
      />
    </Primitive.Root>
  );
});
