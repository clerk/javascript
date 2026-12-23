import { cleanup, screen } from '@testing-library/react';
import type {} from '@vitest/browser-playwright';
import { useState } from 'react';
import { afterEach, expect, it, onTestFinished, vi } from 'vitest';
import { cdp, userEvent } from 'vitest/browser';

import { click, focus, nativeInput, press, query, render } from '../../../__tests__/testing';
import { Table } from '../index';

afterEach(() => cleanup());

function Requests({
  onAction,
  initialItems = ['Alpha', 'Bravo', 'Charlie'],
  defaultSelection,
  disabled,
}: {
  onAction: () => void;
  initialItems?: string[];
  defaultSelection?: string[];
  disabled?: string[];
}) {
  const [items, setItems] = useState(initialItems);

  return (
    <Table.Root
      aria-label='Requests'
      selectionMode={defaultSelection ? 'multiple' : 'none'}
      defaultSelection={defaultSelection}
    >
      <Table.Header>
        <Table.Column>Move</Table.Column>
        <Table.Column rowHeader>Name</Table.Column>
      </Table.Header>
      <Table.Body
        items={items}
        itemToStringValue={item => item}
        onReorder={({ items }) => setItems(items)}
      >
        {name => (
          <Table.Row
            disabled={disabled?.includes(name)}
            onClick={onAction}
          >
            <Table.Cell>
              <Table.DragHandle aria-label='Move'>≡</Table.DragHandle>
            </Table.Cell>
            <Table.Cell>{name}</Table.Cell>
          </Table.Row>
        )}
      </Table.Body>
    </Table.Root>
  );
}

const names = () => query.rowheader.all().map(cell => cell.textContent);
const preview = () => document.querySelector('[data-drag-preview]');

function mouse(type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number) {
  return nativeInput(async () => {
    await cdp().send('Input.dispatchMouseEvent', {
      type,
      x,
      y,
      button: 'left',
      buttons: type === 'mouseReleased' ? 0 : 1,
      clickCount: 1,
    });
  });
}

async function pressHandle(handle: HTMLElement) {
  const { left, width, top, height } = handle.getBoundingClientRect();
  const x = left + width / 2;
  await mouse('mousePressed', x, top + height / 2);
  return x;
}

it('follows the pointer with the dragged row and cancels on Escape before release', async () => {
  const onAction = vi.fn();
  await render(<Requests onAction={onAction} />);
  const handle = query.button('Move Alpha');
  const source = query.row('Alpha');
  const bravo = query.row('Bravo').getBoundingClientRect();
  const destination = query.row('Charlie');
  const charlie = destination.getBoundingClientRect();
  const body = query.grid().querySelector('tbody');
  const height = source.getBoundingClientRect().height;

  const x = await pressHandle(handle);
  try {
    await mouse('mouseMoved', x, bravo.bottom - 4);
    await expect.poll(() => source.hasAttribute('data-dragging')).toBe(true);
    await expect.poll(() => preview()?.textContent ?? '').toContain('Alpha');
    expect(body?.style.getPropertyValue('--cl-drop-height')).toBe(`${height}px`);
    const slot = body?.style.getPropertyValue('--cl-drop-offset');
    expect(slot).toBeTruthy();
    const firstTop = source.getBoundingClientRect().top;
    await mouse('mouseMoved', x, bravo.bottom - 2);
    await expect.poll(() => source.getBoundingClientRect().top).toBeGreaterThan(firstTop);
    expect(body?.style.getPropertyValue('--cl-drop-offset')).toBe(slot);
    await mouse('mouseMoved', x, charlie.bottom - 4);
    await expect.poll(() => preview()?.getBoundingClientRect().top).toBeGreaterThan(firstTop + charlie.height / 2);
    await expect.poll(() => destination.getAttribute('data-drop-position')).toBe('after');
    expect(body?.style.getPropertyValue('--cl-drop-offset')).not.toBe(slot);
    await press.Escape();
    await expect.poll(preview).toBeNull();
  } finally {
    await mouse('mouseReleased', x, charlie.bottom - 4);
  }

  expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
  expect(body?.style.getPropertyValue('--cl-drop-height')).toBe('');
  expect(body?.style.getPropertyValue('--cl-drop-offset')).toBe('');
  expect(destination.hasAttribute('data-drop-position')).toBe(false);
  expect(source.hasAttribute('data-dragging')).toBe(false);
  expect(handle).toHaveFocus();
  expect(onAction).not.toHaveBeenCalled();
});

