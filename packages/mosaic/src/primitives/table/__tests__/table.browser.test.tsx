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
}: {
  onAction: () => void;
  initialItems?: string[];
}) {
  const [items, setItems] = useState(initialItems);

  return (
    <Table.Root aria-label='Requests'>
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
          <Table.Row onClick={onAction}>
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

it('lets a new touch pick up the same row immediately after a canceled drag', async () => {
  await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  try {
    const onAction = vi.fn();
    render(<Requests onAction={onAction} />);
    const table = screen.getByRole('grid');
    table.style.setProperty('--cl-layout-duration', '150ms');
    const handle = screen.getByRole('button', { name: 'Move Alpha' });
    const { left, width, top, height } = handle.getBoundingClientRect();
    const x = left + width / 2;
    const y = screen.getByRole('row', { name: 'Charlie' }).getBoundingClientRect().bottom - 4;
    const drag = async () => {
      await cdp().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: top + height / 2 }] });
      await cdp().send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      await expect.poll(() => preview()?.textContent).toContain('Alpha');
    };

    await drag();
    await cdp().send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await expect.poll(preview).toBeNull();
    expect(document.elementFromPoint(x, top + height / 2)).toBe(handle);
    await drag();
    await cdp().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(names).toEqual(['Bravo', 'Charlie', 'Alpha']);
    expect(onAction).not.toHaveBeenCalled();
  } finally {
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false });
  }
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

it('scrolls to an offscreen destination while the pointer stays at the bottom edge', async () => {
  const initialItems = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'];
  render(
    <div
      data-testid='viewport'
      style={{ height: 110, overflow: 'auto' }}
    >
      <Requests
        initialItems={initialItems}
        onAction={vi.fn()}
      />
    </div>,
  );
  const handle = screen.getByRole('button', { name: 'Move Alpha' });
  const bottom = screen.getByTestId('viewport').getBoundingClientRect().bottom;
  const destination = screen.getByRole('row', { name: 'Hotel' });
  expect(destination.getBoundingClientRect().top).toBeGreaterThan(bottom);

  const x = await pressHandle(handle);
  try {
    await mouse('mouseMoved', x, bottom - 6);
    await expect.poll(() => destination.getAttribute('data-drop-position')).toBe('after');
  } finally {
    await mouse('mouseReleased', x, bottom - 6);
  }

  await expect.poll(preview).toBeNull();
  expect(names()).toEqual([...initialItems.slice(1), 'Alpha']);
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
