'use client';

import { useFloatingTree, useListItem } from '@floating-ui/react';
import React, { useId, useLayoutEffect } from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { withInteractionOrigin } from '../utils/interaction-origin';
import { useMenuContext } from './menu-context';

export interface MenuItemProps extends ComponentProps<'button'> {
  label: string;
  disabled?: boolean;
  closeOnClick?: boolean;
}

export const MenuItem = React.forwardRef<HTMLButtonElement, MenuItemProps>(function MenuItem(props, ref) {
  const { matches, registerLabel } = useMenuContext();
  const registryId = useId();
  useLayoutEffect(() => registerLabel(registryId, props.label), [registerLabel, registryId, props.label]);

  return matches(props.label) ? (
    <MenuItemElement
      ref={ref}
      {...props}
    />
  ) : null;
});

const MenuItemElement = React.forwardRef<HTMLButtonElement, MenuItemProps>(function MenuItemElement(props, ref) {
  const { render, label, disabled, closeOnClick = true, onClick: consumerOnClick, id: idProp, ...otherProps } = props;
  const { activeIndex, getItemProps, refs, hasInput, focusInput, setActiveItemId } = useMenuContext();
  const generatedId = useId();
  const id = idProp ?? generatedId;
  // When disabled, omit the consumer onClick entirely so mergeProps doesn't chain it.
  // When not disabled, add it back only if it's a function (avoids spreading onClick: undefined
  // which would overwrite the internal getItemProps handler via mergeProps). It runs with the
  // menu's trigger as the interaction origin, so a dialog it opens can return focus there.
  const safeOtherProps =
    !disabled && typeof consumerOnClick === 'function'
      ? {
          ...otherProps,
          onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
            const reference = refs.domReference.current;
            withInteractionOrigin(reference instanceof HTMLElement ? reference : null, () => consumerOnClick(event));
          },
        }
      : otherProps;
  const tree = useFloatingTree();
  const item = useListItem({ label: disabled ? null : label });
  const isActive = item.index === activeIndex;
  useLayoutEffect(() => {
    if (!isActive) {
      return;
    }
    setActiveItemId(id);
    return () => setActiveItemId(null);
  }, [isActive, id, setActiveItemId]);

  const state = {
    active: isActive,
    disabled: !!disabled,
  };

  const ownProps = {
    id,
    type: 'button',
    role: 'menuitem',
    tabIndex: isActive ? 0 : -1,
    ...(disabled && { 'aria-disabled': true }),
  } satisfies DefaultProps<'button'>;

  const defaultProps = {
    ...ownProps,
    ...getItemProps({
      onClick() {
        if (!disabled && closeOnClick) {
          tree?.events.emit('click');
        }
      },
    }),
  };
  const virtualFocusProps = hasInput
    ? {
        onClick() {
          focusInput();
        },
      }
    : {};

  return useRender({
    defaultTagName: 'button',
    render,
    ref: [item.ref, ref],
    state,
    stateAttributesMapping: {
      active: (v: boolean) => (v ? { 'data-active': '' } : null),
      disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
    },
    props: mergeProps<'button'>(mergeProps<'button'>(defaultProps, virtualFocusProps), safeOtherProps),
  });
});
