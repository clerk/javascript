'use client';

import {
  arrow,
  autoUpdate,
  type ElementProps,
  flip,
  FloatingNode,
  FloatingTree,
  offset,
  type Placement,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useFloatingNodeId,
  useFloatingParentNodeId,
  useInteractions,
  useRole,
} from '@floating-ui/react';
import { isVirtualPointerEvent } from '@floating-ui/react/utils';
import { type ReactNode, useCallback, useId, useMemo, useRef, useState } from 'react';

import { useControllableState } from '../hooks/use-controllable-state';
import { useReturnFocus } from '../hooks/use-return-focus';
import { useTransition } from '../hooks/use-transition';
import { cssVars } from '../utils/css-vars';
import { PopoverContext, type PopoverContextValue } from './popover-context';

export interface PopoverProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  placement?: Placement;
  sideOffset?: number;
  alignOffset?: number;
  modal?: boolean;
  /**
   * Where focus lands when the popup opens.
   *
   * - `'auto'` (default): the first tabbable element when opened with the keyboard,
   *   the popup itself when opened with a pointer, so a mouse click never puts a
   *   focus ring on a control the user did not navigate to.
   * - `'first'`: the first tabbable element, except after a touch or pen press,
   *   which focuses the popup itself so the on-screen keyboard stays closed. Use it
   *   for popups whose content is meant to be typed into immediately, such as a combobox.
   */
  initialFocus?: 'auto' | 'first';
  children: ReactNode;
}

function PopoverInner(props: PopoverProps) {
  const nodeId = useFloatingNodeId();
  const {
    placement: placementProp = 'bottom',
    sideOffset = 4,
    alignOffset = 0,
    modal = false,
    initialFocus = 'auto',
    children,
  } = props;

  const [open, setOpen] = useControllableState(props.open, props.defaultOpen ?? false, props.onOpenChange);
  const touchPressRef = useRef(false);
  const [touchOpen, setTouchOpen] = useState(false);
  const handleOpenChange = useCallback(
    (next: boolean) => {
      setTouchOpen(next && touchPressRef.current);
      setOpen(next);
    },
    [setOpen],
  );

  const labelId = useId();
  const descriptionId = useId();
  const [hasTitle, setHasTitle] = useState(false);
  const [hasDescription, setHasDescription] = useState(false);
  const setHasTitleCb = useCallback((v: boolean) => setHasTitle(v), []);
  const setHasDescriptionCb = useCallback((v: boolean) => setHasDescription(v), []);

  const arrowRef = useRef<SVGSVGElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const {
    refs,
    floatingStyles,
    context: floatingContext,
    placement,
  } = useFloating({
    nodeId,
    open,
    onOpenChange: handleOpenChange,
    placement: placementProp,
    middleware: [
      offset({ mainAxis: sideOffset, alignmentAxis: alignOffset }),
      flip({
        crossAxis: placementProp.includes('-'),
        fallbackAxisSideDirection: 'end',
        padding: 5,
      }),
      shift({ padding: 5 }),
      // eslint-disable-next-line react/refs -- This ref holds an imperative resource or the latest callback outside React state.
      arrow({ element: arrowRef }),
      cssVars({ sideOffset }),
    ],
    whileElementsMounted: autoUpdate,
  });

  const returnFocusRef = useReturnFocus(floatingContext);

  const { mounted, transitionProps } = useTransition({
    open,
    ref: popupRef,
  });

  const click = useClick(floatingContext);
  const dismiss = useDismiss(floatingContext);
  const role = useRole(floatingContext);
  const pressType = useMemo<ElementProps>(
    () => ({
      reference: {
        onPointerDown(event) {
          touchPressRef.current =
            (event.pointerType === 'touch' || event.pointerType === 'pen') && !isVirtualPointerEvent(event.nativeEvent);
        },
      },
    }),
    [],
  );

  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role, pressType]);

  const contextValue = useMemo<PopoverContextValue>(
    () => ({
      open,
      setOpen,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getReferenceProps,
      getFloatingProps,
      popupRef,
      arrowRef,
      modal,
      initialFocus,
      touchOpen,
      returnFocusRef,
      labelId,
      descriptionId,
      hasTitle,
      hasDescription,
      setHasTitle: setHasTitleCb,
      setHasDescription: setHasDescriptionCb,
      mounted,
      transitionProps,
    }),
    [
      open,
      setOpen,
      floatingContext,
      refs,
      floatingStyles,
      placement,
      getReferenceProps,
      getFloatingProps,
      modal,
      initialFocus,
      touchOpen,
      returnFocusRef,
      labelId,
      descriptionId,
      hasTitle,
      hasDescription,
      setHasTitleCb,
      setHasDescriptionCb,
      mounted,
      transitionProps,
    ],
  );

  return (
    <FloatingNode id={nodeId}>
      <PopoverContext.Provider value={contextValue}>{children}</PopoverContext.Provider>
    </FloatingNode>
  );
}

export function PopoverRoot(props: PopoverProps) {
  const parentId = useFloatingParentNodeId();

  if (parentId === null) {
    return (
      <FloatingTree>
        <PopoverInner {...props} />
      </FloatingTree>
    );
  }

  return <PopoverInner {...props} />;
}
