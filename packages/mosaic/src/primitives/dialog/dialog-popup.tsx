'use client';

import { FloatingFocusManager } from '@floating-ui/react';
import React from 'react';

import { type FocusTarget, type ResolvedInitialFocus, useFinalFocus, useInitialFocus } from '../hooks/use-focus-target';
import { type ComponentProps, type DefaultProps, Freeze, mergeProps, opensKeyboard, useRender } from '../utils';
import { DialogContext } from './dialog-context';
import { useRequiredContext } from '../../utils/context';

/** Where a popup's focus goes on open (`initialFocus`) or close (`finalFocus`); see `useFocusTarget`. */
export type DialogFocusTarget = FocusTarget;

/** Props for {@link DialogPopup}. */
export interface DialogPopupProps extends ComponentProps<'div'> {
  /**
   * Where focus moves when the dialog opens. Default: the first tabbable element inside it. A ref to a
   * text field is focused within the opening tap, so on iOS the keyboard opens with the dialog.
   */
  initialFocus?: DialogFocusTarget;
  /** Where focus returns when the dialog closes. Default: the trigger, via `useReturnFocus`. */
  finalFocus?: DialogFocusTarget;
}

// Focuses a text-field `initialFocus` inside the opening tap, the only focus iOS raises the keyboard for.
// A child, not a hook: React runs child layout effects first, so this lands before the focus manager's.
function OpeningFocus({ target }: { target: ResolvedInitialFocus }) {
  // eslint-disable-next-line react/refs -- This ref holds an imperative resource or the latest callback outside React state.
  const openingTarget = React.useRef(target).current;
  React.useLayoutEffect(() => {
    const element = typeof openingTarget === 'number' ? null : openingTarget.current;
    if (element && opensKeyboard(element) && element !== element.ownerDocument.activeElement) {
      element.focus({ preventScroll: true });
    }
  }, [openingTarget]);
  return null;
}

/** The dialog content container. Manages focus trapping via `FloatingFocusManager` and wires ARIA attributes from `Dialog.Title` and `Dialog.Description`. */
export const DialogPopup = React.forwardRef<HTMLDivElement, DialogPopupProps>(function DialogPopup(props, ref) {
  const { render, initialFocus, finalFocus, children, ...otherProps } = props;
  const {
    open,
    popupRef,
    refs,
    getFloatingProps,
    floatingContext,
    modal,
    isNested,
    isStacked,
    stackedChildCount,
    returnFocusRef,
    labelId,
    descriptionId,
    mounted,
    transitionProps,
  } = useRequiredContext(DialogContext, 'Dialog.Root');

  const resolvedInitialFocus = useInitialFocus(initialFocus, open, floatingContext);
  const resolvedReturnFocus = useFinalFocus(finalFocus, returnFocusRef, floatingContext);

  const ownProps = {
    'aria-labelledby': labelId,
    'aria-describedby': descriptionId,
  } satisfies DefaultProps<'div'>;

  const defaultProps = {
    ...ownProps,
    ...(isNested ? { 'data-nested': '' } : {}),
    // Both can be set at once, and that is the ordinary case rather than an edge: in a
    // panel -> prompt -> alert stack the middle dialog is stacked on one surface while another
    // is stacked on it.
    ...(isStacked ? { 'data-stacked': '' } : {}),
    ...(stackedChildCount > 0 ? { 'data-stack-base': '' } : {}),
    ...getFloatingProps(),
    ...transitionProps,
    // The popup outlives `open` by the length of its exit animation, and whatever closed it has
    // usually reset the state behind it — a machine returning to `idle`, a form clearing. The
    // contents hold their last frame on the way out instead of snapping back under the fade. The
    // popup element itself stays live, so `data-closed` / `data-ending-style` still land.
    children: (
      <>
        <Freeze frozen={!open}>{children}</Freeze>
        {open ? <OpeningFocus target={resolvedInitialFocus} /> : null}
      </>
    ),
  };

  const element = useRender({
    defaultTagName: 'div',
    render,
    enabled: mounted,
    // eslint-disable-next-line @typescript-eslint/unbound-method -- floating-ui types `setFloating` as a method, but it is a stable callback that does not use `this`.
    ref: [popupRef, refs.setFloating, ref],
    props: mergeProps<'div'>(defaultProps, otherProps),
  });

  if (!element) {
    return null;
  }

  return (
    <FloatingFocusManager
      context={floatingContext}
      modal={modal}
      outsideElementsInert={modal}
      initialFocus={resolvedInitialFocus}
      returnFocus={resolvedReturnFocus}
    >
      {element}
    </FloatingFocusManager>
  );
});
