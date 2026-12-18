import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { OPEN_GRACE_PERIOD } from '../../../primitives/drawer/constants';
import { Drawer } from '..';

const KEYBOARD = 336;

class FakeViewport extends EventTarget {
  width = window.innerWidth;
  height = window.innerHeight;
  offsetTop = 0;
  offsetLeft = 0;
  scale = 1;
}

let viewport: FakeViewport;

beforeEach(async () => {
  await page.viewport(375, 667);
  viewport = new FakeViewport();
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window, 'visualViewport');
  document.documentElement.style.removeProperty('--_cl-keyboard-inset');
  document.documentElement.style.removeProperty('--_cl-keyboard-offset');
});

describe('drawer with the on-screen keyboard in WebKit', () => {
  it.each([0, 150])('keeps the title and the actions reachable in the visible band (pan %ipx)', async pan => {
    render(<Sheet spacer={500} />);
    await settle();

    await keyboard({ open: true, pan });

    expectReachable();
  });

  it('keeps the title and the actions reachable when the content grows with the keyboard up', async () => {
    const { rerender } = render(<Sheet spacer={0} />);
    await settle();
    await keyboard({ open: true, pan: 150 });

    rerender(<Sheet spacer={400} />);
    await settle();

    expectReachable();
  });

  it('scrolls the focused field above the keyboard once it opens', async () => {
    render(<Sheet spacer={500} />);
    await settle();
    const field = screen.getByRole('textbox', { name: 'New' });
    field.focus({ preventScroll: true });

    await keyboard({ open: true });

    await expect.poll(() => field.getBoundingClientRect().bottom).toBeLessThanOrEqual(band().bottom);
    expect(field.getBoundingClientRect().top).toBeGreaterThanOrEqual(band().top);
  });

  it.each([
    [320, 568, 280],
    [375, 667, KEYBOARD],
    [390, 844, 336],
    [844, 390, 190],
  ])('keeps the field visible as the keyboard rises at %i × %i', async (width, height, keyboardHeight) => {
    await page.viewport(width, height);
    viewport.width = width;
    viewport.height = height;
    render(<Sheet spacer={500} />);
    await settle();
    const field = screen.getByRole('textbox', { name: 'New' });
    field.focus({ preventScroll: true });

    for (let step = 0; step <= 6; step++) {
      viewport.height = height - 84 - ((keyboardHeight - 84) * step) / 6;
      viewport.dispatchEvent(new Event('resize'));
      viewport.dispatchEvent(new Event('scroll'));
      await new Promise(requestAnimationFrame);
      const rect = field.getBoundingClientRect();
      expect(rect.bottom).toBeLessThanOrEqual(band().bottom);
      expect(rect.top).toBeGreaterThanOrEqual(band().top);
    }
  });

  it('lifts a field above the keyboard while the sheet rests at a lower snap point', async () => {
    render(
      <Sheet
        spacer={500}
        snapPoints={[0.5, 1]}
        defaultActiveSnapPoint={0}
      />,
    );
    await settle();
    const field = screen.getByRole('textbox', { name: 'Current' });
    expect(field.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
    field.focus({ preventScroll: true });

    await keyboard({ open: true });

    await expect.poll(() => field.getBoundingClientRect().bottom).toBeLessThanOrEqual(band().bottom);
    expect(field.getBoundingClientRect().top).toBeGreaterThanOrEqual(band().top);
  });

  it('returns the sheet to its snap point when the keyboard closes', async () => {
    render(
      <Sheet
        spacer={500}
        snapPoints={[0.5, 1]}
        defaultActiveSnapPoint={0}
      />,
    );
    await settle();
    const popup = document.querySelector('.cl-drawer-popup');
    const resting = popup?.getBoundingClientRect().top;

    await keyboard({ open: true });
    await expect.poll(() => popup?.getBoundingClientRect().top).toBeLessThan(resting ?? 0);

    await keyboard({ open: false });
    await expect.poll(() => popup?.getBoundingClientRect().top).toBe(resting);
  });

  it('scrolls the content rather than moving the sheet on an upward drag with the keyboard up at a lower snap point', async () => {
    render(
      <Sheet
        spacer={500}
        snapPoints={[0.5, 1]}
        defaultActiveSnapPoint={0}
      />,
    );
    await settle();
    await keyboard({ open: true });
    const popup = document.querySelector('.cl-drawer-popup');
    const resting = popup?.getBoundingClientRect().top;
    await new Promise(resolve => setTimeout(resolve, OPEN_GRACE_PERIOD));

    const field = screen.getByRole('textbox', { name: 'New' });
    pointer(field, 'pointerdown', 400);
    pointer(field, 'pointermove', 350);
    pointer(field, 'pointermove', 300);
    await settle();

    expect(popup).not.toHaveAttribute('data-swiping');
    expect(popup?.getBoundingClientRect().top).toBe(resting);
    pointer(field, 'pointerup', 300);
  });

  it('returns to its snap point when the keyboard closes after a slow drag with the keyboard up', async () => {
    const clock = { t: 0 };
    render(
      <Sheet
        spacer={0}
        snapPoints={[0.5, 1]}
        defaultActiveSnapPoint={0}
        _now={() => clock.t}
      />,
    );
    await settle();
    const popup = document.querySelector('.cl-drawer-popup');
    const resting = popup?.getBoundingClientRect().top;
    await keyboard({ open: true });
    clock.t += OPEN_GRACE_PERIOD + 50;

    const title = screen.getByText('Change password');
    pointer(title, 'pointerdown', 200);
    clock.t += 200;
    pointer(title, 'pointermove', 215);
    clock.t += 200;
    pointer(title, 'pointermove', 230);
    pointer(title, 'pointerup', 230);
    await settle();
    await keyboard({ open: false });

    await expect.poll(() => popup?.getBoundingClientRect().top).toBe(resting);
  });

  it('ignores a keyboard inset another overlay publishes when repositionInputs is off', async () => {
    render(
      <Sheet
        spacer={0}
        snapPoints={[0.5, 1]}
        defaultActiveSnapPoint={0}
        repositionInputs={false}
      />,
    );
    await settle();
    const popup = document.querySelector('.cl-drawer-popup');
    const viewportElement = document.querySelector('.cl-drawer-viewport');
    const top = popup?.getBoundingClientRect().top;
    const padding = popup ? getComputedStyle(popup).paddingBottom : '';

    document.documentElement.style.setProperty('--_cl-keyboard-inset', `${KEYBOARD}px`);
    document.documentElement.style.setProperty('--_cl-keyboard-offset', '100px');
    await settle();

    expect(popup?.getBoundingClientRect().top).toBe(top);
    expect(popup ? getComputedStyle(popup).paddingBottom : '').toBe(padding);
    expect(viewportElement ? getComputedStyle(viewportElement).paddingTop : '').toBe('0px');
  });

  it('leaves the sheet alone when a pinch zoom shrinks the visible band', async () => {
    render(<Sheet spacer={0} />);
    await settle();

    viewport.scale = 2;
    await keyboard({ open: true });

    expect(getComputedStyle(document.documentElement).getPropertyValue('--_cl-keyboard-inset')).toBe('0px');
  });

  it('leaves the sheet to the browser when repositionInputs is off', async () => {
    render(
      <Sheet
        spacer={0}
        repositionInputs={false}
      />,
    );
    await settle();

    await keyboard({ open: true });

    expect(getComputedStyle(document.documentElement).getPropertyValue('--_cl-keyboard-inset')).toBe('');
  });
});

function Sheet({
  spacer,
  ...rootProps
}: { spacer: number } & Omit<React.ComponentProps<typeof Drawer.Root>, 'children'>) {
  return (
    <Drawer.Root
      defaultOpen
      {...rootProps}
    >
      <Drawer.Popup>
        <Drawer.Title>Change password</Drawer.Title>
        <input aria-label='Current' />
        <div style={{ height: spacer, flexShrink: 0 }} />
        <input aria-label='New' />
        <button type='submit'>Save</button>
      </Drawer.Popup>
    </Drawer.Root>
  );
}

async function keyboard({ open, pan = 0 }: { open: boolean; pan?: number }) {
  viewport.height = window.innerHeight - (open ? KEYBOARD : 0);
  viewport.offsetTop = pan;
  viewport.dispatchEvent(new Event('resize'));
  viewport.dispatchEvent(new Event('scroll'));
  await settle();
}

function pointer(target: Element, type: 'pointerdown' | 'pointermove' | 'pointerup', y: number) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      clientX: 100,
      clientY: y,
    }),
  );
}

async function settle() {
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
  await Promise.all(document.getAnimations().map(animation => animation.finished));
}

function band() {
  return { top: viewport.offsetTop, bottom: viewport.offsetTop + viewport.height };
}

function expectReachable() {
  const popup = document.querySelector('.cl-drawer-popup');
  expect(popup).toBeInstanceOf(HTMLElement);
  if (!(popup instanceof HTMLElement)) {
    return;
  }
  popup.scrollTop = 0;
  expect(screen.getByText('Change password').getBoundingClientRect().top).toBeGreaterThanOrEqual(band().top);
  popup.scrollTop = popup.scrollHeight;
  expect(screen.getByRole('button', { name: 'Save' }).getBoundingClientRect().bottom).toBeLessThanOrEqual(
    band().bottom,
  );
}
