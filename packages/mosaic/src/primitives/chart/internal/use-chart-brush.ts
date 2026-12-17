'use client';

import React from 'react';

import { safeCapture } from '../../utils/dom';
import type { ChartCategory, ChartInstance, ChartPlot } from '../types';

type Drag = {
  id: number;
  element: HTMLElement;
  x: number;
  anchor: ChartCategory;
  keys: readonly string[];
  dragging: boolean;
  cleanup: () => void;
};

export function useChartBrush(
  zoom: ChartInstance['zoom'],
  plot: ChartPlot,
  clear: () => void,
  categoryAt: (event: React.PointerEvent<HTMLElement>) => ChartCategory | undefined,
) {
  const drag = React.useRef<Drag | null>(null);
  const suppressClick = React.useRef(false);
  const [brush, setBrush] = React.useState<ChartInstance['brush']>();
  const cancel = React.useCallback(() => {
    const active = drag.current;
    if (!active) {
      return;
    }
    drag.current = null;
    active.cleanup();
    safeCapture(active.element, active.id, 'releasePointerCapture');
    setBrush(undefined);
  }, []);
  const keys = zoom?.keys;
  const start = zoom?.window?.start ?? 0;
  const end = zoom?.window?.end ?? (keys?.length ?? 0) - 1;
  const count = end - start + 1;
  React.useLayoutEffect(() => cancel, [cancel, plot.width, plot.x, start, end]);

  React.useLayoutEffect(() => {
    const active = drag.current;
    if (!active || active.keys === keys) {
      return;
    }
    for (let i = start; i <= end; i++) {
      if (active.keys[i] !== keys?.[i]) {
        cancel();
        return;
      }
    }
  }, [cancel, keys, start, end]);

  const move = (event: React.PointerEvent<HTMLElement>) => {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) {
      return;
    }
    if (Math.abs(event.clientX - active.x) < 6) {
      setBrush(undefined);
      return;
    }
    if (!active.dragging) {
      clear();
      active.dragging = true;
      suppressClick.current = true;
    }
    const target = categoryAt(event);
    const { anchor } = active;
    if (!target || anchor.key === target.key) {
      setBrush(undefined);
      return;
    }
    const [first, last] = anchor.datumIndex < target.datumIndex ? [anchor, target] : [target, anchor];
    const half = first.width > 0 ? plot.width / count / 2 : 0;
    setBrush(previous =>
      previous?.start === first.key && previous.end === last.key
        ? previous
        : {
            left: first.center - plot.x - half,
            width: last.center - first.center + 2 * half,
            start: first.key,
            end: last.key,
          },
    );
    if (first.datumIndex === start && last.datumIndex === end) {
      return;
    }
    return { start: first.key, end: last.key };
  };
  const down = (event: React.PointerEvent<HTMLElement>) => {
    if (!event.isPrimary || event.button !== 0 || drag.current) {
      return;
    }
    suppressClick.current = false;
    if (!keys || count < 3) {
      return;
    }
    const anchor = categoryAt(event);
    if (!anchor) {
      return;
    }
    const element = event.currentTarget;
    safeCapture(element, event.pointerId, 'setPointerCapture');
    const escape = (key: KeyboardEvent) => {
      if (key.key === 'Escape') {
        key.preventDefault();
        key.stopPropagation();
        suppressClick.current = true;
        cancel();
      }
    };
    const cleanup = () => {
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('blur', cancel);
    };
    window.addEventListener('keydown', escape, true);
    window.addEventListener('blur', cancel);
    drag.current = { element, id: event.pointerId, x: event.clientX, anchor, keys, dragging: false, cleanup };
  };
  const up = (event: React.PointerEvent<HTMLElement>) => {
    if (drag.current?.id !== event.pointerId) {
      return;
    }
    const range = move(event);
    cancel();
    if (range) {
      zoom?.setRange(range);
    }
  };
  return {
    brush,
    down,
    up,
    move,
    cancel,
    dragging: () => drag.current?.dragging,
    suppressClick: () => suppressClick.current,
  };
}
