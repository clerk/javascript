import React from 'react';

import { visuallyHidden } from '../utils/visually-hidden';
import { bindDrag } from './bind-drag';
import { type DragPreview, startDragPreview } from './drag-preview';
import { type CompositeItems, useCompositeItems } from './use-composite';
import { type Draft, type DropTarget, place, type ReorderEvent, step, useReorder } from './use-reorder';

export type { ReorderEvent } from './use-reorder';

interface DragPosition {
  position: number;
  total: number;
  count: number;
}

export interface DragAndDropMessages {
  /** Describes how to pick up an item and choose a destination on the handle. */
  instructions: string;
  /** Announces the moving count, the grabbed item's one-based position and how to move, drop or cancel. */
  pickedUp: (count: number, info: DragPosition) => string;
  /** Labels and announces the position before the named item. */
  before: (name: string) => string;
  /** Labels and announces the position after the named item. */
  after: (name: string) => string;
  /** Announces the localized destination (empty at the origin), grabbed item's one-based position, total and moving count. */
  moved: (destination: string, info: DragPosition) => string;
  /** Labels the handle action that cancels a move. */
  cancel: string;
  /** Labels the handle action that commits the chosen position. */
  drop: string;
  /** Announces an applied drop by destination name, side, grabbed item's one-based position, total and moving count. */
  dropped: (name: string, position: DropTarget['dropPosition'], info: DragPosition) => string;
  /** Announces that the move was canceled. */
  canceled: string;
}

function positionText({ position, total }: DragPosition) {
  return `Position ${position} of ${total}.`;
}

const defaults: DragAndDropMessages = {
  instructions: 'Activate to pick up or drop. Use the arrow keys or choose another handle to set the position.',
  pickedUp: (count, info) => {
    const pickedUp = count === 1 ? 'Picked up one item.' : `Picked up ${count} items.`;
    return `${pickedUp} ${positionText(info)} Use the up and down arrows to choose a position. Press Enter or Space to drop, or Escape to cancel.`;
  },
  before: name => `Drop before ${name}`,
  after: name => `Drop after ${name}`,
  moved: (destination, info) => (destination ? `${destination}. ${positionText(info)}` : positionText(info)),
  cancel: 'Cancel moving',
  drop: 'Drop',
  dropped: (name, position, info) => `Dropped ${position} ${name}. ${positionText(info)}`,
  canceled: 'Move canceled.',
};

export interface UseDragAndDropOptions {
  values: readonly string[];
  selection?: readonly string[];
  disabledValues?: readonly string[];
  boundary?: HTMLElement | null;
  onReorder?: (event: ReorderEvent) => void;
  messages?: Partial<DragAndDropMessages>;
}

