'use client';

import { FloatingFocusManager } from '@floating-ui/react';
import React from 'react';

import { type ComponentProps, type DefaultProps, isHoverOpen, isKeyboardOpen, mergeProps, useRender } from '../utils';
import { OrderedList } from '../utils/ordered-list';
import { parsePlacement } from '../utils/side-offset';
import { useMenuContext } from './menu-context';

export type MenuPositionerProps = ComponentProps<'div'>;

export const MenuPositioner = React.forwardRef<HTMLDivElement, MenuPositionerProps>(
  function MenuPositioner(props, ref) {
    const { render, ...otherProps } = props;
    const {
      mounted,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getFloatingProps,
      elementsRef,
      labelsRef,
      isNested,
      returnFocusRef,
      hasInput,
      inputRef,
      touchPressRef,
      triggerId,
    } = useMenuContext();

    const side = parsePlacement(placement).side;

    const floatingProps = getFloatingProps();

    const ownProps = {
      ...(hasInput && { 'aria-labelledby': triggerId }),
      'data-side': side,
      style: floatingStyles,
    } satisfies DefaultProps<'div'>;

    const defaultProps = { ...ownProps, ...floatingProps };

    const merged = mergeProps<'div'>(defaultProps, otherProps);
    if (hasInput) {
      delete merged['aria-activedescendant'];
      delete merged['aria-orientation'];
    }
    // The menu id is owned by floating-ui's menu role: a consumer-supplied id must
    // not override it, or the trigger's aria-controls pairing would silently break.
    const wiredId = floatingProps['id'];
    if (typeof wiredId === 'string') {
      merged.id = wiredId;
    }

    const element = useRender({
      defaultTagName: 'div',
      render,
      enabled: mounted,
      // eslint-disable-next-line @typescript-eslint/unbound-method -- floating-ui types `setFloating` as a method, but it is a stable callback that does not use `this`.
      ref: [refs.setFloating, ref],
      props: merged,
    });

    if (!element) {
      return null;
    }

    function initialFocus() {
      const keyboardOpen = isKeyboardOpen(floatingContext);
      if (isHoverOpen(floatingContext)) {
        return -1;
      }
      if (hasInput) {
        return touchPressRef.current && !keyboardOpen ? -1 : inputRef;
      }
      if (isNested) {
        return -1;
      }
      return keyboardOpen ? 0 : refs.floating;
    }

    return (
      <FloatingFocusManager
        context={floatingContext}
        modal={false}
        initialFocus={initialFocus()}
        returnFocus={isNested ? false : returnFocusRef}
      >
        <OrderedList
          elementsRef={elementsRef}
          labelsRef={labelsRef}
        >
          {element}
        </OrderedList>
      </FloatingFocusManager>
    );
  },
);
