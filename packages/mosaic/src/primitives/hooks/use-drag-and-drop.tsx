import React from 'react';

import { isHTMLElement } from '../utils/dom';
import { visuallyHidden } from '../utils/visually-hidden';
import { type DragPreview, type DropTarget, startDragPreview } from './drag-preview';
import { type CompositeItems, useCompositeItems } from './use-composite';

export interface ReorderEvent {
  keys: string[];
  target: DropTarget;
  order: string[];
}

export interface DragAndDropMessages {
  /** Describes how to pick up an item and choose a destination on the handle. */
  instructions: string;
  /** Announces how many items were picked up and how to move, drop or cancel. */
  pickedUp: (count: number) => string;
  /** Labels and announces the position before the named item. */
  before: (name: string) => string;
  /** Labels and announces the position after the named item. */
  after: (name: string) => string;
  /** Labels the handle action that cancels a move. */
  cancel: string;
  /** Labels the handle action that commits the chosen position. */
  drop: string;
  /** Announces a completed drop relative to the named destination item. */
  dropped: (name: string, position: DropTarget['dropPosition']) => string;
  /** Announces that the move was canceled. */
  canceled: string;
}

const defaults: DragAndDropMessages = {
  instructions: 'Activate to pick up or drop. Use the arrow keys or choose another handle to set the position.',
  pickedUp: count => {
    const pickedUp = count === 1 ? 'Picked up one item.' : `Picked up ${count} items.`;
    return `${pickedUp} Use the up and down arrows to choose a position. Press Enter or Space to drop, or Escape to cancel.`;
  },
  before: name => `Drop before ${name}`,
  after: name => `Drop after ${name}`,
  cancel: 'Cancel moving',
  drop: 'Drop',
  dropped: (name, position) => `Dropped ${position} ${name}.`,
  canceled: 'Move canceled.',
};

export interface UseDragAndDropOptions {
  values: readonly string[];
  selection?: readonly string[];
  disabledValues?: readonly string[];
  onReorder?: (event: ReorderEvent) => void;
  messages?: Partial<DragAndDropMessages>;
}

interface Drag {
  source: string;
  handle: HTMLButtonElement;
  values: readonly string[];
  disabled: Set<string>;
  keys: Set<string>;
  destinations: Map<string, DropTarget>;
  nameFor: (key: string) => string;
  steps: (DropTarget | null)[];
  origin: number;
}

interface Pointer {
  id: number;
  handle: HTMLButtonElement;
  x: number;
  y: number;
  drag?: Drag;
  target?: DropTarget | null;
}

type State = { drag: null; announcement: string } | { drag: Drag; target: DropTarget | null; announcement: string };

export interface DragAndDrop {
  keys: ReadonlySet<string> | undefined;
  target: DropTarget | null;
  getHandleProps: (value: string) => React.ButtonHTMLAttributes<HTMLButtonElement>;
  dropOnItem: (event: React.MouseEvent<HTMLElement>) => void;
}

export interface UseDragAndDropReturn {
  items: CompositeItems;
  dragAndDrop: DragAndDrop | null;
  feedback: React.ReactNode;
}

const empty: readonly string[] = [];