it('keeps the gap when the pointer crosses back over the old midpoint of a displaced row', async () => {
  await render(<Requests onAction={vi.fn()} />);
  const bravo = query.row('Bravo');
  const { top, height } = bravo.getBoundingClientRect();
  const midpoint = top + height / 2;
  const x = await pressHandle(query.button('Move Alpha'));
  try {
    await mouse('mouseMoved', x, midpoint + 1);
    await expect.poll(() => bravo.getBoundingClientRect().bottom).toBeLessThan(midpoint - 1);
    await mouse('mouseMoved', x, midpoint - 1);
  } finally {
    await mouse('mouseReleased', x, midpoint - 1);
  }
  expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
});

it('cancels a pending press with Escape without starting a move on release', async () => {
  await render(<Requests onAction={vi.fn()} />);
  const handle = query.button('Move Alpha');
  const { top, height } = handle.getBoundingClientRect();
  const x = await pressHandle(handle);
  try {
    await press.Escape();
    await mouse('mouseMoved', x, query.row('Charlie').getBoundingClientRect().bottom - 3);
    expect(preview()).toBeNull();
  } finally {
    await mouse('mouseReleased', x, top + height / 2);
  }
  expect(query.row('Alpha')).not.toHaveAttribute('data-dragging');
  await click(handle);
  expect(query.row('Alpha')).toHaveAttribute('data-dragging');
});

it('allows a keyboard pickup after disabling a pressed handle before the drag starts', async () => {
  const onAction = vi.fn();
  const { rerender } = await render(<Requests onAction={onAction} />);
  const handle = query.button('Move Alpha');
  const { top, height } = handle.getBoundingClientRect();
  const x = await pressHandle(handle);
  try {
    await rerender(
      <Requests
        onAction={onAction}
        disabled={['Alpha']}
      />,
    );
  } finally {
    await mouse('mouseReleased', x, top + height / 2);
  }
  await rerender(<Requests onAction={onAction} />);
  await focus(query.button('Move Bravo'));
  await press.Enter();
  await press.ArrowDown();
  await press.Enter();
  expect(names()).toEqual(['Alpha', 'Charlie', 'Bravo']);
});

it('gathers a split selection into a full-height gap before dropping', async () => {
  const initialItems = ['Alpha', 'Bravo', 'Charlie', 'Delta'];
  await render(
    <Requests
      initialItems={initialItems}
      defaultSelection={['Alpha', 'Charlie']}
      onAction={vi.fn()}
    />,
  );
  const table = query.grid();
  table.style.borderSpacing = '0';
  const body = table.querySelector('tbody');
  const alpha = query.row('Alpha');
  const bravo = query.row('Bravo');
  const charlie = query.row('Charlie');
  const delta = query.row('Delta');
  alpha.style.height = '40px';
  const first = alpha.getBoundingClientRect();
  const gapHeight = first.height + charlie.getBoundingClientRect().height;
  const y = delta.getBoundingClientRect().top + 3;

  const x = await pressHandle(query.button('Move Charlie'));
  try {
    await mouse('mouseMoved', x, first.top + 4);
    await expect.poll(() => bravo.getAttribute('data-drop-position')).toBe('before');
    expect(body?.style.getPropertyValue('--cl-drop-offset')).toBe('0px');
    expect(body?.style.getPropertyValue('--cl-drop-height')).toBe(`${gapHeight}px`);

    await mouse('mouseMoved', x, y);
    await expect.poll(() => delta.getAttribute('data-drop-position')).toBe('before');
    const movedBravo = bravo.getBoundingClientRect();
    expect(movedBravo.top).toBeCloseTo(first.top, 0);
    expect(alpha.getBoundingClientRect().top).toBeCloseTo(movedBravo.bottom, 0);
    expect(body?.style.getPropertyValue('--cl-drop-offset')).toBe(`${movedBravo.height}px`);
    expect(body?.style.getPropertyValue('--cl-drop-height')).toBe(`${gapHeight}px`);
    expect(names()).toEqual(initialItems);
  } finally {
    await mouse('mouseReleased', x, y);
  }

  await expect.poll(names).toEqual(['Bravo', 'Alpha', 'Charlie', 'Delta']);
});

