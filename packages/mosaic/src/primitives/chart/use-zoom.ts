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
type ZoomState = { committed: ZoomHistory; requests: readonly ZoomHistory[] };

function previousRanges({ range, entries }: ZoomHistory) {
  return range && sameRange(entries.at(-1), range) ? entries.slice(0, -1) : entries;
}

export function useZoom({ range: controlled, defaultRange, onRangeChange }: UseZoomOptions = {}): ChartZoom {
  const [range, setRange] = useControllableState(controlled, defaultRange ?? null, onRangeChange);
  const [{ committed: current, requests }, setHistory] = React.useState<ZoomState>({
    committed: { range, entries: [] },
    requests: [],
  });

  const changed = !sameRange(current.range, range);
  let accepted = range ? requests.findIndex(step => step.range === range) : -1;
  if (changed && accepted < 0) {
    accepted = requests.findIndex(step => sameRange(step.range, range));
  }
  const step = requests[accepted];
  if (step) {
    setHistory({ committed: step, requests: requests.slice(accepted + 1) });
  } else if (changed) {
    setHistory({ committed: { range, entries: [] }, requests: [] });
  }

  const batch = React.useRef<ZoomState>({ committed: current, requests: [] });
  React.useLayoutEffect(() => {
    batch.current = { committed: current, requests: [] };
  });

  const latest = () => batch.current.requests.at(-1) ?? batch.current.committed;
  const change = (next: ChartRange | null, entries: readonly ChartRange[]) => {
    if (sameRange(next, latest().range) || (next && next.start === next.end)) {
      return;
    }
    const request = { range: next && { ...next }, entries: next ? entries : [] };
    batch.current =
      controlled === undefined
        ? { committed: request, requests: [] }
        : { committed: batch.current.committed, requests: [...batch.current.requests, request] };
    setHistory(batch.current);
    setRange(request.range);
  };

  return {
    range,
    canGoBack: previousRanges(current).length > 0,
    setRange: (next, options) => {
      const from = latest();
      change(next, from.range && !options?.replace ? [...previousRanges(from), from.range] : from.entries);
    },
    back: () => {
      const prior = previousRanges(latest());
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
