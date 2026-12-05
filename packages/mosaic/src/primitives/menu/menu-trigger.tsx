'use client';

import { useListItem } from '@floating-ui/react';
import React, { useId, useLayoutEffect } from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useMenuContext } from './menu-context';

export interface MenuTriggerProps extends ComponentProps<'button'> {
  /**
   * The text `Menu.Input` matches a submenu trigger by. Required for a submenu trigger to be filtered.
   */
  label?: string;
}

export const MenuTrigger = React.forwardRef<HTMLButtonElement, MenuTriggerProps>(function MenuTrigger(props, ref) {
  const { label } = props;
  const { isNested, parentContext } = useMenuContext();
  const parent = isNested ? parentContext : null;
  const parentRegister = parent?.registerLabel;
  const registryId = useId();
  useLayoutEffect(() => {
    if (parentRegister == null || label == null) {
      return;
    }
    return parentRegister(registryId, label);
  }, [parentRegister, registryId, label]);

  const hidden = parent != null && label != null && !parent.matches(label);
  return hidden ? null : (
    <MenuTriggerElement
      ref={ref}
      {...props}
    />
  );
});

const MenuTriggerElement = React.forwardRef<HTMLButtonElement, MenuTriggerProps>(
  function MenuTriggerElement(props, ref) {
    const { render, label, id: idProp, ...otherProps } = props;
    const { open, isNested, refs, getReferenceProps, parentContext, hasInput, triggerId, setTriggerId } =
      useMenuContext();
    const id = idProp ?? triggerId;
    useLayoutEffect(() => {
      if (idProp == null) {
        return;
      }
      setTriggerId(idProp);
      return () => setTriggerId(null);
    }, [idProp, setTriggerId]);

    const item = useListItem({ label });
    const isActive = isNested && parentContext?.activeIndex === item.index;
    const setParentActiveItemId = parentContext?.setActiveItemId;
    useLayoutEffect(() => {
      if (!isActive || setParentActiveItemId == null) {
        return;
      }
      setParentActiveItemId(id);
      return () => setParentActiveItemId(null);
    }, [isActive, id, setParentActiveItemId]);

    const state = { open };

    let referenceProps: Record<string, unknown>;

    if (isNested && parentContext) {
      referenceProps = getReferenceProps(parentContext.getItemProps());
    } else {
      referenceProps = getReferenceProps();
    }

    if (hasInput) {
      delete referenceProps['aria-activedescendant'];
    }

    const ownProps = {
      type: 'button',
      ...(isNested && {
        role: 'menuitem',
        tabIndex: isActive ? 0 : -1,
      }),
    } satisfies DefaultProps<'button'>;

    const defaultProps = { ...ownProps, ...referenceProps, id };

    return useRender({
      defaultTagName: 'button',
      render,
      // eslint-disable-next-line @typescript-eslint/unbound-method -- floating-ui types `setReference` as a method, but it is a stable callback that does not use `this`.
      ref: [refs.setReference, isNested ? item.ref : null, ref ?? null],
      state,
      stateAttributesMapping: {
        open: (v: boolean): Record<string, string> | null => (v ? { 'data-open': '' } : { 'data-closed': '' }),
      },
      props: mergeProps<'button'>(defaultProps, otherProps),
    });
  },
);
