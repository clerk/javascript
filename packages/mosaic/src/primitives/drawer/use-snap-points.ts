'use client';

import { useCallback, useEffect, useMemo } from 'react';

import { useControllableState } from '../hooks/use-controllable-state';
import { SNAP_SKIP_VELOCITY } from './constants';
import { DrawerCssVars } from './css-vars';
import { clamp, getSnapPointSwipeMovement } from './helpers';

export interface SnapReleaseArgs {
  /** Net pointer delta on the Y axis over the gesture (`endY - startY`); positive is downward. */
  dist: number;
  /** Signed release velocity, px/ms; positive is downward. */
  v: number;
  dismissible: boolean;
  close: () => void;
}

export interface SnapController {
  onDrag: (dist: number) => void;
  /** Settles to a snap point (or dismisses). Returns whether the drawer stays open. */
  onRelease: (args: SnapReleaseArgs) => boolean;
  snapTo: (index: number) => void;
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  /** Resting `translateY` of the active snap point — the sheet's displacement before any live drag. */
  restOffset: number;
  /** True when resting at the largest (full-height) snap point. */
  expanded: boolean;
}

export interface UseSnapPointsOptions {
  /** Ascending fractions (0..1) of the viewport the drawer rests at. */
  snapPoints?: number[];
  /** Controlled active index. */
  activeSnapPoint?: number;
  /** Uncontrolled initial active index. Defaults to the last (most open) point. */
  defaultActiveSnapPoint?: number;
  onActiveSnapPointChange?: (index: number) => void;
  setVar: (name: string, value: string) => void;
  setSwipe: (px: number) => void;
  /** Current open state; on close the uncontrolled active index resets to the default. */
  open: boolean;
  /** While an on-screen keyboard is up, every snap point rests fully open, so the sheet clears it. */
  keyboardOpen: boolean;
}

/**
 * Snap-point geometry + release logic. `offset(i)` is the resting `translateY`
 * that leaves `snapPoints[i]` of the viewport visible (0 = fully open). Returns
 * `null` when no snap points are configured.
 *
 * The drag engine drives this: `onDrag` while the finger moves, `onRelease` when
 * it lifts. `snapTo` writes the rest `snapOffset` var and updates the active
 * index (which fires `onActiveSnapPointChange`).
 */
export function useSnapPoints(opts: UseSnapPointsOptions): SnapController | null {
  const { snapPoints, setVar, setSwipe, onActiveSnapPointChange, open, keyboardOpen } = opts;
  // An empty array is treated as "no snap points" so `lastIndex` never goes
  // negative (which would seed the state with -1 and emit `NaNpx` offsets).
  const hasSnapPoints = !!snapPoints && snapPoints.length > 0;
  const lastIndex = hasSnapPoints ? snapPoints.length - 1 : 0;
  // Externally supplied indices are clamped to a valid, integral snap point.
  const clampIndex = (i: number): number => clamp(Math.round(i), 0, lastIndex);
  const isControlled = opts.activeSnapPoint !== undefined;
  const defaultIndex = clampIndex(opts.defaultActiveSnapPoint ?? lastIndex);

  const [activeIndex, setActiveIndex] = useControllableState(
    opts.activeSnapPoint === undefined ? undefined : clampIndex(opts.activeSnapPoint),
    defaultIndex,
    onActiveSnapPointChange,
  );

  // On close, an uncontrolled drawer returns to its default snap point so the
  // next open starts fresh. A canceled close keeps `open` true, so no reset.
  useEffect(() => {
    if (!open && !isControlled && activeIndex !== defaultIndex) {
      setActiveIndex(defaultIndex);
    }
  }, [open, isControlled, activeIndex, defaultIndex, setActiveIndex]);

  const offset = useCallback(
    (i: number): number => {
      // `offset` is read during render (via `restOffset` below), so it must be
      // SSR-safe: `window` is absent on the server. Return 0 (fully open) until
      // the client can measure; the popup's mount-effect writes the real offset.
      const point = snapPoints?.[i];
      if (point === undefined || typeof window === 'undefined') {
        return 0;
      }
      const vh = window.innerHeight;
      return vh - point * vh;
    },
    [snapPoints],
  );
  const rest = useCallback((i: number): number => (keyboardOpen ? 0 : offset(i)), [keyboardOpen, offset]);

  // The resting `snapOffset` var is applied by `Drawer.Popup` (it owns the ref
  // and is guaranteed mounted), covering the initial position and controlled
  // `activeSnapPoint` changes; `snapTo` writes it eagerly during a release.
  // Resize is not tracked yet — see the README follow-ups.

  const snapTo = useCallback(
    (index: number): void => {
      setSwipe(0);
      setVar(DrawerCssVars.snapOffset, `${rest(index)}px`);
      setActiveIndex(index);
    },
    [setSwipe, setVar, rest, setActiveIndex],
  );

  const onDrag = useCallback(
    (dist: number): void => {
      // 1:1 with the finger, except past the fully-open edge where the movement
      // is square-root damped so the sheet resists overshooting.
      setSwipe(getSnapPointSwipeMovement(rest(activeIndex), dist));
    },
    [rest, activeIndex, setSwipe],
  );

  const onRelease = useCallback(
    // eslint-disable-next-line sonarjs/cognitive-complexity -- Keep the related branches together so their execution order stays visible.
    ({ dist, v, dismissible, close }: SnapReleaseArgs): boolean => {
      const pos = rest(activeIndex) + dist;
      // Direction comes from the release velocity (falling back to net distance
      // when the gesture ended at rest), so reversing course before lifting —
      // drag down, then flick up — settles upward rather than dismissing.
      const speed = Math.abs(v);
      const down = v === 0 ? dist > 0 : v > 0;

      if (keyboardOpen) {
        if (speed > SNAP_SKIP_VELOCITY && down && activeIndex === 0 && dismissible) {
          close();
          return false;
        }
        snapTo(activeIndex);
        return true;
      }

      // Fast flick: skip straight to the neighbouring snap point (or dismiss).
      if (speed > SNAP_SKIP_VELOCITY) {
        if (down) {
          if (activeIndex === 0) {
            if (dismissible) {
              close();
              return false;
            }
            snapTo(0);
          } else {
            snapTo(activeIndex - 1);
          }
        } else {
          snapTo(Math.min(activeIndex + 1, lastIndex));
        }
        return true;
      }

      // Otherwise settle to the closest snap point.
      let closest = 0;
      for (let i = 1; i <= lastIndex; i++) {
        if (Math.abs(offset(i) - pos) < Math.abs(offset(closest) - pos)) {
          closest = i;
        }
      }
      snapTo(closest);
      return true;
    },
    [offset, rest, activeIndex, lastIndex, snapTo, keyboardOpen],
  );

  const controller = useMemo<SnapController>(
    () => ({
      onDrag,
      onRelease,
      snapTo,
      activeIndex,
      setActiveIndex,
      restOffset: rest(activeIndex),
      expanded: activeIndex === lastIndex,
    }),
    [onDrag, onRelease, snapTo, activeIndex, setActiveIndex, rest, lastIndex],
  );

  return hasSnapPoints ? controller : null;
}
