import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { OPEN_GRACE_PERIOD } from '../../../primitives/drawer/constants';
import { Drawer } from '..';

beforeEach(async () => {
  await page.viewport(375, 667);
});

afterEach(() => {
  cleanup();
});

describe('drawer swipe to dismiss in WebKit', () => {
  it('slides the sheet out rather than cutting it on a fast swipe down', async () => {
    const clock = { t: 0 };
    render(
      <Drawer.Root
        defaultOpen
        _now={() => clock.t}
      >
        <Drawer.Popup>
          <Drawer.Title>Settings</Drawer.Title>
        </Drawer.Popup>
      </Drawer.Root>,
    );
    await settle();
    clock.t += OPEN_GRACE_PERIOD + 50;

    const title = screen.getByText('Settings');
    pointer(title, 'pointerdown', 300);
    for (const y of [340, 380, 420]) {
      clock.t += 16;
      pointer(title, 'pointermove', y);
    }
    pointer(title, 'pointerup', 420);
    await new Promise(requestAnimationFrame);

    const exit = document
      .getAnimations()
      .find(animation => animation instanceof CSSTransition && animation.transitionProperty === 'translate');
    expect(Number(exit?.effect?.getTiming().duration)).toBeGreaterThanOrEqual(150);
  });
});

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
