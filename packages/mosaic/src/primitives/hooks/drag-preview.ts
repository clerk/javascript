import { autoUpdate, getScale, getWindow } from '../utils/dom';
import { readLayoutTiming, readTranslate } from '../utils/layout-animator';
import { createAutoScroll } from './auto-scroll';
import type { CompositeItems } from './use-composite';
import type { DropTarget } from './use-reorder';

interface PointerOptions {
  boundary?: HTMLElement | null;
  grab: number;
  onTarget: (index: number | null, side?: DropTarget['dropPosition']) => readonly string[] | null;
}

export interface DragPreview {
  move?: (x: number, y: number) => void;
  project: (order: readonly string[] | null) => void;
  finish: (options?: { animate: boolean }) => void;
}

interface Row {
  node: HTMLElement;
  key: unknown;
  top: number;
  height: number;
  translate: string;
  shift: number;
  animation?: Animation;
}

export function startDragPreview(
  items: CompositeItems,
  { source, keys }: { source: string; keys: ReadonlySet<string> },
  pointer?: PointerOptions,
): DragPreview | null {
  const nodes = items.getItems();
  const parent = nodes[0]?.parentElement;
  if (!parent) {
    return null;
  }

  const rows: Row[] = nodes.map(node => ({
    node,
    key: items.getValue(node),
    top: 0,
    height: 0,
    translate: node.style.translate,
    shift: 0,
    animation: node.getAnimations?.().find(animation => animation.id === 'cl-drag-settle'),
  }));
  const byKey = new Map(rows.map(row => [row.key, row]));
  const active = byKey.get(source);
  if (!active) {
    return null;
  }

  const timing = readLayoutTiming(active.node);
  const reveal = () => active.node.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  const scale = getScale(parent).y;
  let order: readonly string[] | null = null;

  const measure = () => {
    const origin = parent.getBoundingClientRect().top - parent.scrollTop * scale;
    for (const row of rows) {
      const rect = row.node.getBoundingClientRect();
      const shift = (row === active && pointer) || row.animation ? readTranslate(row.node).y : row.shift;
      row.top = rect.top - origin - shift * scale;
      row.height = rect.height;
    }
  };

  const project = (next: readonly string[] | null) => {
    order = next;
    const { changes, start, end } = previewOrder(rows, byKey, order, keys, scale, pointer ? active : undefined);
    for (const { row, shift } of changes) {
      row.animation?.cancel();
      row.shift = shift;
      row.node.toggleAttribute('data-drag-shift', !!shift);
      row.node.style.translate = shift ? `0 ${shift}px` : row.translate;
    }
    if (!pointer) {
      reveal();
    } else if (order && start !== undefined) {
      parent.style.setProperty('--cl-drop-offset', `${start / scale}px`);
      parent.style.setProperty('--cl-drop-height', `${(end - start) / scale}px`);
    } else {
      parent.style.removeProperty('--cl-drop-offset');
      parent.style.removeProperty('--cl-drop-height');
    }
    if (timing) {
      for (const { row, shift, from } of changes) {
        row.animation = row.node.animate({ translate: [`0 ${from}px`, `0 ${shift}px`] }, timing);
      }
    }
  };

  const tracking = pointer && trackPointer(parent, rows, active, keys, scale, pointer, project);
  const stopMeasuring = autoUpdate([parent, ...nodes], () => {
    measure();
    if (tracking) {
      tracking.refresh();
    } else if (order) {
      project(order);
    }
  });

  return {
    move: tracking?.move,
    project,
    finish(options) {
      stopMeasuring();
      tracking?.stop();
      const settle = options?.animate && active.node.isConnected;
      const from = settle && timing ? rows.map(row => row.top + readTranslate(row.node).y * scale) : [];
      for (const row of rows) {
        row.animation?.cancel();
        if (row.shift || row === active) {
          row.node.removeAttribute('data-drag-shift');
          row.node.style.translate = row.translate;
        }
      }
      if (settle) {
        reveal();
      }
      if (timing && from.length) {
        const origin = parent.getBoundingClientRect().top - parent.scrollTop * scale;
        const limit = getWindow(parent).innerHeight;
        const offsets = rows.map(
          ({ node }, index) => (origin + (from[index] ?? 0) - node.getBoundingClientRect().top) / scale,
        );
        for (const [index, dy] of offsets.entries()) {
          if (Math.abs(dy) > 0.5 && Math.abs(dy) < limit) {
            rows[index]?.node.animate({ translate: [`0 ${dy}px`, '0 0'] }, { ...timing, id: 'cl-drag-settle' });
          }
        }
      }
    },
  };
}

