import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Dialog } from '../../dialog';
import { Drawer } from '../../drawer';
import { Select } from '../../select';

const overlays: Array<[string, (open: boolean) => ReactElement]> = [
  [
    'dialog',
    open => (
      <Dialog.Root open={open}>
        <Dialog.Portal>
          <Dialog.Viewport>
            <Dialog.Popup initialFocus={false}>
              <div data-testid='content' />
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    ),
  ],
  [
    'drawer',
    open => (
      <Drawer.Root open={open}>
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup>
              <Drawer.Handle data-testid='handle' />
              <div data-testid='content' />
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    ),
  ],
  [
    'select',
    open => (
      <Select.Root
        open={open}
        defaultValue='a'
      >
        <Select.Trigger ref={placeAwayFromViewportEdge} />
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <div data-testid='content' />
              <Select.Item
                value='a'
                label='A'
              />
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    ),
  ],
];

const appended: Element[] = [];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.getSelection()?.removeAllRanges();
  appended.splice(0).forEach(element => element.remove());
  Reflect.deleteProperty(document.documentElement, 'clientWidth');
  document.documentElement.removeAttribute('style');
  document.body.removeAttribute('style');
});

describe.each(overlays)('%s scroll lock', (_name, renderOverlay) => {
  it('locks the page and keeps the scrollbar gutter, then restores both on close', async () => {
    showScrollbar(15);
    const { rerender } = render(renderOverlay(true));
    await screen.findByTestId('content');

    expect(document.body.style.overflowY).toBe('hidden');
    expect(document.documentElement.style.scrollbarGutter).toBe('stable');

    rerender(renderOverlay(false));

    expect(document.body.style.cssText).toBe('');
    expect(document.documentElement.style.cssText).toBe('');
  });

  it('locks the page without reserving a gutter when the page shows no scrollbar', async () => {
    showScrollbar(0);
    const { rerender } = render(renderOverlay(true));
    await screen.findByTestId('content');

    expect(document.body.style.overflowY).toBe('hidden');
    expect(document.documentElement.style.scrollbarGutter).toBe('');

    rerender(renderOverlay(false));

    expect(document.body.style.cssText).toBe('');
  });

  it('locks <html> instead of <body> when <html> is the element that scrolls', async () => {
    document.documentElement.style.overflowY = 'auto';
    const { rerender } = render(renderOverlay(true));
    await screen.findByTestId('content');

    expect(document.documentElement.style.overflowY).toBe('hidden');
    expect(document.body.style.overflowY).toBe('');

    rerender(renderOverlay(false));

    expect(document.documentElement.style.overflowY).toBe('auto');
  });

  it('leaves a lock another library already holds alone', async () => {
    document.body.style.overflowY = 'hidden';
    const { rerender } = render(renderOverlay(true));
    await screen.findByTestId('content');

    expect(document.documentElement.style.scrollbarGutter).toBe('');

    rerender(renderOverlay(false));

    expect(document.body.style.overflowY).toBe('hidden');
  });
});

describe.each(overlays)('%s touch guard', (_name, renderOverlay) => {
  beforeEach(() => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone');
  });

  it('leaves the page to the browser outside iOS', async () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Linux armv8l');
    render(renderOverlay(true));
    await screen.findByTestId('content');
    const block = appendToPage(document.createElement('div'));

    touch(block, 'touchstart', 100);
    const move = touch(block, 'touchmove', 150);

    expect(move.defaultPrevented).toBe(false);
  });

  it('lets a drag through when it starts on selected text', async () => {
    render(renderOverlay(true));
    await screen.findByTestId('content');
    const block = appendToPage(document.createElement('p'));
    block.textContent = 'Selected text';
    window.getSelection()?.selectAllChildren(block);

    touch(block, 'touchstart', 100);
    const move = touch(block, 'touchmove', 150);

    expect(move.defaultPrevented).toBe(false);
  });

  it('lets a drag through on a focused field with a selected range', async () => {
    render(renderOverlay(true));
    await screen.findByTestId('content');
    const field = appendToPage(document.createElement('input'));
    field.value = 'Selected text';
    field.focus();
    field.setSelectionRange(0, 8);

    touch(field, 'touchstart', 100);
    const move = touch(field, 'touchmove', 150);

    expect(move.defaultPrevented).toBe(false);
  });

  it('cancels a drag that nothing under it can scroll', async () => {
    render(renderOverlay(true));
    await screen.findByTestId('content');
    const block = appendToPage(document.createElement('div'));

    touch(block, 'touchstart', 100);
    const move = touch(block, 'touchmove', 150);

    expect(move.defaultPrevented).toBe(true);
  });

  it('lets a drag through when an ancestor can scroll that way', async () => {
    render(renderOverlay(true));
    await screen.findByTestId('content');
    const block = document.createElement('div');
    appendToPage(scroller(200)).append(block);

    touch(block, 'touchstart', 100);
    const move = touch(block, 'touchmove', 150);

    expect(move.defaultPrevented).toBe(false);
  });

  it('cancels a drag past the end an ancestor has already reached', async () => {
    render(renderOverlay(true));
    await screen.findByTestId('content');
    const block = document.createElement('div');
    appendToPage(scroller(0)).append(block);

    touch(block, 'touchstart', 100);
    const move = touch(block, 'touchmove', 150);

    expect(move.defaultPrevented).toBe(true);
  });

  it('lets a drag through once it turns back toward room an ancestor has', async () => {
    render(renderOverlay(true));
    await screen.findByTestId('content');
    const block = document.createElement('div');
    appendToPage(scroller(0)).append(block);

    touch(block, 'touchstart', 100);
    const past = touch(block, 'touchmove', 150);
    const back = touch(block, 'touchmove', 140);

    expect(past.defaultPrevented).toBe(true);
    expect(back.defaultPrevented).toBe(false);
  });

  it('lets a slider take its own drag', async () => {
    render(renderOverlay(true));
    await screen.findByTestId('content');
    const slider = document.createElement('input');
    slider.type = 'range';
    appendToPage(slider);

    touch(slider, 'touchstart', 100);
    const move = touch(slider, 'touchmove', 150);

    expect(move.defaultPrevented).toBe(false);
  });

  it('lets an element that opts out of panning take its own drag', async () => {
    render(renderOverlay(true));
    await screen.findByTestId('content');
    const surface = document.createElement('div');
    surface.style.touchAction = 'none';
    const block = document.createElement('div');
    appendToPage(surface).append(block);

    touch(block, 'touchstart', 100);
    const move = touch(block, 'touchmove', 150);

    expect(move.defaultPrevented).toBe(false);
  });

  it('lets a pinch through', async () => {
    render(renderOverlay(true));
    await screen.findByTestId('content');
    const block = appendToPage(document.createElement('div'));

    touch(block, 'touchstart', 100, { fingers: 2 });
    const move = touch(block, 'touchmove', 150, { fingers: 2 });

    expect(move.defaultPrevented).toBe(false);
  });

  it('leaves a drag the browser will not let it cancel alone', async () => {
    render(renderOverlay(true));
    await screen.findByTestId('content');
    const block = appendToPage(document.createElement('div'));

    touch(block, 'touchstart', 100);
    const move = touch(block, 'touchmove', 150, { cancelable: false });

    expect(move.defaultPrevented).toBe(false);
  });

  it('keeps guarding until the last of two locks is released', async () => {
    function Both(props: { first: boolean; second: boolean }) {
      return (
        <>
          {renderOverlay(props.first)}
          {renderOverlay(props.second)}
        </>
      );
    }
    const { rerender } = render(
      <Both
        first
        second
      />,
    );
    await screen.findAllByTestId('content');
    const block = appendToPage(document.createElement('div'));

    rerender(
      <Both
        first
        second={false}
      />,
    );
    touch(block, 'touchstart', 100);
    expect(touch(block, 'touchmove', 150).defaultPrevented).toBe(true);

    rerender(
      <Both
        first={false}
        second={false}
      />,
    );
    touch(block, 'touchstart', 100);
    expect(touch(block, 'touchmove', 150).defaultPrevented).toBe(false);
  });
});

