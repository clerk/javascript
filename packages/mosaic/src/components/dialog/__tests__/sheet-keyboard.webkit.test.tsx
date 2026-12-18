import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { dispatch, nextFrame, query, render, sleep } from '../../../__tests__/testing';
import { OPEN_GRACE_PERIOD } from '../../../primitives/drawer/constants';
import { Card } from '../../card';
import { Drawer } from '../../drawer';
import { Dialog } from '..';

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
});

describe('touch dismissal of compact dialogs', () => {
  it.each(['dialog', 'drawer', 'snap drawer'])('resists upward pulls and settles back on the %s', async kind => {
    await render(
      kind === 'dialog' ? (
        <Sheet spacer={0} />
      ) : (
        <Drawer.Root
          defaultOpen
          snapPoints={kind === 'snap drawer' ? [1] : undefined}
        >
          <Drawer.Popup>
            <Drawer.Title>Change password</Drawer.Title>
          </Drawer.Popup>
        </Drawer.Root>
      ),
    );
    await settle();
    await new Promise(resolve => setTimeout(resolve, OPEN_GRACE_PERIOD));
    const popup = query.dialog();
    const title = query.text('Change password');
    const top = popup.getBoundingClientRect().top;
    const touch = { pointerId: 1, pointerType: 'touch', isPrimary: true, clientY: top + 30 };

    await dispatch.pointerDown(title, touch);
    await dispatch.pointerMove(title, { ...touch, clientY: touch.clientY - 120 });
    await expect.poll(() => top - popup.getBoundingClientRect().top).toBeCloseTo(20, 0);
    expect(getComputedStyle(popup).transitionDuration).toBe('0s');
    await dispatch.pointerMove(title, { ...touch, clientY: touch.clientY - 480 });
    await nextFrame();
    const bounds = popup.getBoundingClientRect();
    expect(top - bounds.top).toBeGreaterThan(20);
    expect(top - bounds.top).toBeLessThanOrEqual(24);
    expect(bounds.bottom).toBeGreaterThanOrEqual(window.innerHeight);
    await dispatch.pointerUp(title, { ...touch, clientY: touch.clientY - 480 });
    await settle();
    expect(popup.getBoundingClientRect().top).toBeCloseTo(top, 0);
  });

  it('tracks the finger, returns on cancellation and closes on release', async () => {
    await render(<Sheet spacer={0} />);
    await settle();
    await new Promise(resolve => setTimeout(resolve, OPEN_GRACE_PERIOD));
    const popup = query.dialog();
    const title = query.text('Change password');
    const top = popup.getBoundingClientRect().top;
    const touch = { pointerId: 1, pointerType: 'touch', isPrimary: true, clientY: top + 30 };

    await dispatch.pointerDown(title, touch);
    await dispatch.pointerMove(title, { ...touch, clientY: touch.clientY + 100 });
    await nextFrame();
    expect(popup.getBoundingClientRect().top).toBeCloseTo(top + 100, 0);
    await dispatch.pointerCancel(title, touch);
    await settle();
    expect(popup.getBoundingClientRect().top).toBeCloseTo(top, 0);

    await dispatch.pointerDown(title, touch);
    await dispatch.pointerMove(title, { ...touch, clientY: touch.clientY + 100 });
    await dispatch.pointerUp(title, { ...touch, clientY: touch.clientY + 100 });
    await expect.poll(() => query.dialog.maybe()).toBeNull();
  });

  it.each(['field', 'scrolled content', 'protected', 'alert', 'center', 'desktop', 'veto'])(
    'keeps the dialog open for %s',
    async mode => {
      if (mode === 'desktop') {
        await page.viewport(900, 800);
      }
      const role = mode === 'alert' ? 'alertdialog' : 'dialog';
      const options =
        role === 'alertdialog' ? ({ role } as const) : { shouldCloseOnInteractOutside: mode !== 'protected' };
      await render(
        <Dialog.Root
          {...options}
          defaultOpen
          open={mode === 'veto' ? true : undefined}
        >
          <Dialog.Popup compactPlacement={mode === 'center' ? 'center' : 'sheet'}>
            <Card.Root>
              <Card.Header>
                <Card.Title>Edit profile</Card.Title>
                <Card.Description>Update your name</Card.Description>
              </Card.Header>
              <input aria-label='Name' />
              {mode === 'scrolled content' && <div style={{ height: 1200 }} />}
            </Card.Root>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      await settle();
      await new Promise(resolve => setTimeout(resolve, OPEN_GRACE_PERIOD));
      const popup = query[role]();
      if (mode === 'scrolled content') {
        popup.scrollTop = 80;
        expect(popup.scrollTop).toBeGreaterThan(0);
      }
      const target = mode === 'field' ? query.textbox() : query.text('Edit profile');
      const top = popup.getBoundingClientRect().top;
      const touch = { pointerId: 1, pointerType: 'touch', isPrimary: true, clientY: 200 };
      await dispatch.pointerDown(target, touch);
      await dispatch.pointerMove(target, { ...touch, clientY: 400 });
      await nextFrame();
      expect(popup.getBoundingClientRect().top).toBeCloseTo(top + (mode === 'veto' ? 200 : 0), 0);
      await dispatch.pointerUp(target, { ...touch, clientY: 400 });
      await settle();
      expect(query[role]().getBoundingClientRect().top).toBeCloseTo(top, 0);
    },
  );
});

describe('sheet with the on-screen keyboard in WebKit', () => {
  it.each([0, 150])('keeps the title and the actions reachable in the visible band (pan %ipx)', async pan => {
    await render(<Sheet spacer={500} />);
    await settle();

    await keyboard({ open: true, pan });

    expectReachable();
  });

  it('keeps the title and the actions reachable when the content grows with the keyboard up', async () => {
    const { rerender } = await render(<Sheet spacer={0} />);
    await settle();
    await keyboard({ open: true, pan: 150 });

    await rerender(<Sheet spacer={400} />);
    await settle();

    expectReachable();
  });

  it('scrolls the focused field above the keyboard once it opens', async () => {
    await render(<Sheet spacer={500} />);
    await settle();
    const field = query.textbox('New');
    field.focus({ preventScroll: true });

    await keyboard({ open: true });

    await expect.poll(() => field.getBoundingClientRect().bottom).toBeLessThanOrEqual(band().bottom);
    expect(field.getBoundingClientRect().top).toBeGreaterThanOrEqual(band().top);
  });

  it('keeps the active field visible while the keyboard rises and pans', async () => {
    await render(<Sheet spacer={500} />);
    await settle();
    const field = query.textbox('New');
    field.focus({ preventScroll: true });

    for (let step = 1; step <= 4; step++) {
      viewport.height = window.innerHeight - (KEYBOARD * step) / 4;
      viewport.offsetTop = step * 30;
      viewport.dispatchEvent(new Event('resize'));
      viewport.dispatchEvent(new Event('scroll'));
      await nextFrame();

      const rect = field.getBoundingClientRect();
      expect(field).toHaveFocus();
      expect(rect.top).toBeGreaterThanOrEqual(band().top);
      expect(rect.bottom).toBeLessThanOrEqual(band().bottom);
    }
  });

  it('leaves the sheet alone when a pinch zoom shrinks the visible band', async () => {
    await render(<Sheet spacer={0} />);
    await settle();

    viewport.scale = 2;
    await keyboard({ open: true });

    expect(getComputedStyle(document.documentElement).getPropertyValue('--_cl-keyboard-inset')).toBe('0px');
  });
});

function Sheet({ spacer }: { spacer: number }) {
  return (
    <Dialog.Root defaultOpen>
      <Dialog.Popup>
        <Card.Root>
          <Card.Header>
            <Card.Title>Change password</Card.Title>
          </Card.Header>
          <input aria-label='Current' />
          <div style={{ height: spacer }} />
          <input aria-label='New' />
          <button type='submit'>Save</button>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

async function keyboard({ open, pan = 0 }: { open: boolean; pan?: number }) {
  viewport.height = window.innerHeight - (open ? KEYBOARD : 0);
  viewport.offsetTop = pan;
  viewport.dispatchEvent(new Event('resize'));
  viewport.dispatchEvent(new Event('scroll'));
  await settle();
}

async function settle() {
  await sleep();
  await Promise.all(document.getAnimations().map(animation => animation.finished));
}

function band() {
  return { top: viewport.offsetTop, bottom: viewport.offsetTop + viewport.height };
}

function expectReachable() {
  const popup = document.querySelector('.cl-dialog-popup');
  expect(popup).toBeInstanceOf(HTMLElement);
  if (!(popup instanceof HTMLElement)) {
    return;
  }
  popup.scrollTop = 0;
  expect(query.text('Change password').getBoundingClientRect().top).toBeGreaterThanOrEqual(band().top);
  popup.scrollTop = popup.scrollHeight;
  expect(query.button('Save').getBoundingClientRect().bottom).toBeLessThanOrEqual(band().bottom);
}
