'use client';

import { useFloatingTree } from '@floating-ui/react';
import React, { useLayoutEffect } from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useOrderedListItem } from '../utils/ordered-list';
import { useMenuContext } from './menu-context';

export type MenuTriggerProps = ComponentProps<'button'>;

export const MenuTrigger = React.forwardRef<HTMLButtonElement, MenuTriggerProps>(function MenuTrigger(props, ref) {
  const { render, id: idProp, ...otherProps } = props;
  const { open, isNested, refs, getReferenceProps, parentContext, hasInput, triggerId, setTriggerId } =
    useMenuContext();
  const id = idProp ?? triggerId;
  const tree = useFloatingTree();
  useLayoutEffect(() => {
    if (idProp == null) {
      return;
    }
    setTriggerId(idProp);
    return () => setTriggerId(null);
  }, [idProp, setTriggerId]);

  const item = useOrderedListItem();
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
    const parentNodeId = parentContext.nodeId;
    referenceProps = getReferenceProps(
      parentContext.getItemProps({
        onMouseMove(event: React.MouseEvent<HTMLButtonElement>) {
          tree?.events.emit('itemhover', { nodeId: parentNodeId, target: event.currentTarget });
        },
      }),
    );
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
});
