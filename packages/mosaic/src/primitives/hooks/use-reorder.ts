import { useLatestRef } from '@floating-ui/react/utils';
import { useCallback, useState } from 'react';

export interface DropTarget {
  key: string;
  dropPosition: 'before' | 'after';
}

export interface ReorderEvent {
  keys: string[];
  target: DropTarget;
  order: string[];
}

interface Options {
  values: readonly string[];
  selection: readonly string[];
  disabledValues: readonly string[];
  onReorder?: (event: ReorderEvent) => void;
  canceled: string;
  dropped: (proposal: Draft, target: DropTarget) => string;
}

interface Move {
  source: string;
  handle: HTMLButtonElement;
  pointer: boolean;
  values: readonly string[];
  keys: Set<string>;
  disabled: Set<string>;
  remaining: string[];
  gaps: Map<string, number>;
  origin: number;
  grouped: boolean;
}

export interface Draft {
  move: Move;
  index: number | null;
  target: DropTarget | null;
  order: readonly string[];
}

type State =
  | { status: 'idle'; announcement: string }
  | { status: 'moving'; draft: Draft }
  | { status: 'pending'; proposal: Draft };

export function useReorder(options: Options) {
  const latest = useLatestRef(options);
  const [state, setState] = useState<State>({ status: 'idle', announcement: '' });
  const draft = state.status === 'moving' ? state.draft : null;
  const preview = useCallback((next: Draft) => {
    setState({ status: 'moving', draft: next });
  }, []);

  const start = useCallback(
    (source: string, handle: HTMLButtonElement, pointer: boolean) => {
      const { values, selection, disabledValues } = latest.current;
      const disabled = new Set(disabledValues);
      const selected = new Set(selection.includes(source) ? selection : [source]);
      const keys = new Set(values.filter(key => selected.has(key) && !disabled.has(key)));
      const remaining: string[] = [];
      const gaps = new Map<string, number>();
      for (const key of values) {
        gaps.set(key, remaining.length);
        if (!keys.has(key)) {
          remaining.push(key);
        }
      }
      const origin = gaps.get(source) ?? 0;
      const grouped = values.slice(origin, origin + keys.size).every(key => keys.has(key));
      const move = { source, handle, pointer, values, keys, disabled, remaining, gaps, origin, grouped };
      const next = { move, index: null, target: null, order: values };
      preview(next);
      return next;
    },
    [latest, preview],
  );

  const end = useCallback(
    (proposal: Draft | null) => {
      if (!proposal?.target) {
        setState({ status: 'idle', announcement: latest.current.canceled });
        return;
      }
      setState({ status: 'pending', proposal });
      latest.current.onReorder?.({
        keys: [...proposal.move.keys],
        target: proposal.target,
        order: [...proposal.order],
      });
    },
    [latest],
  );

  if (draft && (!options.onReorder || collectionChanged(draft.move, options))) {
    setState({ status: 'idle', announcement: options.canceled });
  } else if (state.status === 'pending') {
    const { proposal } = state;
    const { target } = proposal;
    setState({
      status: 'idle',
      announcement:
        target && sameOrder(options.values, proposal.order) ? options.dropped(proposal, target) : options.canceled,
    });
  }

  return { draft, preview, start, end, announcement: state.status === 'idle' ? state.announcement : '' };
}

function collectionChanged(move: Move, { values, disabledValues }: Options) {
  return (
    !sameOrder(move.values, values) ||
    move.disabled.size !== disabledValues.length ||
    disabledValues.some(key => !move.disabled.has(key))
  );
}

function sameOrder(a: readonly string[], b: readonly string[]) {
  return a === b || (a.length === b.length && a.every((key, i) => key === b[i]));
}

export function place(draft: Draft, index: number | null, side?: DropTarget['dropPosition']): Draft {
  if (index === draft.index) {
    return draft;
  }
  const { move } = draft;
  const { remaining, disabled, origin, grouped, keys, values } = move;
  if (index === null || (index === origin && grouped)) {
    return { move, index, target: null, order: values };
  }
  const next = remaining[index];
  const previous = remaining[index - 1];
  const before = side ? side === 'before' : index < origin;
  let target: DropTarget;
  if (next !== undefined && (previous === undefined || disabled.has(previous) || (before && !disabled.has(next)))) {
    target = { key: next, dropPosition: 'before' };
  } else if (previous !== undefined) {
    target = { key: previous, dropPosition: 'after' };
  } else {
    return draft;
  }
  const order = remaining.slice();
  order.splice(index, 0, ...keys);
  return { move, index, target, order };
}

export function step(draft: Draft, key: string) {
  const { remaining, origin, grouped } = draft.move;
  const current = draft.index ?? origin;
  switch (key) {
    case 'ArrowUp':
    case 'ArrowDown':
      if (draft.index === null && !grouped) {
        return place(draft, origin);
      }
      return place(draft, key === 'ArrowUp' ? Math.max(0, current - 1) : Math.min(remaining.length, current + 1));
    case 'Home':
      return place(draft, 0);
    case 'End':
      return place(draft, remaining.length);
    case 'ArrowLeft':
    case 'ArrowRight':
      return draft;
    default:
      return undefined;
  }
}
