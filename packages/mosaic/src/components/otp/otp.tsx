'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useSpinDelay } from '../../hooks/use-spin-delay';
import { DirectionProvider } from '../../primitives/direction-provider';
import type { OtpProps as PrimitiveOtpProps } from '../../primitives/otp';
import { Otp as Primitive } from '../../primitives/otp';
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
  extends Omit<PrimitiveOtpProps, 'children' | 'maxLength' | 'className' | 'style' | 'ref'>, MosaicStyleProps {
  /** The number of boxes in the code. @default 6 */
  maxLength?: number;
  /** Colours every slot for the verification outcome. Defaults to the enclosing `Field`'s validity. */
  status?: OtpStatus;
  /** The size of each slot. @default 'md' */
  size?: OtpSize;
  /** Splits the slots into groups of this many, with a dash between groups. */
  groupSize?: number;
}

function OtpSlots({
  status,
  size,
  groupSize,
  dimmed,
  inputProps,
}: {
  status: OtpStatus;
  size: OtpSize;
  groupSize: number | undefined;
  dimmed: boolean;
  inputProps: Primitive.OtpInputProps & React.RefAttributes<HTMLInputElement>;
}) {
  const { slots, disabled, activeIndex } = Primitive.useOtp();
  const selecting = slots.filter(slot => slot.active).length > 1;
  const ringRef = React.useRef<HTMLSpanElement>(null);
  const glide = (on: boolean) => ringRef.current?.toggleAttribute('data-glide', on);

  return (
    <>
      <Primitive.Input
        {...inputProps}
        onKeyDownCapture={() => glide(!selecting)}
        onPointerDownCapture={() => glide(false)}
        onPasteCapture={() => glide(false)}
        onBlur={() => glide(false)}
      />
      <span
        aria-hidden
        data-status={status}
        data-visible={activeIndex !== null && !selecting && status !== 'success' && !dimmed ? '' : undefined}
        ref={ringRef}
        {...mergeStyleProps(themeProps('otp-ring'), stylex.props(reset.base, styles.ring))}
      />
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
          <Primitive.Slot
            index={slot.index}
            aria-invalid={status === 'error' ? true : undefined}
            {...mergeStyleProps(
              themeProps('otp-slot', { status, disabled }),
              stylex.props(
                reset.base,
                inputStyles.base,
                styles.slot,
                sizes[size],
                styles.anchor,
                styles.ringed,
                styles.forcedActive,
                slot.hasFakeCaret && styles.caret,
                selecting && slot.active && styles.selected,
                status === 'success' && styles.success,
                dimmed && inputStyles.disabled,
              ),
            )}
          />
        </React.Fragment>
      ))}
    </>
  );
}

/**
 * A fixed-length verification code field: one input drawn as a styled box per
 * character, so autofill and password managers see a single code field. The ref
 * points at that input, which a label targets.
 */
export const Otp = React.forwardRef<HTMLInputElement, OtpProps>(function MosaicOtp(
  {
    maxLength = CODE_LENGTH,
    status: statusProp,
    size = 'md',
    groupSize,
    disabled: disabledProp,
    required: requiredProp,
    id,
    'aria-invalid': ariaInvalidProp,
    'aria-label': ariaLabel,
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
    <DirectionProvider direction='ltr'>
      <Primitive.Root
        {...rest}
        dir='ltr'
        maxLength={maxLength}
        disabled={disabled}
        focusableWhenDisabled={focusableWhenDisabled}
        required={required}
        data-rejected={rejected ? '' : undefined}
        {...mergeStyleProps(
          themeProps('otp', { status, size, disabled, pending }),
          stylex.props(reset.base, styles.root, styles.rejected, xstyle),
        )}
      >
        <OtpSlots
          status={status}
          size={size}
          groupSize={groupSize}
          dimmed={(disabled && !focusableWhenDisabled) || slowCheck}
          inputProps={{
            ref,
            id: fieldProps?.id ?? id,
            'aria-invalid': status === 'error' ? true : undefined,
            'aria-label': ariaLabel,
            'aria-labelledby': fieldProps?.['aria-labelledby'] ?? ariaLabelledBy,
            'aria-describedby': fieldProps?.['aria-describedby'] ?? ariaDescribedBy,
            ...mergeStyleProps(themeProps('otp-input'), stylex.props(styles.input)),
          }}
        />
      </Primitive.Root>
    </DirectionProvider>
  );
});
