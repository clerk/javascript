import { cleanup, render, screen } from '@testing-library/react';
import type {} from '@vitest/browser-playwright';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cdp, userEvent } from 'vitest/browser';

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

const names = () => screen.getAllByRole('rowheader').map(cell => cell.textContent);
const preview = () => document.querySelector('[data-drag-preview]');

function mouse(type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number) {
  return cdp().send('Input.dispatchMouseEvent', {
    type,
    x,
    y,
    button: 'left',
    buttons: type === 'mouseReleased' ? 0 : 1,
    clickCount: 1,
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
  render(<Requests onAction={onAction} />);
  const handle = screen.getByRole('button', { name: 'Move Alpha' });
  const source = screen.getByRole('row', { name: 'Alpha' });
  const bravo = screen.getByRole('row', { name: 'Bravo' }).getBoundingClientRect();
  const destination = screen.getByRole('row', { name: 'Charlie' });
  const charlie = destination.getBoundingClientRect();
  const body = screen.getByRole('grid').querySelector('tbody');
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
    await userEvent.keyboard('{Escape}');
    await expect.poll(preview).toBeNull();
  } finally {
    await mouse('mouseReleased', x, charlie.bottom - 4);
  }

  expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
  expect(body?.style.getPropertyValue('--cl-drop-height')).toBe('');
  expect(body?.style.getPropertyValue('--cl-drop-offset')).toBe('');
  expect(destination.hasAttribute('data-drop-position')).toBe(false);
  expect(source.hasAttribute('data-dragging')).toBe(false);
  expect(document.activeElement).toBe(handle);
  expect(onAction).not.toHaveBeenCalled();
});

it('gathers a split selection into a full-height gap before dropping', async () => {
  const initialItems = ['Alpha', 'Bravo', 'Charlie', 'Delta'];
  render(
    <Requests
      initialItems={initialItems}
      defaultSelection={['Alpha', 'Charlie']}
      onAction={vi.fn()}
    />,
  );
  const table = screen.getByRole('grid');
  table.style.borderSpacing = '0';
  const body = table.querySelector('tbody');
  const alpha = screen.getByRole('row', { name: 'Alpha' });
  const bravo = screen.getByRole('row', { name: 'Bravo' });
  const charlie = screen.getByRole('row', { name: 'Charlie' });
  const delta = screen.getByRole('row', { name: 'Delta' });
  alpha.style.height = '40px';
  const first = alpha.getBoundingClientRect();
  const gapHeight = first.height + charlie.getBoundingClientRect().height;
  const y = delta.getBoundingClientRect().top + 3;

  const x = await pressHandle(screen.getByRole('button', { name: 'Move Charlie' }));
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
  render(<Requests onAction={onAction} />);
  const table = screen.getByRole('grid');
  table.style.setProperty('--cl-layout-duration', '150ms');
  const handle = screen.getByRole('button', { name: 'Move Alpha' });
  const { left, width, top, height } = handle.getBoundingClientRect();
  const x = left + width / 2;
  const y = screen.getByRole('row', { name: 'Charlie' }).getBoundingClientRect().bottom - 4;
  const drag = async (end: 'touchCancel' | 'touchEnd') => {
    await cdp().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: top + height / 2 }] });
    try {
      await cdp().send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      await expect.poll(() => preview()?.textContent).toContain('Alpha');
    } finally {
      await cdp().send('Input.dispatchTouchEvent', { type: end, touchPoints: [] });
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
  render(<Requests onAction={vi.fn()} />);
  const handle = screen.getByRole('button', { name: 'Move Alpha' });
  const first = handle.getBoundingClientRect().top;
  const last = screen.getByRole('button', { name: 'Move Charlie' }).getBoundingClientRect().top;
  handle.focus();
  await userEvent.keyboard('{Enter}{End}');
  expect(handle.getBoundingClientRect().top).toBeCloseTo(last, 0);
  expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
  await userEvent.keyboard('{Escape}');
  expect(handle.getBoundingClientRect().top).toBe(first);
  expect(document.activeElement).toBe(handle);
  await userEvent.keyboard('{Enter}{End}{Enter}');
  expect(names()).toEqual(['Bravo', 'Charlie', 'Alpha']);
  expect(handle.getBoundingClientRect().top).toBe(last);
  expect(document.activeElement).toBe(handle);
});

