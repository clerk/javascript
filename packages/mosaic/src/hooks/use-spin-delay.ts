import { useEffect, useRef, useState } from 'react';

export interface SpinDelayOptions {
  /** Wait this long before showing the value, so quick actions never flash a spinner. `0` shows it straight away. */
  delay?: number;
  /** Once shown, keep a value up at least this long from when the first one appeared, so the spinner never flickers off. */
  minDuration?: number;
}

const DEFAULT_DELAY = 150;
const DEFAULT_MIN_DURATION = 400;

/**
 * Spin-delays a nullable value: returns `null` until `value` has stayed non-null and unchanged longer
 * than `delay` (so quick actions never flash a spinner), then keeps a value up until at least
 * `minDuration` after the first one appeared (so the spinner never flickers off). Swapping to another
 * non-null value shows it right away and does not restart `minDuration`. A value-carrying rework of
 * https://github.com/smeijer/spin-delay: each timer lives in a `const` and is cancelled by effect
 * cleanup when `value` flips before it fires.
 */
export function useSpinDelay<T>(value: T | null, options: SpinDelayOptions = {}): T | null {
  const delay = options.delay ?? DEFAULT_DELAY;
  const minDuration = options.minDuration ?? DEFAULT_MIN_DURATION;

  // With no delay, a value the component mounts with is up on the first paint, not one effect later.
  const [shown, setShown] = useState<T | null>(() => (delay <= 0 ? value : null));
  const shownAt = useRef(0);

  useEffect(() => {
    if (shown !== null && shownAt.current === 0) {
      shownAt.current = Date.now();
    }
    // Nothing showing yet: arm a timer so the value only surfaces if it outlasts `delay`. With no
    // delay there is nothing to outlast, so it surfaces in this pass rather than a timer's.
    if (shown === null) {
      if (value === null) {
        return;
      }
      if (delay <= 0) {
        shownAt.current = Date.now();
        // eslint-disable-next-line react/set-state-in-effect -- Synchronize the delayed indicator with its timer and input.
        setShown(value);
        return;
      }
      const timer = setTimeout(() => {
        shownAt.current = Date.now();
        setShown(value);
      }, delay);
      return () => clearTimeout(timer);
    }

    // Showing, and the value cleared: hold it for the rest of `minDuration`.
    if (value === null) {
      const remaining = minDuration - (Date.now() - shownAt.current);
      if (remaining <= 0) {
        setShown(null);
        return;
      }
      const timer = setTimeout(() => setShown(null), remaining);
      return () => clearTimeout(timer);
    }

    // Showing, and the value swapped to another non-null: surface it right away.
    if (value !== shown) {
      setShown(value);
    }
    return undefined;
  }, [value, shown, delay, minDuration]);

  return shown;
}