export function useDragAndDrop({
  values,
  selection = empty,
  disabledValues = empty,
  onReorder,
  messages,
}: UseDragAndDropOptions): UseDragAndDropReturn {
  const items = useCompositeItems();
  const instructionsId = React.useId();
  const pointer = React.useRef<Pointer | null>(null);
  const tracking = React.useRef<DragPreview | null>(null);
  const suppressClick = React.useRef(false);
  const restoreFocus = React.useRef<HTMLButtonElement | null>(null);
  const [state, setState] = React.useState<State>({ drag: null, announcement: '' });
  const copy = React.useMemo(() => ({ ...defaults, ...messages }), [messages]);

  React.useLayoutEffect(
    () => () => {
      tracking.current?.finish();
      tracking.current = null;
    },
    [],
  );

  React.useLayoutEffect(() => {
    if (!state.drag) {
      tracking.current?.finish({ animate: !!restoreFocus.current });
      tracking.current = null;
      pointer.current = null;
      restoreFocus.current?.focus({ preventScroll: true });
      restoreFocus.current = null;
    } else if (!pointer.current) {
      tracking.current ??= startDragPreview(items, state.drag);
      const proposed = state.target && reorder(state.drag, state.target);
      tracking.current?.project(proposed?.order ?? null);
    }
  }, [items, state]);

  const dragAndDrop = React.useMemo<DragAndDrop | null>(() => {
    if (!onReorder) {
      return null;
    }

    const { drag } = state;

    function preview(move: Drag, target: DropTarget | null) {
      if (
        state.drag === move &&
        state.target?.key === target?.key &&
        state.target?.dropPosition === target?.dropPosition
      ) {
        return;
      }
      const announcement = target ? copy[target.dropPosition](move.nameFor(target.key)) : copy.pickedUp(move.keys.size);
      setState({ drag: move, target, announcement });
    }

    function cancel() {
      const press = pointer.current;
      pointer.current = null;
      if (press?.handle.hasPointerCapture?.(press.id)) {
        press.handle.releasePointerCapture(press.id);
      }
      setState({ drag: null, announcement: copy.canceled });
    }

    function drop(move: Drag, target: DropTarget | null) {
      restoreFocus.current = move.handle;
      const event = target && reorder(move, target);
      if (!event) {
        cancel();
        return;
      }
      setState({
        drag: null,
        announcement: copy.dropped(move.nameFor(event.target.key), event.target.dropPosition),
      });
      onReorder?.(event);
    }

    function onKeyDownCapture(event: React.KeyboardEvent<HTMLButtonElement>) {
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        return;
      }
      if (!state.drag) {
        return;
      }
      if (event.key === 'Tab') {
        cancel();
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        restoreFocus.current = state.drag.handle;
        cancel();
        return;
      }
      const target = nextTarget(state.drag, state.target, event.key);
      if (target !== undefined) {
        event.preventDefault();
        event.stopPropagation();
        if (pointer.current) {
          return;
        }
        preview(state.drag, target);
      }
    }

    function onPointerCancel(event: React.PointerEvent<HTMLButtonElement>) {
      if (pointer.current?.id === event.pointerId) {
        cancel();
      }
    }

    return {
      keys: drag?.keys,
      target: state.drag ? state.target : null,
      dropOnItem(event) {
        if (drag && !pointer.current) {
          drop(drag, pointerTarget(event, items));
        }
      },
      getHandleProps(value) {
        if (disabledValues.includes(value)) {
          return { type: 'button', disabled: true };
        }
        const destination = drag?.destinations.get(value);
        const action =
          drag && destination
            ? { 'aria-label': copy[destination.dropPosition](drag.nameFor(value)), 'aria-labelledby': undefined }
            : state.drag && { 'aria-label': state.target ? copy.drop : copy.cancel };
        return {
          type: 'button',
          style: { touchAction: 'none' },
          'aria-describedby': instructionsId,
          ...(drag?.source === value && drag.keys.size > 1 && { 'data-drag-count': drag.keys.size }),
          ...action,
          onKeyDownCapture,
          onClick(event) {
            if (pointer.current?.handle.isConnected || (suppressClick.current && event.detail !== 0)) {
              return;
            }
            pointer.current = null;
            if (state.drag) {
              drop(state.drag, destination ?? state.target);
            } else {
              event.currentTarget.focus();
              preview(pickUp(value, event.currentTarget, items, values, selection, disabledValues), null);
            }
          },
          onBlur(event) {
            if (drag && event.relatedTarget?.getAttribute?.('aria-describedby') !== instructionsId) {
              cancel();
            }
          },
          onMouseDown: event => {
            if (drag) {
              event.preventDefault();
            }
          },
          onPointerDown(event) {
            if (event.button !== 0 || !event.isPrimary || pointer.current?.handle.isConnected) {
              return;
            }
            event.stopPropagation();
            suppressClick.current = false;
            if (drag) {
              return;
            }
            event.currentTarget.setPointerCapture?.(event.pointerId);
            pointer.current = { id: event.pointerId, handle: event.currentTarget, x: event.clientX, y: event.clientY };
          },
          onPointerMove(event) {
            const press = pointer.current;
            if (!press || press.id !== event.pointerId || press.handle !== event.currentTarget) {
              return;
            }
            if (!press.drag) {
              const threshold = event.pointerType === 'touch' ? 8 : 4;
              if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < threshold) {
                return;
              }
              suppressClick.current = true;
              event.currentTarget.focus({ preventScroll: true });
              const move = pickUp(value, event.currentTarget, items, values, selection, disabledValues);
              press.drag = move;
              tracking.current = startDragPreview(items, move, {
                startY: press.y,
                onCancel: cancel,
                onTarget(target) {
                  const next = target && reorder(move, target);
                  press.target = next?.target ?? null;
                  preview(move, press.target);
                  return target ? (next?.order ?? move.values) : null;
                },
              });
            }
            tracking.current?.move?.(event.clientX, event.clientY);
          },
          onPointerUp(event) {
            const press = pointer.current;
            if (!press || press.id !== event.pointerId) {
              return;
            }
            pointer.current = null;
            if (press.drag) {
              tracking.current?.move?.(event.clientX, event.clientY);
              drop(press.drag, press.target ?? null);
            }
          },
          onPointerCancel,
          onLostPointerCapture: onPointerCancel,
        };
      },
    };
  }, [state, values, selection, disabledValues, onReorder, items, instructionsId, copy]);

  if (state.drag && (!onReorder || collectionChanged(state.drag, values, disabledValues))) {
    setState({ drag: null, announcement: copy.canceled });
  }

  return {
    items,
    dragAndDrop,
    feedback: onReorder && (
      <>
        <span
          hidden
          id={instructionsId}
        >
          {copy.instructions}
        </span>
        <span
          role='status'
          aria-atomic='true'
          style={visuallyHidden}
        >
          {state.announcement}
        </span>
      </>
    ),
  };
}

