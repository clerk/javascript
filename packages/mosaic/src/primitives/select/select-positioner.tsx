'use client';

import { FloatingFocusManager, FloatingList, FloatingOverlay } from '@floating-ui/react';
import React from 'react';

import { useScrollLock } from '../hooks/use-scroll-lock';
import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { parsePlacement } from '../utils/side-offset';
import { SelectContext } from './select-context';
import { useRequiredContext } from '../../utils/context';

export type SelectPositionerProps = ComponentProps<'div'>;

export const SelectPositioner = React.forwardRef<HTMLDivElement, SelectPositionerProps>(
  function SelectPositioner(props, ref) {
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
      returnFocusRef,
      setActiveIndex,
      alignItemWithTrigger,
      multiple,
    } = useRequiredContext(SelectContext, 'Select.Root');
    useScrollLock(mounted && alignItemWithTrigger);

    const side = alignItemWithTrigger ? 'none' : parsePlacement(placement).side;

    const floatingProps = getFloatingProps({
      onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
        if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          const items = elementsRef.current;
          if (event.key === 'Home') {
            const firstEnabled = items.findIndex(el => el != null && el.getAttribute('aria-disabled') !== 'true');
            if (firstEnabled !== -1) {
              setActiveIndex(firstEnabled);
            }
          } else {
            for (let i = items.length - 1; i >= 0; i--) {
              const el = items[i];
              if (el != null && el.getAttribute('aria-disabled') !== 'true') {
                setActiveIndex(i);
                break;
              }
            }
          }
        }
      },
    });

    const ownProps = {
      'data-side': side,
      'aria-multiselectable': multiple || undefined,
      style: floatingStyles,
    } satisfies DefaultProps<'div'>;

    const defaultProps = { ...ownProps, ...floatingProps };

    const merged = mergeProps<'div'>(defaultProps, otherProps);
    // The listbox id is owned by floating-ui's listbox role: a consumer-supplied
    // id must not override it, or the trigger's aria-controls pairing would
    // silently break.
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

    return (
      <>
        {/* An overlay on the trigger only works while the page holds still beneath it. */}
        {alignItemWithTrigger ? <FloatingOverlay /> : null}
        <FloatingFocusManager
          context={floatingContext}
          modal={false}
          returnFocus={returnFocusRef}
        >
          <FloatingList
            elementsRef={elementsRef}
            labelsRef={labelsRef}
          >
            {element}
          </FloatingList>
        </FloatingFocusManager>
      </>
    );
  },
);
