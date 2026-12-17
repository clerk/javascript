import { getOverflowAncestors } from '@floating-ui/react';

import { getComputedStyle, getScale, getWindow, isHTMLElement } from '../utils/dom';
import { readLayoutTiming, readTranslate } from '../utils/layout-animator';
import type { CompositeItems } from './use-composite';

export interface DropTarget {
  key: string;
  dropPosition: 'before' | 'after';
}

interface PreviewOptions {
  items: CompositeItems;
  source: string;
  startY: number;
  onTarget: (target: DropTarget | null) => boolean;
  onCancel: () => void;
}

export interface DragPreview {
  move: (x: number, y: number) => void;
  finish: (options?: { animate: boolean }) => void;
}

export function previewOrder(items: CompositeItems, order: string[]): () => void {
  const rows = items.getItems().map(node => ({
    node,
    top: node.offsetTop,
    height: node.offsetHeight,
    translate: node.style.translate,
  }));
  const byKey = new Map(rows.map(row => [items.getValue(row.node), row]));
  let delta = 0;
  for (const [index, key] of order.entries()) {
    const row = byKey.get(key);
    const slot = rows[index];
    if (row && slot) {
      row.node.style.translate = `0 ${slot.top + delta - row.top}px`;
      delta += row.height - slot.height;
    }
  }
  return () => {
    for (const row of rows) {
      row.node.style.translate = row.translate;
    }
  };
}

export function startDragPreview({ items, source, startY, onTarget, onCancel }: PreviewOptions): DragPreview | null {
  const nodes = items.getItems();
  const element = nodes.find(node => items.getValue(node) === source);
  const parent = element?.parentElement;
  if (!element || !parent) {
    return null;
  }

  const win = getWindow(element);
  const doc = element.ownerDocument;
  const scale = getScale(parent).y;
  const bounds = parent.getBoundingClientRect();
  for (const animation of parent.getAnimations?.({ subtree: true }) ?? []) {
    if (animation.id === 'cl-drag-settle') {
      animation.cancel();
    }
  }
  const rows = nodes.map((node, index) => {
    const rect = node.getBoundingClientRect();
    return {
      node,
      index,
      key: items.getValue(node),
      top: rect.top - bounds.top,
      height: rect.height,
      translate: node.style.translate,
    };
  });
  const active = rows.find(row => row.node === element);
  if (!active) {
    return null;
  }

  const spacing = rows[0] && rows[1] ? rows[1].top - rows[0].top - rows[0].height : 0;
  const step = active.height + spacing;
  const timing = readLayoutTiming(element);
  const grab = startY - bounds.top - active.top;
  const scrollers = getOverflowAncestors(element).filter(
    (node): node is HTMLElement =>
      isHTMLElement(node) &&
      node.scrollHeight > node.clientHeight &&
      /auto|scroll/.test(getComputedStyle(node).overflowY),
  );
  const translated = new Set([active]);
  let previous: DropTarget | null | undefined;
  let x = 0;
  let y = startY;
  let offset = active.top;
  let frame = 0;
  let lastTime = 0;

  const project = (gap: number, position: number | null) => {
    if (position === null) {
      parent.style.removeProperty('--cl-drop-height');
      parent.style.removeProperty('--cl-drop-offset');
    } else {
      parent.style.setProperty('--cl-drop-offset', `${position / scale}px`);
      parent.style.setProperty('--cl-drop-height', `${active.height / scale}px`);
    }
    for (const row of rows) {
      if (row === active) {
        continue;
      }
      const shift =
        row.index >= gap && row.index < active.index ? step : row.index < gap && row.index > active.index ? -step : 0;
      if (!shift && !translated.has(row)) {
        continue;
      }
      translated.add(row);
      row.node.setAttribute('data-drag-shift', '');
      row.node.style.translate = `0 ${shift / scale}px`;
    }
  };

  const targetAt = (local: number) => {
    const row = rows.find(item => local >= item.top && local < item.top + item.height);
    const after = row && local >= row.top + row.height / 2;
    const target: DropTarget | null =
      typeof row?.key === 'string' ? { key: row.key, dropPosition: after ? 'after' : 'before' } : null;
    if (previous !== undefined && previous?.key === target?.key && previous?.dropPosition === target?.dropPosition) {
      return;
    }
    previous = target;
    if (!onTarget(target) || !row) {
      project(active.index, row === active ? active.top : null);
      return;
    }
    const gap = after ? row.index + 1 : row.index;
    const edge = rows[gap]?.top ?? row.top + row.height + spacing;
    project(gap, row.index > active.index ? edge - step : edge);
  };

  const update = () => {
    const box = parent.getBoundingClientRect();
    const local = y - box.top;
    const hit = doc.elementFromPoint(x, y);
    const inside = x >= box.left && x <= box.right && (parent.contains(hit) || hit === parent.parentElement);
    targetAt(inside ? local : -1);
    offset = Math.max(0, Math.min(local - grab, box.height - active.height));
    parent.style.setProperty('--cl-drag-offset', `${offset / scale}px`);
    element.style.translate = `0 ${(offset - active.top) / scale}px`;
    if (inside && !frame) {
      frame = win.requestAnimationFrame(scroll);
    }
  };

  const scroll = (time: number) => {
    frame = 0;
    const elapsed = Math.min(32, time - lastTime);
    lastTime = time;
    const list = parent.getBoundingClientRect();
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
      const remaining = pressure > 0 ? list.bottom - bottom : top - list.top;
      if (remaining < 1) {
        continue;
      }
      const before = container.scrollTop;
      container.scrollTop += Math.sign(pressure) * Math.min(remaining, Math.max(1, elapsed * (pressure / edge) ** 2));
      if (container.scrollTop !== before) {
        update();
        return;
      }
    }
  };

  const settle = (from: Map<HTMLElement, number>) => {
    if (!timing || !from.size) {
      return;
    }
    const origin = parent.getBoundingClientRect().top;
    for (const [node, top] of from) {
      const dy = (origin + top - node.getBoundingClientRect().top) / scale;
      if (Math.abs(dy) > 0.5 && Math.abs(dy) < win.innerHeight) {
        node.animate({ translate: [`0 ${dy}px`, '0 0'] }, { ...timing, id: 'cl-drag-settle' });
      }
    }
  };

  parent.style.setProperty('--cl-drag-height', `${active.height / scale}px`);
  element.setAttribute('data-drag-preview', '');
  win.addEventListener('blur', onCancel);
  win.addEventListener('scroll', update, true);

  return {
    move(clientX, clientY) {
      x = clientX;
      y = clientY;
      update();
    },
    finish(options) {
      win.cancelAnimationFrame(frame);
      win.removeEventListener('blur', onCancel);
      win.removeEventListener('scroll', update, true);
      const from = new Map<HTMLElement, number>();
      if (options?.animate && timing && element.isConnected) {
        for (const row of rows) {
          const shift = translated.has(row) ? readTranslate(row.node).y : 0;
          from.set(row.node, row === active ? offset : row.top + shift * scale);
        }
      }
      for (const { node, translate } of translated) {
        node.removeAttribute('data-drag-shift');
        node.style.translate = translate;
      }
      element.removeAttribute('data-drag-preview');
      parent.style.removeProperty('--cl-drag-height');
      parent.style.removeProperty('--cl-drag-offset');
      parent.style.removeProperty('--cl-drop-height');
      parent.style.removeProperty('--cl-drop-offset');
      settle(from);
    },
  };
}
