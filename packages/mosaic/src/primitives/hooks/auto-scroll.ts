import { getOverflowAncestors } from '@floating-ui/react';

import { autoUpdate, getComputedStyle, getScale, getWindow, isHTMLElement } from '../utils/dom';

const edgeSize = 48;

export function createAutoScroll(parent: HTMLElement, boundary: HTMLElement, onScroll: () => void) {
  const win = getWindow(parent);
  const doc = parent.ownerDocument;
  const ancestors = getOverflowAncestors(parent, [parent], false);
  let x = -Infinity;
  let y = 0;
  let frame: number | undefined;
  let lastTime = 0;
  let pending: { container: HTMLElement; top: number; left: number } | undefined;

  function visibleTop(top: number) {
    const cover = doc.elementFromPoint(x, top + 1);
    return cover && cover !== boundary && boundary.contains(cover) && !parent.contains(cover)
      ? cover.getBoundingClientRect().bottom
      : top;
  }

  function viewport(container: HTMLElement) {
    if (container === doc.scrollingElement) {
      return { left: 0, right: win.innerWidth, top: 0, bottom: win.innerHeight, scale: 1 };
    }
    const rect = container.getBoundingClientRect();
    const scale = getScale(container);
    const left = rect.left + container.clientLeft * scale.x;
    const top = rect.top + container.clientTop * scale.y;
    return {
      left,
      right: left + container.clientWidth * scale.x,
      top,
      bottom: top + container.clientHeight * scale.y,
      scale: scale.y,
    };
  }

  function scrollContainer(container: HTMLElement, bounds: DOMRect, elapsed: number) {
    if (container !== doc.scrollingElement && !/auto|scroll/.test(getComputedStyle(container).overflowY)) {
      return false;
    }
    const { left, right, top, bottom, scale } = viewport(container);
    if (x < left || x > right || y < top - edgeSize || y > bottom + edgeSize) {
      return false;
    }

    const start = visibleTop(top);
    const edge = Math.min(edgeSize, (bottom - start) / 4);
    const pressure = Math.max(0, edge - (bottom - y)) - Math.max(0, edge - (y - start));
    if (edge <= 0 || !pressure) {
      return false;
    }
    const overhang = pressure > 0 ? bounds.bottom - bottom : top - bounds.top;
    const limit = container === boundary || container === parent ? Infinity : Math.ceil(overhang / scale);
    if (limit <= 0) {
      return false;
    }
    const distance = Math.max(1, elapsed * Math.min(1, Math.abs(pressure) / edge) ** 2);
    const before = container.scrollTop;
    container.scrollTo({ top: before + Math.sign(pressure) * Math.min(distance, limit), behavior: 'instant' });
    if (container.scrollTop === before) {
      return false;
    }
    pending = { container, top: container.scrollTop, left: container.scrollLeft };
    onScroll();
    return true;
  }

  function scroll(time: number) {
    frame = undefined;
    const elapsed = Math.min(32, time - lastTime);
    lastTime = time;
    const bounds = boundary.getBoundingClientRect();
    if (x < bounds.left || x > bounds.right || y < bounds.top - edgeSize || y > bounds.bottom + edgeSize) {
      return;
    }

    for (const ancestor of ancestors) {
      const container = ancestor === win ? doc.scrollingElement : ancestor;
      if (
        isHTMLElement(container) &&
        container.scrollHeight > container.clientHeight &&
        scrollContainer(container, bounds, elapsed)
      ) {
        return;
      }
    }
  }

  function schedule() {
    frame ??= win.requestAnimationFrame(scroll);
  }

  function retarget(event: Event) {
    schedule();
    const target = event.target === doc ? doc.scrollingElement : event.target;
    if (pending && target === pending.container) {
      const { container, top, left } = pending;
      pending = undefined;
      if (container.scrollTop === top && container.scrollLeft === left) {
        return;
      }
    }
    onScroll();
  }

  const stopObserving = autoUpdate(ancestors.filter(isHTMLElement), schedule);
  win.addEventListener('resize', schedule);
  win.addEventListener('scroll', retarget, true);

  return {
    update(clientX: number, clientY: number) {
      x = clientX;
      y = clientY;
      schedule();
    },
    stop() {
      stopObserving();
      win.removeEventListener('resize', schedule);
      win.removeEventListener('scroll', retarget, true);
      if (frame !== undefined) {
        win.cancelAnimationFrame(frame);
      }
    },
  };
}