it('animates a keyboard move and settles from the current position on an early drop', async () => {
  render(<Requests onAction={vi.fn()} />);
  const table = screen.getByRole('grid');
  const duration = 60_000;
  table.style.setProperty('--cl-layout-duration', `${duration}ms`);
  table.style.setProperty('--cl-layout-easing', 'linear');
  const alpha = screen.getByRole('row', { name: 'Alpha' });
  const bravo = screen.getByRole('row', { name: 'Bravo' });
  const first = alpha.getBoundingClientRect().top;
  const second = bravo.getBoundingClientRect().top;
  const quarter = (second - first) / 4;
  screen.getByRole('button', { name: 'Move Alpha' }).focus();

  await userEvent.keyboard('{Enter}{ArrowDown}');
  for (const animation of table.getAnimations({ subtree: true })) {
    animation.pause();
    animation.currentTime = duration / 4;
  }
  expect(alpha.getBoundingClientRect().top).toBeCloseTo(first + quarter, 0);
  expect(bravo.getBoundingClientRect().top).toBeCloseTo(second - quarter, 0);

  await userEvent.keyboard('{Enter}');
  expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  expect(alpha.getBoundingClientRect().top).toBeCloseTo(first + quarter, 0);
  expect(bravo.getBoundingClientRect().top).toBeCloseTo(second - quarter, 0);

  for (const animation of table.getAnimations({ subtree: true })) {
    animation.finish();
  }
  expect(alpha.getBoundingClientRect().top).toBeCloseTo(second, 0);
  expect(bravo.getBoundingClientRect().top).toBeCloseTo(first, 0);
});

it('scrolls to both edges and reveals the focused row after dropping a group over the header', async () => {
  const selection = ['Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'];
  const initialItems = ['Alpha', 'Bravo', ...selection];
  render(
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
  const handle = screen.getByRole('button', { name: 'Move Alpha' });
  const viewport = screen.getByTestId('viewport');
  const { top, bottom } = viewport.getBoundingClientRect();
  const hotel = screen.getByRole('row', { name: 'Hotel' });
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

  const header = screen.getByRole('columnheader', { name: 'Move' });
  const first = screen.getByRole('row', { name: 'Bravo' });
  expect(header.getBoundingClientRect().bottom).toBeLessThan(top);
  const groupHandle = screen.getByRole('button', { name: 'Move Hotel' });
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
  expect(document.activeElement).toBe(groupHandle);
  expect(hotel.getBoundingClientRect().top).toBeGreaterThanOrEqual(top);
  expect(hotel.getBoundingClientRect().bottom).toBeLessThanOrEqual(bottom);
});

it('drops above or below the midpoint of a row and consumes the click after a drag', async () => {
  const onAction = vi.fn();
  render(<Requests onAction={onAction} />);
  const handle = screen.getByRole('button', { name: 'Move Alpha' });
  const destination = screen.getByRole('rowheader', { name: 'Charlie' });
  const { height } = destination.getBoundingClientRect();

  await userEvent.dragAndDrop(handle, destination, { targetPosition: { x: 5, y: 3 } });
  expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  await userEvent.dragAndDrop(handle, destination, { targetPosition: { x: 5, y: height - 3 } });
  expect(names()).toEqual(['Bravo', 'Charlie', 'Alpha']);
  expect(onAction).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(handle);
  expect(screen.getByRole('button', { name: 'Move Alpha' })).toBe(handle);
});

it('drops at a precise position with two clicks without triggering the destination row', async () => {
  const onAction = vi.fn();
  render(<Requests onAction={onAction} />);

  await userEvent.click(screen.getByRole('button', { name: 'Move Alpha' }));
  await userEvent.click(screen.getByRole('rowheader', { name: 'Charlie' }), { position: { x: 5, y: 3 } });

  expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  expect(onAction).not.toHaveBeenCalled();
});

it('allows dragging and clicking next to disabled rows at the ends without activating them', async () => {
  const onAction = vi.fn();
  render(
    <Requests
      disabled={['Alpha', 'Charlie']}
      onAction={onAction}
    />,
  );
  const handle = screen.getByRole('button', { name: 'Move Bravo' });
  const alpha = screen.getByRole('rowheader', { name: 'Alpha' });
  const charlie = screen.getByRole('rowheader', { name: 'Charlie' });

  await userEvent.dragAndDrop(handle, alpha, { targetPosition: { x: 5, y: 3 } });
  expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  await userEvent.click(handle);
  const { left, bottom } = charlie.getBoundingClientRect();
  await mouse('mousePressed', left + 5, bottom - 3);
  await mouse('mouseReleased', left + 5, bottom - 3);
  expect(names()).toEqual(['Alpha', 'Charlie', 'Bravo']);
  expect(onAction).not.toHaveBeenCalled();
});

it('cancels a drag that ends outside its collection', async () => {
  const onAction = vi.fn();
  render(
    <>
      <Requests onAction={onAction} />
      <button type='button'>Outside</button>
    </>,
  );

  await userEvent.dragAndDrop(screen.getByRole('button', { name: 'Move Alpha' }), screen.getByText('Outside'));
  expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
  expect(screen.getByRole('status').textContent).toMatch(/cancel/i);
  expect(onAction).not.toHaveBeenCalled();
});