it('lets a new touch pick up the same row immediately after a canceled drag', async () => {
  const onAction = vi.fn();
  await render(<Requests onAction={onAction} />);
  const table = query.grid();
  table.style.setProperty('--cl-layout-duration', '150ms');
  const handle = query.button('Move Alpha');
  const { left, width, top, height } = handle.getBoundingClientRect();
  const x = left + width / 2;
  const y = query.row('Charlie').getBoundingClientRect().bottom - 4;
  const drag = async (end: 'touchCancel' | 'touchEnd') => {
    try {
      await nativeInput(async () => {
        await cdp().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: top + height / 2 }] });
        await cdp().send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      });
      expect(preview()?.textContent).toContain('Alpha');
    } finally {
      await nativeInput(async () => {
        await cdp().send('Input.dispatchTouchEvent', { type: end, touchPoints: [] });
      });
    }
  };

  await drag('touchCancel');
  await expect.poll(preview).toBeNull();
  expect(document.elementFromPoint(x, top + height / 2)).toBe(handle);
  await drag('touchEnd');
  await expect.poll(names).toEqual(['Bravo', 'Charlie', 'Alpha']);
  expect(onAction).not.toHaveBeenCalled();
});

it('previews the keyboard order without committing until drop', async () => {
  await render(<Requests onAction={vi.fn()} />);
  const handle = query.button('Move Alpha');
  const first = handle.getBoundingClientRect().top;
  const last = query.button('Move Charlie').getBoundingClientRect().top;
  await focus(handle);
  await press.Enter();
  await press.End();
  expect(handle.getBoundingClientRect().top).toBeCloseTo(last, 0);
  expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
  await press.Escape();
  expect(handle.getBoundingClientRect().top).toBe(first);
  expect(handle).toHaveFocus();
  await press.Enter();
  await press.End();
  await press.Enter();
  expect(names()).toEqual(['Bravo', 'Charlie', 'Alpha']);
  expect(handle.getBoundingClientRect().top).toBe(last);
  expect(handle).toHaveFocus();
});

it('updates the preview when a neighboring row grows during a move', async () => {
  await render(<Requests onAction={vi.fn()} />);
  query.grid().style.borderSpacing = '0';
  const alpha = query.row('Alpha');
  const bravo = query.row('Bravo');
  bravo.style.height = '48px';
  const first = alpha.getBoundingClientRect().top;
  await focus(query.button('Move Alpha'));
  await press.Enter();
  await press.ArrowDown();
  expect(alpha.getBoundingClientRect().top).toBe(first + 48);
  bravo.style.height = '122px';
  await expect.poll(() => alpha.getBoundingClientRect().top).toBe(first + 122);
  await press.Enter();
  expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  expect(alpha.getBoundingClientRect().top).toBe(first + 122);
});

it('previews and drops in the proposed order without animation under reduced motion', async () => {
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] });
  });
  await render(<Requests onAction={vi.fn()} />);
  const table = query.grid();
  table.style.setProperty('--cl-layout-duration', '60000ms');
  const alpha = query.row('Alpha');
  const second = query.row('Bravo').getBoundingClientRect().top;
  await focus(query.button('Move Alpha'));
  await press.Enter();
  await press.ArrowDown();
  expect(alpha.getBoundingClientRect().top).toBe(second);
  expect(table.getAnimations({ subtree: true })).toHaveLength(0);
  await press.Enter();
  expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  expect(table.getAnimations({ subtree: true })).toHaveLength(0);
});

it.each(['drop', 'drop and pickup'])('glides from the current keyboard position on early %s', async action => {
  await render(<Requests onAction={vi.fn()} />);
  const table = query.grid();
  const duration = 60_000;
  table.style.setProperty('--cl-layout-duration', `${duration}ms`);
  table.style.setProperty('--cl-layout-easing', 'linear');
  const alpha = query.row('Alpha');
  const bravo = query.row('Bravo');
  table.style.borderSpacing = '0';
  alpha.style.height = '48px';
  bravo.style.height = '48px';
  const first = alpha.getBoundingClientRect().top;
  const second = bravo.getBoundingClientRect().top;
  const quarter = (second - first) / 4;
  await focus(query.button('Move Alpha'));

  await press.Enter();
  await press.ArrowDown();
  for (const animation of table.getAnimations({ subtree: true })) {
    animation.pause();
    animation.currentTime = duration / 4;
  }
  expect(alpha.getBoundingClientRect().top).toBeCloseTo(first + quarter, 0);
  expect(bravo.getBoundingClientRect().top).toBeCloseTo(second - quarter, 0);

  await press.Enter();
  expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  expect(alpha.getBoundingClientRect().top).toBeCloseTo(first + quarter, 0);
  expect(bravo.getBoundingClientRect().top).toBeCloseTo(second - quarter, 0);

  if (action === 'drop and pickup') {
    await press.Enter();
    expect(alpha).toHaveAttribute('data-dragging');
    expect(alpha.getBoundingClientRect().top).toBeCloseTo(first + quarter, 0);
    expect(bravo.getBoundingClientRect().top).toBeCloseTo(second - quarter, 0);
  }

  for (const animation of table.getAnimations({ subtree: true })) {
    animation.finish();
  }
  expect(alpha.getBoundingClientRect().top).toBeCloseTo(second, 0);
  expect(bravo.getBoundingClientRect().top).toBeCloseTo(first, 0);
});

