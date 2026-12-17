import { opensKeyboard } from './dom';
import { measureKeyboardInset } from './keyboard-inset';

export function guardKeyboardFocus(element: HTMLElement): () => void {
  const viewport = window.visualViewport;
  if (!viewport) {
    return () => {};
  }

  const onFocusIn = (event: FocusEvent) => {
    if (opensKeyboard(event.target)) {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      revealAboveKeyboard(event.target, element, viewport, reduced ? 'instant' : 'smooth');
    }
  };
  let frame: number | undefined;
  const reveal = () => {
    frame = undefined;
    const active = document.activeElement;
    if (opensKeyboard(active) && element.contains(active)) {
      revealAboveKeyboard(active, element, viewport, 'instant');
    }
  };
  const onResize = () => {
    frame ??= requestAnimationFrame(reveal);
  };
  const onTransitionEnd = (event: TransitionEvent) => {
    if (event.propertyName === 'translate') {
      onResize();
    }
  };
  let redirecting = false;
  const onBlur = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (redirecting || !opensKeyboard(next) || !element.contains(next) || measureKeyboardInset() === 0) {
      return;
    }
    redirecting = true;
    next.focus({ preventScroll: true });
    redirecting = false;
  };
  const pinned = { left: window.scrollX, top: window.scrollY };
  const onWindowScroll = () => {
    if (measureKeyboardInset() === 0 || (window.scrollX === pinned.left && window.scrollY === pinned.top)) {
      return;
    }
    window.scrollTo({ ...pinned, behavior: 'instant' });
  };

  element.addEventListener('transitionend', onTransitionEnd);
  element.addEventListener('focusin', onFocusIn);
  element.addEventListener('blur', onBlur, true);
  viewport.addEventListener('resize', onResize);
  viewport.addEventListener('scroll', onResize);
  window.addEventListener('resize', onResize);
  window.addEventListener('scroll', onWindowScroll);
  return () => {
    element.removeEventListener('transitionend', onTransitionEnd);
    element.removeEventListener('focusin', onFocusIn);
    element.removeEventListener('blur', onBlur, true);
    viewport.removeEventListener('resize', onResize);
    viewport.removeEventListener('scroll', onResize);
    window.removeEventListener('resize', onResize);
    if (frame !== undefined) {
      cancelAnimationFrame(frame);
    }
    window.removeEventListener('scroll', onWindowScroll);
  };
}

function revealAboveKeyboard(
  field: HTMLElement,
  boundary: HTMLElement,
  viewport: VisualViewport,
  behavior: ScrollBehavior,
): void {
  if (measureKeyboardInset() === 0) {
    return;
  }
  const scroller = scrollParent(field, boundary);
  if (!scroller) {
    return;
  }
  const bounds = scroller.getBoundingClientRect();
  const target = field.getBoundingClientRect();
  const top = Math.max(bounds.top, viewport.offsetTop);
  const bottom = Math.min(bounds.bottom, viewport.offsetTop + viewport.height);
  const margin = Math.max(0, Math.min(target.height / 2, (bottom - top - target.height) / 2));
  if (
    bottom <= top ||
    (target.top <= top && target.bottom >= bottom) ||
    (target.top >= top + margin && target.bottom <= bottom - margin)
  ) {
    return;
  }
  let delta = (target.top + target.bottom - top - bottom) / 2;
  if (behavior === 'instant') {
    delta =
      target.top < top + margin ? Math.floor(target.top - top - margin) : Math.ceil(target.bottom - bottom + margin);
  }
  const scrollTop = scroller.scrollTop;
  const next = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, scrollTop + delta));
  if (next !== scrollTop) {
    scroller.scrollTo({ top: next, behavior });
  }
}

function scrollParent(field: HTMLElement, boundary: HTMLElement): HTMLElement | null {
  for (let node = field.parentElement; node && boundary.contains(node); node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return null;
}
