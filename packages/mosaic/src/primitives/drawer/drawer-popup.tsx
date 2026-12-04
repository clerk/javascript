'use client';

import { FloatingFocusManager } from '@floating-ui/react';
import React, { useEffect } from 'react';

import { type FocusTarget, useFinalFocus } from '../hooks/use-focus-target';
import {
  acquireKeyboardInset,
  type ComponentProps,
  type DefaultProps,
  guardKeyboardFocus,
  guardKeyboardTouch,
  mergeProps,
  useRender,
} from '../utils';
import { DrawerAttrs, DrawerCssVars } from './css-vars';
import { DrawerContext } from './drawer-context';
import { useRequiredContext } from '../../utils/context';

/** Props for {@link DrawerPopup}. */
export interface DrawerPopupProps extends ComponentProps<'div'> {
  /**
   * Where focus returns when the drawer closes. Default: the trigger, via `useReturnFocus`. The
   * function form is called with the close's interaction type and may return an element.
   */
  finalFocus?: FocusTarget;
}

/**
 * The drawer sheet (`role="dialog"`). Hosts the drag gesture, focus trapping
 * (`FloatingFocusManager`), and ARIA wiring. Unless `Drawer.Root` sets
 * `autoFocus`, focus moves to the sheet container rather than its first field, so
 * opening on touch does not summon the keyboard.
 */
export const DrawerPopup = React.forwardRef<HTMLDivElement, DrawerPopupProps>(function DrawerPopup(props, ref) {
  const { render, finalFocus, ...otherProps } = props;
  const {
    popupRef,
    refs,
    getFloatingProps,
    floatingContext,
    modal,
    returnFocusRef,
    labelId,
    descriptionId,
    mounted,
    transitionProps,
    drag,
    autoFocus,
    repositionInputs,
    snapPoints,
    activeSnapPointIndex,
    snapRestOffset,
    isNested,
    nestedOpenCount,
  } = useRequiredContext(DrawerContext, 'Drawer.Root');

  // The nested-child count is a raw CSS input for the styled stack math. Written
  // imperatively (a `--*` custom property) rather than via React inline style.
  useEffect(() => {
    popupRef.current?.style.setProperty(DrawerCssVars.nestedCount, String(nestedOpenCount));
  }, [popupRef, nestedOpenCount]);

  // Apply the resting snap-point offset here (the popup owns the ref and is
  // mounted), covering initial open and controlled `activeSnapPoint` changes.
  useEffect(() => {
    if (snapRestOffset === null) {
      return;
    }
    popupRef.current?.style.setProperty(DrawerCssVars.snapOffset, `${snapRestOffset}px`);
  }, [popupRef, snapRestOffset]);

  useEffect(() => {
    const popup = popupRef.current;
    if (!repositionInputs || !mounted || !popup) {
      return;
    }
    const releaseInset = acquireKeyboardInset();
    const releaseTouch = guardKeyboardTouch(popup);
    const releaseFocus = guardKeyboardFocus(popup);
    return () => {
      releaseFocus();
      releaseTouch();
      releaseInset();
    };
  }, [popupRef, repositionInputs, mounted]);

  const ownProps = {
    tabIndex: -1,
    'aria-labelledby': labelId,
    'aria-describedby': descriptionId,
    style: { touchAction: 'none' as const },
    // Always attached; `handleOnly` is enforced inside the engine's pointer-down gate.
    onPointerDown: drag.onPointerDown,
    onPointerMove: drag.onPointerMove,
    onPointerUp: drag.onPointerUp,
    onPointerCancel: drag.onPointerCancel,
  } satisfies DefaultProps<'div'>;

  const withFloating = mergeProps<'div'>(ownProps, getFloatingProps());
  const defaultProps = mergeProps<'div'>(withFloating, transitionProps);

  // An empty array carries no snap points, so it must not surface snap state.
  const hasSnapPoints = snapPoints !== undefined && snapPoints.length > 0;
  const state = {
    swiping: drag.isDragging,
    snap: hasSnapPoints ? activeSnapPointIndex : null,
    expanded: hasSnapPoints ? activeSnapPointIndex === snapPoints.length - 1 : false,
    nested: isNested,
    nestedOpen: nestedOpenCount > 0,
  };

  const element = useRender({
    defaultTagName: 'div',
    render,
    enabled: mounted,
    // eslint-disable-next-line @typescript-eslint/unbound-method -- floating-ui types `setFloating` as a method, but it is a stable callback that does not use `this`.
    ref: [popupRef, refs.setFloating, ref],
    state,
    stateAttributesMapping: {
      swiping: (v): Record<string, string> | null => (v ? { [DrawerAttrs.swiping]: '' } : null),
      snap: (v): Record<string, string> | null => (v === null ? null : { [DrawerAttrs.snap]: String(v) }),
      expanded: (v): Record<string, string> | null => (v ? { [DrawerAttrs.expanded]: '' } : null),
      nested: (v): Record<string, string> | null => (v ? { [DrawerAttrs.nested]: '' } : null),
      nestedOpen: (v): Record<string, string> | null => (v ? { [DrawerAttrs.nestedOpen]: '' } : null),
    },
    props: mergeProps<'div'>(defaultProps, otherProps),
  });

  const resolvedReturnFocus = useFinalFocus(finalFocus, returnFocusRef, floatingContext);

  if (!element) {
    return null;
  }

  return (
    <FloatingFocusManager
      context={floatingContext}
      modal={modal}
      outsideElementsInert={modal}
      initialFocus={autoFocus ? undefined : popupRef}
      returnFocus={resolvedReturnFocus}
    >
      {element}
    </FloatingFocusManager>
  );
});