it('scrolls to both edges and reveals the focused row after dropping a group over the header', async () => {
  const selection = ['Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'];
  const initialItems = ['Alpha', 'Bravo', ...selection];
  await render(
    <div
      data-testid='viewport'
      style={{ height: 110, overflow: 'auto' }}
    >
      <Requests
        initialItems={initialItems}
        defaultSelection={selection}
        onAction={vi.fn()}
      />
    </div>,
  );
  const handle = query.button('Move Alpha');
  const viewport = screen.getByTestId('viewport');
  const { top, bottom } = viewport.getBoundingClientRect();
  const hotel = query.row('Hotel');
  hotel.style.height = '45px';
  expect(hotel.getBoundingClientRect().top).toBeGreaterThan(bottom);

  const x = await pressHandle(handle);
  try {
    await mouse('mouseMoved', x, bottom - 6);
    await expect.poll(() => hotel.getAttribute('data-drop-position')).toBe('after');
  } finally {
    await mouse('mouseReleased', x, bottom - 6);
  }

  await expect.poll(preview).toBeNull();
  expect(names()).toEqual([...initialItems.slice(1), 'Alpha']);

  const header = query.columnheader('Move');
  const first = query.row('Bravo');
  expect(header.getBoundingClientRect().bottom).toBeLessThan(top);
  const groupHandle = query.button('Move Hotel');
  const returnX = await pressHandle(groupHandle);
  const y = top + 6;
  try {
    await mouse('mouseMoved', returnX, y);
    await expect.poll(() => viewport.scrollTop).toBe(0);
    expect(header.getBoundingClientRect().top).toBeGreaterThanOrEqual(top);
    expect(header.getBoundingClientRect().bottom).toBeGreaterThan(y);
    await expect.poll(() => first.getAttribute('data-drop-position')).toBe('before');
  } finally {
    await mouse('mouseReleased', returnX, y);
  }

  await expect.poll(names).toEqual([...selection, 'Bravo', 'Alpha']);
  expect(groupHandle).toHaveFocus();
  expect(hotel.getBoundingClientRect().top).toBeGreaterThanOrEqual(top);
  expect(hotel.getBoundingClientRect().bottom).toBeLessThanOrEqual(bottom);
});

it('drops above or below the midpoint of a row and consumes the click after a drag', async () => {
  const onAction = vi.fn();
  await render(<Requests onAction={onAction} />);
  const handle = query.button('Move Alpha');
  const destination = query.rowheader('Charlie');
  const { height } = destination.getBoundingClientRect();

  await nativeInput(() => userEvent.dragAndDrop(handle, destination, { targetPosition: { x: 5, y: 3 } }));
  expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  await nativeInput(() => userEvent.dragAndDrop(handle, destination, { targetPosition: { x: 5, y: height - 3 } }));
  expect(names()).toEqual(['Bravo', 'Charlie', 'Alpha']);
  expect(onAction).not.toHaveBeenCalled();
  expect(handle).toHaveFocus();
  expect(query.button('Move Alpha')).toBe(handle);
});

it('drops at a precise position with two clicks without triggering the destination row', async () => {
  const onAction = vi.fn();
  await render(<Requests onAction={onAction} />);

  await click(query.button('Move Alpha'));
  await nativeInput(() => userEvent.click(query.rowheader('Charlie'), { position: { x: 5, y: 3 } }));

  expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  expect(onAction).not.toHaveBeenCalled();
});

it('allows dragging and clicking next to disabled rows at the ends without activating them', async () => {
  const onAction = vi.fn();
  await render(
    <Requests
      disabled={['Alpha', 'Charlie']}
      onAction={onAction}
    />,
  );
  const handle = query.button('Move Bravo');
  const alpha = query.rowheader('Alpha');
  const charlie = query.rowheader('Charlie');

  await nativeInput(() => userEvent.dragAndDrop(handle, alpha, { targetPosition: { x: 5, y: 3 } }));
  expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  await click(handle);
  const { left, bottom } = charlie.getBoundingClientRect();
  await mouse('mousePressed', left + 5, bottom - 3);
  await mouse('mouseReleased', left + 5, bottom - 3);
  expect(names()).toEqual(['Alpha', 'Charlie', 'Bravo']);
  expect(onAction).not.toHaveBeenCalled();
});

