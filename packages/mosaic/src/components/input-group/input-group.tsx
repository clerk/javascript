'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useRender } from '../../primitives/utils';
import { Provider, useContextProps, useRequiredContext } from '../../primitives/utils/context';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { inputStyles } from '../../styles/input.styles';
import { reset } from '../../styles/reset.styles';
import { ButtonContext, InternalButtonContext } from '../button/button.context';
import { FieldContext } from '../field/field.context';
import { Input, InputContext } from '../input';
import type { InputGroupSize } from './input-group.context';
import { InputGroupContext, InternalInputGroupContext } from './input-group.context';
import { inputGroupScope } from './input-group.markers.stylex';
import { sizes, styles, textSizes } from './input-group.styles';

export interface InputGroupRootProps extends MosaicComponentProps<'div'> {
  disabled?: boolean;
  invalid?: boolean;
  size?: InputGroupSize;
}

const Root = React.forwardRef<HTMLDivElement, InputGroupRootProps>(function MosaicInputGroupRoot(props, ref) {
  const {
    render,
    xstyle,
    onClick,
    disabled: disabledProp,
    invalid: invalidProp,
    size = 'md',
    ...otherProps
  } = useContextProps(props, InputGroupContext);
  const field = React.useContext(FieldContext);
  const disabled = disabledProp ?? field?.disabled ?? false;
  const invalid = invalidProp ?? field?.invalid ?? false;
  const inputElementRef = React.useRef<HTMLInputElement | null>(null);
  const inputRef = React.useCallback((node: HTMLInputElement | null) => {
    inputElementRef.current = node;
  }, []);
  const context = React.useMemo(() => ({ disabled, invalid, inputRef, size }), [disabled, invalid, inputRef, size]);
  const inputDefaults = React.useMemo(() => ({ size, variant: 'ghost' }) as const, [size]);
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('input-group', { size, disabled, invalid }),
        stylex.props(
          reset.base,
          inputGroupScope,
          inputStyles.group,
          styles.root,
          sizes[size],
          disabled && inputStyles.disabled,
          xstyle,
        ),
        otherProps,
      ),
      onClick: (event: React.MouseEvent<HTMLDivElement>) => {
        onClick?.(event);
        if (event.defaultPrevented || disabled || !(event.target instanceof Element)) {
          return;
        }
        const interactive = event.target.closest(
          'button, input, select, textarea, a[href], label, summary, [tabindex], [role], [contenteditable]:not([contenteditable="false"])',
        );
        if (
          !event.currentTarget.contains(event.target) ||
          (interactive && interactive !== event.currentTarget && event.currentTarget.contains(interactive))
        ) {
          return;
        }
        inputElementRef.current?.focus();
      },
    },
  });

  return (
    <Provider
      values={[
        [InternalInputGroupContext, context],
        [InputGroupContext, null],
        [InputContext, inputDefaults],
      ]}
    >
      {element}
    </Provider>
  );
});

export type InputGroupAddonProps = MosaicComponentProps<'span'>;

const addonButtonSizes = { sm: 'xs', md: 'sm', lg: 'md' } as const;
const ADDON_BUTTON_STYLES = { styles: styles.button, sizeStyles: styles.buttonSize, iconStyles: styles.iconButton };

function useAddon(
  side: 'start' | 'end',
  { render, xstyle, ...props }: InputGroupAddonProps,
  ref: React.ForwardedRef<HTMLSpanElement>,
) {
  const group = useRequiredContext(InternalInputGroupContext, 'InputGroup.Root');
  const defaults = React.useMemo(
    () =>
      ({
        size: addonButtonSizes[group.size],
        shape: 'square',
        color: 'neutral',
        variant: 'ghost',
        disabled: group.disabled,
      }) as const,
    [group.disabled, group.size],
  );
  const element = useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps(side === 'start' ? 'input-group-start' : 'input-group-end', {
          size: group.size,
          disabled: group.disabled,
        }),
        stylex.props(reset.base, styles.addon, textSizes[group.size], styles[side], xstyle),
        props,
      ),
    },
  });
  return (
    <Provider
      values={[
        [ButtonContext, defaults],
        [InternalButtonContext, ADDON_BUTTON_STYLES],
      ]}
    >
      {element}
    </Provider>
  );
}

const Start = React.forwardRef<HTMLSpanElement, InputGroupAddonProps>(function MosaicInputGroupStart(props, ref) {
  return useAddon('start', props, ref);
});

const End = React.forwardRef<HTMLSpanElement, InputGroupAddonProps>(function MosaicInputGroupEnd(props, ref) {
  return useAddon('end', props, ref);
});

export { Root as InputGroupRoot, Input as InputGroupInput, Start as InputGroupStart, End as InputGroupEnd };