function previewOrder(
  rows: Row[],
  byKey: Map<unknown, Row>,
  order: readonly string[] | null,
  keys: ReadonlySet<string>,
  scale: number,
  floating: Row | undefined,
) {
  const changes = [];
  let delta = 0;
  let start: number | undefined;
  let end = 0;
  for (const [index, slot] of rows.entries()) {
    const row = order ? byKey.get(order[index]) : slot;
    if (!row) {
      continue;
    }
    const top = slot.top + delta;
    delta += row.height - slot.height;
    if (typeof row.key === 'string' && keys.has(row.key)) {
      start ??= top;
      end = top + row.height;
    }
    const shift = (top - row.top) / scale;
    if (row !== floating && shift !== row.shift) {
      changes.push({ row, shift, from: row.animation ? readTranslate(row.node).y : row.shift });
    }
  }

  return { changes, start, end };
}

function trackPointer(
  parent: HTMLElement,
  rows: Row[],
  active: Row,
  keys: ReadonlySet<string>,
  scale: number,
  { boundary, grab, onTarget }: PointerOptions,
  project: DragPreview['project'],
) {
  const collection = boundary ?? parent;
  const remaining = rows.filter(row => typeof row.key === 'string' && !keys.has(row.key));
  const last = rows.at(-1) ?? active;
  const scroll = createAutoScroll(parent, collection, update);
  let previous: number | null | undefined;
  let point: { x: number; y: number } | undefined;

  function update(resized = false) {
    if (!point) {
      return;
    }
    const { x, y } = point;
    const box = parent.getBoundingClientRect();
    const hit = parent.ownerDocument.elementFromPoint(x, y);
    const inside = x >= box.left && x <= box.right && collection.contains(hit);
    const gap = inside ? gapAt(remaining, y) : null;
    const index = gap?.index ?? null;
    if (resized || index !== previous) {
      previous = index;
      project(onTarget(index, gap?.side));
    }
    const local = y - box.top + parent.scrollTop * scale;
    const offset = Math.max(0, Math.min(local - grab, last.top + last.height - active.height));
    active.animation?.cancel();
    active.animation = undefined;
    active.node.style.translate = `0 ${(offset - active.top) / scale}px`;
    parent.style.setProperty('--cl-drag-offset', `${offset / scale}px`);
    parent.style.setProperty('--cl-drag-height', `${active.height / scale}px`);
    scroll.update(x, y);
  }

  active.node.setAttribute('data-drag-preview', '');

  return {
    move: (x: number, y: number) => {
      point = { x, y };
      update();
    },
    refresh: () => update(true),
    stop() {
      scroll.stop();
      active.node.removeAttribute('data-drag-preview');
      parent.style.removeProperty('--cl-drag-height');
      parent.style.removeProperty('--cl-drag-offset');
      parent.style.removeProperty('--cl-drop-height');
      parent.style.removeProperty('--cl-drop-offset');
    },
  };
}

function gapAt(rows: Row[], y: number) {
  let index = 0;
  let end = rows.length;
  let side: DropTarget['dropPosition'] = 'after';
  while (index < end) {
    const middle = (index + end) >>> 1;
    const rect = rows[middle]?.node.getBoundingClientRect();
    if (rect && y < rect.top + rect.height / 2) {
      end = middle;
      side = y >= rect.top ? 'before' : 'after';
    } else {
      index = middle + 1;
    }
  }
  return { index, side };
}
