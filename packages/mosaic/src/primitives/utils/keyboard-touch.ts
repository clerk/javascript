import { opensKeyboard } from './dom';

const TAP_SLOP = 10;

/**
 * Touch handling around an on-screen keyboard, attached to the element that holds the fields: a
 * dialog's track or a drawer's popup.
 *
 * - A tap on a text field focuses it without the browser's reveal pan. iOS's pan stops at the end
 *   of the locked page and leaves the field under the keyboard; the keyboard inset lifts the
 *   overlay instead.
 * - Tapping a submit button leaves focus on the field, so the keyboard stays up while the form
 *   submits and through to whatever field comes next.
 *
 * Cancelling a drag that would pan the page is the scroll lock's job (`useScrollLock`).
 */
export function guardKeyboardTouch(element: HTMLElement): () => void {
  let startX = 0;
  let startY = 0;
  let moved = false;
  const onTouchStart = (event: TouchEvent) => {
    startX = event.touches[0]?.clientX ?? 0;
    startY = event.touches[0]?.clientY ?? 0;
    moved = event.touches.length > 1;
  };
  const onTouchMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!touch) {
      return;
    }
    moved ||= event.touches.length > 1 || Math.hypot(touch.clientX - startX, touch.clientY - startY) >= TAP_SLOP;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const target = event.target;
    const touch = event.changedTouches[0];
    const isTap =
      touch !== undefined && !moved && Math.hypot(touch.clientX - startX, touch.clientY - startY) < TAP_SLOP;
    const submit = target instanceof Element ? target.closest('button[type="submit"]') : null;
    if (isTap && submit instanceof HTMLButtonElement && opensKeyboard(document.activeElement)) {
      event.preventDefault();
      submit.click();
      return;
    }
    if (!isTap || !opensKeyboard(target) || target === document.activeElement || target.matches(':disabled')) {
      return;
    }
    event.preventDefault();
    target.focus({ preventScroll: true });
  };
  element.addEventListener('touchstart', onTouchStart, { passive: true });
  element.addEventListener('touchmove', onTouchMove, { passive: true });
  element.addEventListener('touchend', onTouchEnd);
  return () => {
    element.removeEventListener('touchstart', onTouchStart);
    element.removeEventListener('touchmove', onTouchMove);
    element.removeEventListener('touchend', onTouchEnd);
  };
}
