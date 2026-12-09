'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { Checkmark } from '../../icons/glyphs/checkmark';
import { Minus } from '../../icons/glyphs/minus';
import type { MosaicStyleProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { iconAlign } from '../../styles/icon-align.styles';
import { reset } from '../../styles/reset.styles';
import { useContextProps } from '../../utils/context';
import { useCheckedInput, useOptionalFieldContext, useOptionalFieldControlProps } from '../field/field.context';
import { Icon } from '../icon';
import { CheckboxContext } from './checkbox.context';
import { checkboxInputMarker } from './checkbox.markers.stylex';
import { indicatorSizes, sizes, styles } from './checkbox.styles';

export interface CheckboxProps
  extends Omit<React.ComponentPropsWithoutRef<'input'>, 'type' | 'size' | 'className' | 'style'>, MosaicStyleProps {
  size?: 'sm' | 'md';
  indeterminate?: boolean;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(function MosaicCheckbox(rawProps, ref) {
  const {
    size = 'md',
    indeterminate = false,
    disabled: disabledProp,
    required: requiredProp,
    id,
    'aria-invalid': ariaInvalid,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    checked: checkedProp,
    defaultChecked,
    onChange,
    xstyle,
    ...rest
  } = useContextProps(rawProps, CheckboxContext);
  const horizontalField = useOptionalFieldContext()?.orientation === 'horizontal';
  const checkedInput = useCheckedInput({ checked: checkedProp, defaultChecked, onChange });
  const setCheckedInput = checkedInput.ref;
  const fieldProps = useOptionalFieldControlProps({
    id,
    disabled: disabledProp,
    required: requiredProp,
    ariaInvalid,
    ariaLabelledBy,
    ariaDescribedBy,
    checked: checkedInput.checked,
  });
  const disabled = fieldProps?.disabled ?? disabledProp;
  const setInputRef = React.useCallback(
    (node: HTMLInputElement | null) => {
      if (node) {
        node.indeterminate = indeterminate;
      }
      setCheckedInput(node);
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [indeterminate, ref, setCheckedInput],
  );

  return (
    <span
      {...mergeStyleProps(
        themeProps('checkbox', { size, disabled }),
        stylex.props(reset.base, styles.root, sizes[size], horizontalField && iconAlign.text, xstyle),
      )}
    >
      <input
        ref={setInputRef}
        type='checkbox'
        checked={checkedProp}
        defaultChecked={defaultChecked}
        onChange={checkedInput.onChange}
        disabled={disabled}
        required={fieldProps?.required ?? requiredProp}
        id={fieldProps?.id ?? id}
        aria-invalid={fieldProps?.['aria-invalid'] ?? ariaInvalid}
        aria-labelledby={fieldProps?.['aria-labelledby'] ?? ariaLabelledBy}
        aria-describedby={fieldProps?.['aria-describedby'] ?? ariaDescribedBy}
        {...mergeStyleProps(
          themeProps('checkbox-input'),
          stylex.props(
            reset.base,
            focusOutline.visible,
            styles.input,
            styles.hitTarget,
            horizontalField && styles.fieldHitTarget,
            sizes[size],
            checkboxInputMarker,
          ),
          rest,
        )}
      />
      <span
        aria-hidden
        {...mergeStyleProps(
          themeProps('checkbox-indicator', { state: 'checked' }),
          stylex.props(reset.base, styles.indicator, indicatorSizes[size], styles.checkedIndicator),
        )}
      >
        <Icon
          glyph={Checkmark}
          size='inherit'
        />
      </span>
      <span
        aria-hidden
        {...mergeStyleProps(
          themeProps('checkbox-indicator', { state: 'indeterminate' }),
          stylex.props(reset.base, styles.indicator, indicatorSizes[size], styles.indeterminateIndicator),
        )}
      >
        <Icon
          glyph={Minus}
          size='inherit'
        />
      </span>
    </span>
  );
});
