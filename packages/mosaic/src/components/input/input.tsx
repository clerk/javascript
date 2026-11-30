'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useRender } from '../../primitives/utils';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { inputStyles } from '../../styles/input.styles';
import { reset } from '../../styles/reset.styles';
import { useContextProps } from '../../utils/context';
import { useOptionalFieldControlProps } from '../field/field.context';
import { useOptionalInputGroupContext } from '../input-group/input-group.context';
import { sizes, styles } from './input.styles';

/** `default` provides field chrome; `ghost` keeps input sizing while its container provides chrome and focus styling. */
export type InputVariant = 'default' | 'ghost';

export interface InputProps extends Omit<MosaicComponentProps<'input'>, 'size'> {
  size?: 'sm' | 'md' | 'lg';
  /** Defaults to `ghost` inside InputGroup and `default` elsewhere. */
  variant?: InputVariant;
}

export const InputContext = React.createContext<Partial<InputProps> | null>(null);

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function MosaicInput(rawProps, forwardedRef) {
  const {
    size: sizeProp,
    variant: variantProp,
    disabled: disabledProp,
    required: requiredProp,
    render,
    xstyle,
    id,
    'aria-invalid': ariaInvalid,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    ...rest
  } = useContextProps(rawProps, InputContext);
  const inputGroup = useOptionalInputGroupContext();
  const variant = variantProp ?? (inputGroup ? 'ghost' : 'default');
  const fieldProps = useOptionalFieldControlProps({
    id,
    disabled: disabledProp,
    required: requiredProp,
    ariaInvalid,
    ariaLabelledBy,
    ariaDescribedBy,
  });
  const size = inputGroup?.size ?? sizeProp ?? 'md';
  const disabled = inputGroup?.disabled || fieldProps?.disabled || disabledProp || false;
  const keepsFocus = disabled && (fieldProps?.focusableWhenDisabled ?? false);
  const required = fieldProps?.required ?? requiredProp;
  const ariaInvalidValue = inputGroup?.invalid ? true : (fieldProps?.['aria-invalid'] ?? ariaInvalid);

  return useRender({
    defaultTagName: 'input',
    render,
    ref: [forwardedRef, inputGroup?.inputRef],
    props: {
      disabled: disabled && !keepsFocus,
      ...(keepsFocus ? { readOnly: true, 'aria-disabled': true } : null),
      required,
      id: fieldProps?.id ?? id,
      'aria-invalid': ariaInvalidValue,
      'aria-labelledby': fieldProps?.['aria-labelledby'] ?? ariaLabelledBy,
      'aria-describedby': fieldProps?.['aria-describedby'] ?? ariaDescribedBy,
      ...mergeStyleProps(
        themeProps('input', { size, variant, disabled }),
        stylex.props(
          reset.base,
          styles.base,
          sizes[size],
          variant === 'default' && inputStyles.base,
          variant === 'ghost' && styles.ghost,
          variant === 'default' && disabled && inputStyles.disabled,
          xstyle,
        ),
        rest,
      ),
    },
  });
});