interface Press {
  handle: HTMLButtonElement;
  stop: () => void;
}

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
  boundary,
  onReorder,
  messages,
}: UseDragAndDropOptions): UseDragAndDropReturn {
  const items = useCompositeItems();
  const instructionsId = React.useId();
  const pointer = React.useRef<Press | null>(null);
  const tracking = React.useRef<DragPreview | null>(null);
  const suppressClick = React.useRef(false);
  const restoreFocus = React.useRef<HTMLButtonElement | null>(null);
  const [names, setNames] = React.useState<Map<unknown, string | null>>();
  const copy = React.useMemo(() => ({ ...defaults, ...messages }), [messages]);
  const { draft, preview, start, end, announcement } = useReorder({
    values,
    selection,
    disabledValues,
    onReorder,
    canceled: copy.canceled,
    dropped: (proposal, target) =>
      copy.dropped(names?.get(target.key) || target.key, target.dropPosition, position(proposal)),
  });
  const move = draft?.move;

  React.useLayoutEffect(
    () => () => {
      pointer.current?.stop();
      tracking.current?.finish();
    },
    [],
  );

  React.useLayoutEffect(() => {
    if (!move) {
      return;
    }
    const parent = items.getItem(move.source)?.parentElement;
    if (!parent) {
      return;
    }
    const observer = new MutationObserver(records => {
      if (records.some(record => record.type !== 'attributes' || record.target.parentNode === parent)) {
        setNames(itemNames(items));
      }
    });
    observer.observe(parent, {
      childList: true,
      characterData: true,
      subtree: true,
      attributeFilter: ['aria-label', 'aria-labelledby'],
    });
    return () => observer.disconnect();
  }, [move, items]);

  React.useLayoutEffect(() => {
    const press = pointer.current;
    if (press && (!onReorder || !press.handle.isConnected || press.handle.disabled || (!draft && tracking.current))) {
      press.stop();
      pointer.current = null;
    }
    if (!draft) {
      tracking.current?.finish({ animate: !!restoreFocus.current });
      tracking.current = null;
      restoreFocus.current?.focus({ preventScroll: true });
      restoreFocus.current = null;
    } else if (!draft.move.pointer) {
      tracking.current ??= startDragPreview(items, draft.move);
      tracking.current?.project(draft.order);
    }
  }, [draft, items, onReorder, disabledValues, values, announcement]);

  if (!draft && names) {
    setNames(undefined);
  }

  const dragAndDrop = React.useMemo<DragAndDrop | null>(() => {
    if (!onReorder) {
      return null;
    }

    function pickUp(value: string, handle: HTMLButtonElement, pointer: boolean) {
      setNames(itemNames(items));
      return start(value, handle, pointer);
    }

    function cancel() {
      pointer.current?.stop();
      pointer.current = null;
      end(null);
    }

    function drop(proposal: Draft) {
      restoreFocus.current = proposal.move.handle;
      end(proposal);
    }

    function onKeyDownCapture(event: React.KeyboardEvent<HTMLButtonElement>) {
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        return;
      }
      if (!draft || event.altKey) {
        return;
      }
      if (event.key === 'Tab') {
        cancel();
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        restoreFocus.current = draft.move.handle;
        cancel();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'a') {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const next = step(draft, event.key);
      if (next) {
        event.preventDefault();
        event.stopPropagation();
        if (!pointer.current && next !== draft) {
          preview(next);
        }
      }
    }

    function onPointerDown(value: string, event: React.PointerEvent<HTMLButtonElement>) {
      if (event.button !== 0 || !event.isPrimary || pointer.current) {
        return;
      }
      event.stopPropagation();
      suppressClick.current = false;
      if (draft) {
        return;
      }
      const handle = event.currentTarget;
      const grab = event.clientY - (items.getItem(value) ?? handle).getBoundingClientRect().top;
      let current: Draft | undefined;
      const stop = bindDrag(handle, event.nativeEvent, {
        onStart() {
          suppressClick.current = true;
          handle.focus({ preventScroll: true });
          current = pickUp(value, handle, true);
          tracking.current = startDragPreview(items, current.move, {
            boundary,
            grab,
            onTarget(index, side) {
              if (!current) {
                return null;
              }
              const next = place(current, index, side);
              if (next !== current) {
                current = next;
                preview(next);
              }
              return index === null ? null : next.order;
            },
          });
        },
        onMove(x, y) {
          tracking.current?.move?.(x, y);
        },
        onEnd(canceled) {
          pointer.current = null;
          if (canceled) {
            suppressClick.current = true;
            if (current) {
              cancel();
            }
          } else if (current) {
            drop(current);
          }
        },
      });
      pointer.current = { handle, stop };
    }

    return {
      keys: move?.keys,
      target: draft?.target ?? null,
      dropOnItem(event) {
        if (!draft || pointer.current) {
          return;
        }
        const key = items.getValue(event.currentTarget);
        const index = typeof key === 'string' ? draft.move.gaps.get(key) : undefined;
        const rect = event.currentTarget.getBoundingClientRect();
        const after = event.clientY >= rect.top + rect.height / 2;
        if (index !== undefined && typeof key === 'string') {
          drop(place(draft, index + Number(after && !draft.move.keys.has(key)), after ? 'after' : 'before'));
        }
      },
      getHandleProps(value) {
        if (disabledValues.includes(value)) {
          return { type: 'button', disabled: true };
        }
        const index = move?.gaps.get(value);
        const destination = move && index !== undefined && !move.keys.has(value);
        const after = move && index !== undefined && index >= move.origin;
        const action = destination
          ? { 'aria-label': copy[after ? 'after' : 'before'](names?.get(value) || value), 'aria-labelledby': undefined }
          : draft && { 'aria-label': draft.target ? copy.drop : copy.cancel };
        return {
          type: 'button',
          style: { touchAction: 'none' },
          'aria-describedby': instructionsId,
          ...(move?.source === value && move.keys.size > 1 && { 'data-drag-count': move.keys.size }),
          ...action,
          onKeyDownCapture,
          onClick(event) {
            if (pointer.current || (suppressClick.current && event.detail !== 0)) {
              return;
            }
            if (draft) {
              drop(destination ? place(draft, index + Number(after), after ? 'after' : 'before') : draft);
            } else {
              event.currentTarget.focus();
              pickUp(value, event.currentTarget, false);
            }
          },
          onBlur(event) {
            if (draft && event.relatedTarget?.getAttribute?.('aria-describedby') !== instructionsId) {
              cancel();
            }
          },
          onMouseDown: event => {
            if (draft) {
              event.preventDefault();
            }
          },
          onPointerDown: event => onPointerDown(value, event),
        };
      },
    };
  }, [draft, move, disabledValues, onReorder, items, instructionsId, copy, names, start, end, preview, boundary]);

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
          {draft ? describe(draft, names, copy) : announcement}
        </span>
      </>
    ),
  };
}

function position({ move, order }: Draft): DragPosition {
  return { position: order.indexOf(move.source) + 1, total: order.length, count: move.keys.size };
}

function describe(draft: Draft, names: Map<unknown, string | null> | undefined, copy: DragAndDropMessages) {
  const { move, index, target } = draft;
  if (index === null) {
    return copy.pickedUp(move.keys.size, position(draft));
  }
  return copy.moved(target ? copy[target.dropPosition](names?.get(target.key) || target.key) : '', position(draft));
}

function itemNames(items: CompositeItems) {
  return new Map(items.getItems().map(item => [items.getValue(item), itemName(item)]));
}

function itemName(item: HTMLElement) {
  const label = item
    .getAttribute('aria-labelledby')
    ?.split(' ')
    .map(id => item.ownerDocument.getElementById(id)?.textContent)
    .join(' ');
  return label || item.getAttribute('aria-label') || item.textContent;
}
