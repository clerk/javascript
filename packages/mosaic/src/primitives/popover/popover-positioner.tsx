'use client';

import { FloatingFocusManager } from '@floating-ui/react';
import React from 'react';

import { type ComponentProps, type DefaultProps, isKeyboardOpen, mergeProps, useRender } from '../utils';
import { parsePlacement } from '../utils/side-offset';
import { PopoverContext } from './popover-context';
import { useRequiredContext } from '../../utils/context';

export interface PopoverPositionerProps extends ComponentProps<'div'> {
  /** Positions against this element instead of the trigger. */
  anchor?: HTMLElement | null;
}

export const PopoverPositioner = React.forwardRef<HTMLDivElement, PopoverPositionerProps>(
  function PopoverPositioner(props, ref) {
    const { anchor, render, ...otherProps } = props;
    const {
      mounted,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getFloatingProps,
      modal,
      initialFocus,
      returnFocusRef,
      labelId,
      descriptionId,
      hasTitle,
      hasDescription,
    } = useRequiredContext(PopoverContext, 'Popover.Root');

    const restoreReference = React.useCallback(() => refs.setPositionReference(refs.domReference.current), [refs]);

    React.useLayoutEffect(() => {
      if (!anchor) {
        return;
      }
      refs.setPositionReference(anchor);
      return restoreReference;
    }, [anchor, refs, restoreReference]);

    const side = parsePlacement(placement).side;

    const ownProps = {
      'data-side': side,
      style: floatingStyles,
      ...(hasTitle && { 'aria-labelledby': labelId }),
      ...(hasDescription && { 'aria-describedby': descriptionId }),
    } satisfies DefaultProps<'div'>;

    const defaultProps = { ...ownProps, ...getFloatingProps() };

    const element = useRender({
      defaultTagName: 'div',
      render,
      enabled: mounted,
      // eslint-disable-next-line @typescript-eslint/unbound-method -- floating-ui types `setFloating` as a method, but it is a stable callback that does not use `this`.
      ref: [refs.setFloating, ref],
      props: mergeProps<'div'>(defaultProps, otherProps),
    });

    if (!element) {
      return null;
    }

    return (
      <FloatingFocusManager
        context={floatingContext}
        modal={modal}
        initialFocus={initialFocus === 'first' || isKeyboardOpen(floatingContext) ? 0 : refs.floating}
        returnFocus={returnFocusRef}
      >
        {element}
      </FloatingFocusManager>
    );
  },
);
