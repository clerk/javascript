'use client';

import { useCallback, useSyncExternalStore } from 'react';

import { measureKeyboardInset } from '../utils';

/** Whether an on-screen keyboard covers part of the viewport, tracked while `enabled`. */
export function useKeyboardOpen(enabled: boolean): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const viewport = window.visualViewport;
      if (!enabled || !viewport) {
        return () => {};
      }
      viewport.addEventListener('resize', onChange);
      viewport.addEventListener('scroll', onChange);
      return () => {
        viewport.removeEventListener('resize', onChange);
        viewport.removeEventListener('scroll', onChange);
      };
    },
    [enabled],
  );
  return useSyncExternalStore(subscribe, () => enabled && measureKeyboardInset() > 0, closed);
}

function closed(): boolean {
  return false;
}