describe('drawer touch guard', () => {
  beforeEach(() => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone');
  });

  it("leaves a drag on the handle to the drawer's own gesture", async () => {
    render(overlays[1][1](true));
    const handle = await screen.findByTestId('handle');

    touch(handle, 'touchstart', 100);
    expect(touch(handle, 'touchmove', 150).defaultPrevented).toBe(false);
  });

  it('lets content scroll but blocks a pull past the top from panning the page', async () => {
    render(overlays[1][1](true));
    const content = await screen.findByTestId('content');
    const list = scroller(0);
    content.append(list);

    touch(list, 'touchstart', 100);
    expect(touch(list, 'touchmove', 50).defaultPrevented).toBe(false);
    touch(list, 'touchstart', 100);
    expect(touch(list, 'touchmove', 150).defaultPrevented).toBe(true);
  });

  it('adds no guard when the viewport does not lock scroll', async () => {
    render(
      <Drawer.Root open>
        <Drawer.Portal>
          <Drawer.Viewport lockScroll={false}>
            <Drawer.Popup>
              <div data-testid='content' />
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    await screen.findByTestId('content');
    const block = appendToPage(document.createElement('div'));

    touch(block, 'touchstart', 100);
    const move = touch(block, 'touchmove', 150);

    expect(move.defaultPrevented).toBe(false);
  });
});

describe('select in a dialog', () => {
  it('unlocks the page once the dialog closes', async () => {
    function App(props: { open: boolean }) {
      return (
        <Dialog.Root open={props.open}>
          <Dialog.Portal>
            <Dialog.Viewport>
              <Dialog.Popup initialFocus={false}>{overlays[2][1](props.open)}</Dialog.Popup>
            </Dialog.Viewport>
          </Dialog.Portal>
        </Dialog.Root>
      );
    }
    const { rerender } = render(<App open />);
    await screen.findByTestId('content');

    expect(document.body.style.overflowY).toBe('hidden');

    rerender(<App open={false} />);

    expect(document.body.style.cssText).toBe('');
  });
});

function showScrollbar(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', {
    configurable: true,
    value: window.innerWidth - width,
  });
}

function appendToPage<T extends Element>(element: T): T {
  document.body.append(element);
  appended.push(element);
  return element;
}

function scroller(scrollTop: number): HTMLDivElement {
  const element = document.createElement('div');
  element.style.overflowY = 'auto';
  Object.defineProperties(element, {
    clientHeight: { value: 300 },
    scrollHeight: { value: 900 },
    scrollTop: { value: scrollTop },
  });
  return element;
}

function touch(
  target: Element,
  type: 'touchstart' | 'touchmove',
  y: number,
  { fingers = 1, cancelable = true }: { fingers?: number; cancelable?: boolean } = {},
): Event {
  const point = { clientX: 10, clientY: y };
  const event = new Event(type, { bubbles: true, cancelable });
  Object.defineProperties(event, {
    touches: { value: Array.from({ length: fingers }, () => point) },
    changedTouches: { value: [point] },
  });
  target.dispatchEvent(event);
  return event;
}

function placeAwayFromViewportEdge(trigger: HTMLButtonElement | null): void {
  if (trigger) {
    trigger.getBoundingClientRect = () => new DOMRect(0, 300, 120, 32);
  }
}
