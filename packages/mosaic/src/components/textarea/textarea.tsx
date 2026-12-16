'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useRender } from '../../primitives/utils';
import { useContextProps } from '../../primitives/utils/context';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { inputStyles } from '../../styles/input.styles';
import { reset } from '../../styles/reset.styles';
import { sizes, styles as textInput } from '../../styles/text-input.styles';
import { useOptionalFieldControlProps } from '../field/field.context';
import { InputContext } from '../input';
import { styles } from './textarea.styles';

export interface TextareaProps extends MosaicComponentProps<'textarea'> {
  size?: 'sm' | 'md' | 'lg';
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function MosaicTextarea(
  { size: sizeProp, rows = 4, render, xstyle, ...props },
  ref,
) {
  const { size = 'md' } = useContextProps({ size: sizeProp }, InputContext);
  const field = useOptionalFieldControlProps({
    id: props.id,
    disabled: props.disabled,
    required: props.required,
    ariaInvalid: props['aria-invalid'],
    ariaLabelledBy: props['aria-labelledby'],
    ariaDescribedBy: props['aria-describedby'],
  });
  const disabled = field?.disabled ?? props.disabled ?? false;
  const keepsFocus = disabled && field?.focusableWhenDisabled;

  return useRender({
    defaultTagName: 'textarea',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('textarea', { size, disabled }),
        stylex.props(
          reset.base,
          textInput.base,
          sizes[size],
          inputStyles.base,
          styles.base,
          styles.rows(rows),
          disabled && inputStyles.disabled,
          disabled && styles.disabled,
          xstyle,
        ),
        props,
      ),
      rows,
      id: field?.id ?? props.id,
      disabled: disabled && !keepsFocus,
      ...(keepsFocus ? { readOnly: true, 'aria-disabled': true } : null),
      required: field?.required ?? props.required,
      'aria-invalid': field?.['aria-invalid'] ?? props['aria-invalid'],
      'aria-labelledby': field?.['aria-labelledby'] ?? props['aria-labelledby'],
      'aria-describedby': field?.['aria-describedby'] ?? props['aria-describedby'],
    },
  });
});