function collectionChanged(drag: Drag, values: readonly string[], disabled: readonly string[]) {
  return (
    drag.values.length !== values.length ||
    (drag.values !== values && values.some((key, i) => key !== drag.values[i])) ||
    drag.disabled.size !== disabled.length ||
    disabled.some(key => !drag.disabled.has(key))
  );
}

function pickUp(
  source: string,
  handle: HTMLButtonElement,
  items: CompositeItems,
  values: readonly string[],
  selection: readonly string[],
  disabledValues: readonly string[],
): Drag {
  const names = new Map(items.getItems().map(item => [items.getValue(item), itemName(item)]));
  const disabled = new Set(disabledValues);
  const selected = new Set(selection.includes(source) ? selection : [source]);
  const keys = new Set(values.filter(key => selected.has(key) && !disabled.has(key)));
  const remaining: string[] = [];
  const destinations = new Map<string, DropTarget>();
  let start = 0;
  let passedSource = false;
  for (const key of values) {
    if (key === source) {
      start = remaining.length;
      passedSource = true;
    }
    if (!keys.has(key)) {
      remaining.push(key);
      if (!disabled.has(key)) {
        destinations.set(key, { key, dropPosition: passedSource ? 'after' : 'before' });
      }
    }
  }
  const grouped = values.slice(start, start + keys.size).every(key => keys.has(key));
  const steps = insertionPoints(remaining, disabled, start, grouped);
  return {
    source,
    handle,
    keys,
    values,
    disabled,
    destinations,
    steps,
    origin: start,
    nameFor: key => names.get(key) || key,
  };
}

function insertionPoints(remaining: string[], disabled: Set<string>, start: number, grouped: boolean) {
  const steps: (DropTarget | null)[] = [];
  for (let index = 0; index <= remaining.length; index++) {
    const next = remaining[index];
    const previous = remaining[index - 1];
    if (index === start && grouped) {
      steps.push(null);
    } else if (
      next !== undefined &&
      (previous === undefined || disabled.has(previous) || (index < start && !disabled.has(next)))
    ) {
      steps.push({ key: next, dropPosition: 'before' });
    } else if (previous !== undefined) {
      steps.push({ key: previous, dropPosition: 'after' });
    }
  }
  return steps;
}

function nextTarget(drag: Drag, target: DropTarget | null, key: string) {
  const { steps, origin } = drag;
  const current = target ? steps.indexOf(target) : origin;
  switch (key) {
    case 'ArrowUp':
    case 'ArrowDown':
      if (!target && steps[origin]) {
        return steps[origin];
      }
      return key === 'ArrowUp' ? steps[Math.max(0, current - 1)] : steps[Math.min(steps.length - 1, current + 1)];
    case 'Home':
      return steps[0];
    case 'End':
      return steps.at(-1);
    case 'ArrowLeft':
    case 'ArrowRight':
      return target;
    default:
      return undefined;
  }
}

function reorder(drag: Drag, destination: DropTarget): ReorderEvent | null {
  let target = destination;
  if (drag.keys.has(destination.key)) {
    const preceding = drag.values.slice(0, drag.values.indexOf(destination.key));
    const gap = drag.steps[preceding.filter(key => !drag.keys.has(key)).length];
    if (!gap) {
      return null;
    }
    target = gap;
  }
  const keys = [...drag.keys];
  const order = drag.values.filter(key => !drag.keys.has(key));
  const index = order.indexOf(target.key);
  order.splice(target.dropPosition === 'after' ? index + 1 : index, 0, ...keys);
  return order.every((key, i) => key === drag.values[i]) ? null : { keys, target, order };
}

function pointerTarget(event: React.MouseEvent<HTMLElement>, items: CompositeItems): DropTarget | null {
  const { clientX, clientY, currentTarget } = event;
  let element = currentTarget.ownerDocument.elementFromPoint(clientX, clientY);
  while (element) {
    const key = isHTMLElement(element) && items.getValue(element);
    if (typeof key === 'string') {
      const rect = element.getBoundingClientRect();
      return { key, dropPosition: clientY < rect.top + rect.height / 2 ? 'before' : 'after' };
    }
    element = element.parentElement;
  }
  return null;
}

function itemName(item: HTMLElement) {
  const label = item
    .getAttribute('aria-labelledby')
    ?.split(' ')
    .map(id => item.ownerDocument.getElementById(id)?.textContent)
    .join(' ');
  return label || item.getAttribute('aria-label') || item.textContent;
}
