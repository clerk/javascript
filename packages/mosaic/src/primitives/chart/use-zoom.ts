'use client';

import React from 'react';

import { useControllableState } from '../hooks/use-controllable-state';
import type { ChartInstance, ChartRange, ChartZoom } from './types';

export interface UseZoomOptions {
  range?: ChartRange | null;
  defaultRange?: ChartRange | null;
  onRangeChange?: (range: ChartRange | null) => void;
}

function sameRange(a: ChartRange | null | undefined, b: ChartRange | null) {
  return a?.start === b?.start && a?.end === b?.end;
}

type ZoomHistory = { range: ChartRange | null; entries: readonly ChartRange[] };

function previousRanges({ range, entries }: ZoomHistory) {
  return range && sameRange(entries.at(-1), range) ? entries.slice(0, -1) : entries;
}

export function useZoom({ range: controlled, defaultRange, onRangeChange }: UseZoomOptions = {}): ChartZoom {
  const [range, setRange] = useControllableState(controlled, defaultRange ?? null, onRangeChange);
  const [{ current, requested }, setHistory] = React.useState<{ current: ZoomHistory; requested?: ZoomHistory }>({
    current: { range, entries: [] },
  });

  if (requested && sameRange(requested.range, range)) {
    setHistory({ current: requested });
  } else if (!sameRange(current.range, range)) {
    setHistory({ current: { range, entries: [] } });
  }

  const latest = React.useRef(current);
  React.useLayoutEffect(() => {
    latest.current = current;
  });

  const change = (next: ChartRange | null, entries: readonly ChartRange[]) => {
    if (sameRange(next, latest.current.range) || (next && next.start === next.end)) {
      return;
    }
    const step = { range: next, entries: next ? entries : [] };
    latest.current = step;
    setHistory(controlled === undefined ? { current: step } : { current, requested: step });
    setRange(next);
  };

  return {
    range,
    canGoBack: previousRanges(current).length > 0,
    setRange: (next, options) => {
      const from = latest.current;
      change(next, from.range && !options?.replace ? [...previousRanges(from), from.range] : from.entries);
    },
    back: () => {
      const prior = previousRanges(latest.current);
      const previous = prior.at(-1);
      if (previous) {
        change(previous, prior.slice(0, -1));
      }
    },
    reset: () => change(null, []),
  };
}

export function resolveZoom(zoom: ChartZoom | undefined, keys: readonly string[]): ChartInstance['zoom'] {
  if (!zoom) {
    return undefined;
  }
  const start = zoom.range ? keys.indexOf(zoom.range.start) : -1;
  const end = zoom.range ? keys.indexOf(zoom.range.end) : -1;
  const window = start >= 0 && start < end && (start > 0 || end < keys.length - 1) ? { start, end } : null;
  return { ...zoom, keys, window };
}
