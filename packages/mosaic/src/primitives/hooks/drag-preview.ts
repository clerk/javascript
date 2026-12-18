import { getOverflowAncestors } from '@floating-ui/react';

import { getComputedStyle, getScale, getWindow, isHTMLElement } from '../utils/dom';
import { readLayoutTiming, readTranslate } from '../utils/layout-animator';
import type { CompositeItems } from './use-composite';

export interface DropTarget {
  key: string;
  dropPosition: 'before' | 'after';
}

interface PointerOptions {
  startY: number;
  onTarget: (target: DropTarget | null) => readonly string[] | null;
  onCancel: () => void;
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

  for (const animation of parent.getAnimations?.({ subtree: true }) ?? []) {
    if (animation.id === 'cl-drag-settle') {
      animation.cancel();
    }
  }
  const scale = getScale(parent).y;
  const bounds = parent.getBoundingClientRect();
  const rows: Row[] = nodes.map(node => {
    const rect = node.getBoundingClientRect();
    return {
      node,
      key: items.getValue(node),
      top: rect.top - bounds.top,
      height: rect.height,
      translate: node.style.translate,
      shift: 0,
    };
  });
  const byKey = new Map(rows.map(row => [row.key, row]));
  const active = byKey.get(source);
  if (!active) {
    return null;
  }

  const timing = readLayoutTiming(active.node);
  const reveal = () => active.node.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });

  const project = (order: readonly string[] | null) => {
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

  const tracking = pointer && trackPointer(parent, rows, active, scale, bounds.top, pointer, project);

  return {
    move: tracking?.move,
    project,
    finish(options) {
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
        const origin = parent.getBoundingClientRect().top;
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
  scale: number,
  top: number,
  { startY, onTarget, onCancel }: PointerOptions,
  project: DragPreview['project'],
) {
  const win = getWindow(parent);
  const doc = parent.ownerDocument;
  const collection = parent.closest('[role="grid"]') ?? parent;
  const grab = startY - top - active.top;
  const scrollers = getOverflowAncestors(active.node).filter(
    (node): node is HTMLElement =>
      isHTMLElement(node) &&
      node.scrollHeight > node.clientHeight &&
      /auto|scroll/.test(getComputedStyle(node).overflowY),
  );
  let previous: DropTarget | null | undefined;
  let x = 0;
  let y = startY;
  let frame = 0;
  let lastTime = 0;

  const targetAt = (local: number) => {
    const row = rows.find(item => local >= item.top && local < item.top + item.height);
    const after = row && local >= row.top + row.height / 2;
    const target: DropTarget | null =
      typeof row?.key === 'string' ? { key: row.key, dropPosition: after ? 'after' : 'before' } : null;
    if (previous !== undefined && previous?.key === target?.key && previous?.dropPosition === target?.dropPosition) {
      return;
    }
    previous = target;
    project(onTarget(target));
  };

  const update = () => {
    const box = parent.getBoundingClientRect();
    const local = y - box.top;
    const hit = doc.elementFromPoint(x, y);
    const inside =
      x >= box.left &&
      x <= box.right &&
      (parent.contains(hit) || hit === collection || (local < 0 && collection.contains(hit)));
    targetAt(inside ? Math.max(0, local) : -1);
    const offset = Math.max(0, Math.min(local - grab, box.height - active.height));
    parent.style.setProperty('--cl-drag-offset', `${offset / scale}px`);
    active.node.style.translate = `0 ${(offset - active.top) / scale}px`;
    if (!inside) {
      win.cancelAnimationFrame(frame);
      frame = 0;
    } else if (!frame) {
      frame = win.requestAnimationFrame(scroll);
    }
  };

  const scroll = (time: number) => {
    frame = 0;
    const elapsed = Math.min(32, time - lastTime);
    lastTime = time;
    for (const container of [...scrollers, doc.scrollingElement]) {
      if (!container) {
        continue;
      }
      const { top, bottom } =
        container === doc.scrollingElement ? { top: 0, bottom: win.innerHeight } : container.getBoundingClientRect();
      const edge = Math.min(48, (bottom - top) / 4);
      const pressure = Math.max(0, edge - (bottom - y)) - Math.max(0, edge - (y - top));
      if (!pressure || y < top || y > bottom) {
        continue;
      }
      const before = container.scrollTop;
      const bounds = collection.getBoundingClientRect();
      const overhang = pressure > 0 ? Math.ceil(bounds.bottom) - bottom : top - Math.floor(bounds.top);
      const limit = collection === container ? Infinity : Math.max(0, overhang + 1);
      const distance = Math.max(1, elapsed * (pressure / edge) ** 2);
      container.scrollTop += Math.sign(pressure) * Math.min(distance, limit);
      if (container.scrollTop !== before) {
        update();
      }
      return;
    }
  };

  parent.style.setProperty('--cl-drag-height', `${active.height / scale}px`);
  active.node.setAttribute('data-drag-preview', '');
  win.addEventListener('blur', onCancel);
  win.addEventListener('scroll', update, true);

  return {
    move: (clientX: number, clientY: number) => {
      x = clientX;
      y = clientY;
      update();
    },
    stop() {
      win.cancelAnimationFrame(frame);
      win.removeEventListener('blur', onCancel);
      win.removeEventListener('scroll', update, true);
      active.node.removeAttribute('data-drag-preview');
      parent.style.removeProperty('--cl-drag-height');
      parent.style.removeProperty('--cl-drag-offset');
      parent.style.removeProperty('--cl-drop-height');
      parent.style.removeProperty('--cl-drop-offset');
    },
  };
}