it('cancels a drag that ends outside its collection', async () => {
  const onAction = vi.fn();
  await render(
    <>
      <Requests onAction={onAction} />
      <button type='button'>Outside</button>
    </>,
  );

  await nativeInput(() => userEvent.dragAndDrop(query.button('Move Alpha'), query.button('Outside')));
  expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
  expect(query.status().textContent).toMatch(/cancel/i);
  expect(onAction).not.toHaveBeenCalled();
});

async function renderScrollableRequests() {
  const initialItems = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'];
  await render(
    <div
      data-testid='outer'
      style={{ height: 180, overflow: 'auto' }}
    >
      <div
        data-testid='inner'
        style={{ height: 192, overflow: 'auto' }}
      >
        <Requests
          initialItems={initialItems}
          onAction={vi.fn()}
        />
      </div>
    </div>,
  );
  query.grid().style.borderSpacing = '0';
  for (const row of query.row.all()) {
    row.style.height = '48px';
  }
  return { initialItems, outer: screen.getByTestId('outer'), inner: screen.getByTestId('inner') };
}

it('scrolls toward the first row with the pointer held just below a sticky header', async () => {
  const { inner } = await renderScrollableRequests();
  inner.style.border = '3px solid';
  const header = query.grid().querySelector('thead');
  header?.style.setProperty('position', 'sticky');
  header?.style.setProperty('top', '0');
  inner.scrollTop = 240;

  const x = await pressHandle(query.button('Move Golf'));
  const y = query.columnheader('Move').getBoundingClientRect().bottom + 3;
  try {
    await mouse('mouseMoved', x, y);
    await expect.poll(() => inner.scrollTop).toBe(0);
  } finally {
    await mouse('mouseReleased', x, y);
  }
  expect(names()[0]).toBe('Golf');
});

it('hands off to the outer viewport and cancels a release just beyond its edge', async () => {
  const { initialItems, outer, inner } = await renderScrollableRequests();
  const limit = inner.scrollHeight - inner.clientHeight;
  inner.scrollTop = limit - 48;

  const x = await pressHandle(query.button('Move Echo'));
  const y = outer.getBoundingClientRect().bottom + 6;
  try {
    await mouse('mouseMoved', x, y);
    await expect.poll(() => inner.scrollTop).toBe(limit);
    await expect.poll(() => outer.scrollTop).toBe(outer.scrollHeight - outer.clientHeight);
  } finally {
    await mouse('mouseReleased', x, y);
  }
  expect(names()).toEqual(initialItems);
  expect(query.status().textContent).toMatch(/cancel/i);
});

it('starts scrolling when a resize brings a new edge under a stationary pointer', async () => {
  const { outer, inner } = await renderScrollableRequests();
  outer.style.height = 'auto';
  inner.style.height = 'auto';
  const x = await pressHandle(query.button('Move Alpha'));
  const y = inner.getBoundingClientRect().top + 188;
  try {
    await mouse('mouseMoved', x, y);
    inner.style.height = '192px';
    await expect.poll(() => inner.scrollTop).toBe(inner.scrollHeight - inner.clientHeight);
  } finally {
    await mouse('mouseReleased', x, y);
  }
  expect(names().at(-1)).toBe('Alpha');
});

it('keeps the grabbed row under the pointer when the collection scrolls itself', async () => {
  const { outer, inner } = await renderScrollableRequests();
  outer.style.height = 'auto';
  inner.style.height = 'auto';
  const body = query.row('Alpha').parentElement;
  if (!body) {
    throw new Error('Expected a table body');
  }
  Object.assign(body.style, { display: 'block', overflow: 'auto', height: '192px' });
  const handle = query.button('Move Alpha');
  const x = await pressHandle(handle);
  const y = body.getBoundingClientRect().bottom - 4;
  try {
    await mouse('mouseMoved', x, y);
    await expect.poll(() => body.scrollTop).toBe(body.scrollHeight - body.clientHeight);
    await expect.poll(() => query.row('Hotel').getAttribute('data-drop-position')).toBe('after');
    expect(query.row('Alpha').getBoundingClientRect().bottom).toBeCloseTo(body.getBoundingClientRect().bottom, 0);
  } finally {
    await mouse('mouseReleased', x, y);
  }
  expect(names().at(-1)).toBe('Alpha');
});
