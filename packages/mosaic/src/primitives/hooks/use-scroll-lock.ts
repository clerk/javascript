'use client';

import { useLayoutEffect } from 'react';

import { canScrollToward, getComputedStyle } from '../utils/dom';
import { isIOS } from '../utils/platform';

let lockCount = 0;
let unlock = (): void => {};

export function useScrollLock(enabled: boolean): void {
  useLayoutEffect(() => {
    if (!enabled) {
      return;
    }
    lockCount += 1;
    if (lockCount === 1) {
      const restoreOverflow = lockPageScroll();
      const removeTouchGuard = isIOS() ? guardTouchScroll() : () => {};
      unlock = () => {
        restoreOverflow();
        removeTouchGuard();
      };
    }
    return () => {
      lockCount -= 1;
      if (lockCount === 0) {
        unlock();
      }
    };
  }, [enabled]);
}

function lockPageScroll(): () => void {
  const html = document.documentElement;
  const scroller = hasOwnOverflow(html) ? html : document.body;
  if (/hidden|clip/.test(getComputedStyle(scroller).overflowY)) {
    return () => {};
  }
  const previousGutter = html.style.scrollbarGutter;
  const previousOverflow = { overflowX: scroller.style.overflowX, overflowY: scroller.style.overflowY };
  if (window.innerWidth > html.clientWidth) {
    html.style.scrollbarGutter = 'stable';
  }
  Object.assign(scroller.style, { overflowX: 'hidden', overflowY: 'hidden' });
  return () => {
    html.style.scrollbarGutter = previousGutter;
    Object.assign(scroller.style, previousOverflow);
  };
}

/**
 * Cancels a one-finger drag unless something under it can scroll that way or takes the drag itself.
 * `overflow: hidden` does not stop iOS from rubber-banding the locked page, and with an on-screen
 * keyboard up it pans the visual viewport over the page instead. Listens on the document in the
 * capture phase, so it sees every drag, whichever overlay it starts in. A drag that starts on a
 * text selection passes, so its handles can still be dragged.
 */
function guardTouchScroll(): () => void {
  let lastX = 0;
  let lastY = 0;
  let onSelection = false;
  const onTouchStart = (event: TouchEvent) => {
    lastX = event.touches[0]?.clientX ?? 0;
    lastY = event.touches[0]?.clientY ?? 0;
    onSelection = holdsSelection(event.target);
  };
  const onTouchMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!touch) {
      return;
    }
    const deltaX = touch.clientX - lastX;
    const deltaY = touch.clientY - lastY;
    lastX = touch.clientX;
    lastY = touch.clientY;
    if (event.touches.length > 1 || !event.cancelable || onSelection) {
      return;
    }
    for (let node = event.target instanceof Element ? event.target : null; node; node = node.parentElement) {
      if (handlesOwnDrag(node) || canScrollToward(node, deltaX, deltaY)) {
        return;
      }
    }
    event.preventDefault();
  };
  document.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
  document.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
  return () => {
    document.removeEventListener('touchstart', onTouchStart, { capture: true });
    document.removeEventListener('touchmove', onTouchMove, { capture: true });
  };
}

function holdsSelection(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) {
    return false;
  }
  const selection = document.getSelection();
  if (selection && !selection.isCollapsed) {
    for (let index = 0; index < selection.rangeCount; index += 1) {
      if (selection.getRangeAt(index).intersectsNode(target)) {
        return true;
      }
    }
  }
  return (
    (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) &&
    target === document.activeElement &&
    (target.selectionStart ?? 0) < (target.selectionEnd ?? 0)
  );
}

/** A native slider, or anything that opts out of the browser's panning to take the drag itself. */
function handlesOwnDrag(element: Element): boolean {
  if (element instanceof HTMLInputElement && element.type === 'range') {
    return true;
  }
  const { touchAction } = getComputedStyle(element);
  return touchAction === 'none' || touchAction === 'pinch-zoom';
}

function hasOwnOverflow(element: Element): boolean {
  const style = getComputedStyle(element);
  return /auto|scroll|overlay|hidden|clip/.test(style.overflow + style.overflowX + style.overflowY);
}
