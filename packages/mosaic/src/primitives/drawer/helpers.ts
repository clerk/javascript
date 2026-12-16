/**
 * Pure helpers for the drag engine.
 *
 * NOTE: the live swipe amount is tracked in the engine's `curSwipe` ref (the
 * single source of truth), never parsed back from `getComputedStyle().transform`.
 * Because movement is driven through a CSS var, the composed matrix also carries
 * the snap offset and any nested `scale()`, so reading it back would be wrong.
 */

const MAX_OVERDRAG = 24;
export const dampen = (v: number): number => (MAX_OVERDRAG * v) / (MAX_OVERDRAG + v);

export const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

/**
 * Resolves the vertical swipe movement for a snap point, applying damping
 * once the drag overshoots the fully-open edge (`nextOffset < 0`) so the
 * sheet resists travelling past it. `baseOffset` is the resting offset of the
 * active snap point (>= 0); `movementValue` is the signed live drag delta
 * (positive downward). Returns the movement to add on top of `baseOffset`.
 */
export function getSnapPointSwipeMovement(baseOffset: number, movementValue: number): number {
  const nextOffset = baseOffset + movementValue;
  if (nextOffset >= 0) {
    return movementValue;
  }
  return -dampen(-nextOffset) - baseOffset;
}

/**
 * Pointer capture that tolerates environments/states where it is unavailable.
 * happy-dom may not implement `set/releasePointerCapture` (calling an absent
 * method would throw `TypeError`), and releasing a pointer that was never
 * captured throws `NotFoundError`; both are swallowed.
 */
export function safeCapture(el: Element, id: number, method: 'setPointerCapture' | 'releasePointerCapture'): void {
  if (typeof el[method] !== 'function') {
    return;
  }
  try {
    el[method](id);
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'NotFoundError')) {
      throw e;
    }
  }
}
