import { cleanup, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { click, dispatch, press, query, render, waitFor } from '../../../__tests__/testing';
import { Dialog } from '../../dialog/index';
import { Select } from '../../select/index';
import { axe } from '../../test-utils/axe';
import { safeCapture } from '../../utils/dom';
import { OPEN_GRACE_PERIOD } from '../constants';
import { DrawerCssVars } from '../css-vars';
import { getSnapPointSwipeMovement } from '../helpers';
import { Drawer } from '../index';

// happy-dom does not implement pointer capture; the engine's safeCapture already
// try/catches, but stub so nothing throws and the calls are observable.
beforeAll(() => {
  HTMLElement.prototype.setPointerCapture ??= vi.fn();
  HTMLElement.prototype.releasePointerCapture ??= vi.fn();
});

afterEach(() => {
  cleanup();
  window.getSelection()?.removeAllRanges();
});

// Injectable clock (the `_now` test seam) so drag velocity is deterministic.
const clock = { t: 0 };
beforeEach(() => {
  clock.t = 0;
});

function DrawerFixture(props: Partial<React.ComponentProps<typeof Drawer.Root>> = {}) {
  return (
    <Drawer.Root
      {...props}
      _now={() => clock.t}
    >
      <Drawer.Trigger data-testid='trigger'>Open drawer</Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop data-testid='backdrop' />
        <Drawer.Viewport data-testid='viewport'>
          <Drawer.Popup>
            <Drawer.Handle data-testid='handle' />
            <Drawer.Title>Drawer Title</Drawer.Title>
            <Drawer.Description>Some drawer description</Drawer.Description>
            <div data-testid='scrollable'>scrollable content</div>
            <button
              type='button'
              data-drawer-no-drag
              data-testid='nodrag'
            >
              No drag
            </button>
            <select
              data-testid='native-select'
              aria-label='Native select'
            >
              <option>a</option>
            </select>
            <input
              data-testid='field'
              aria-label='Field'
            />
            <p>Drawer body content</p>
            <Drawer.Close>Close</Drawer.Close>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

// A drawer whose popup hosts form controls that the drag gate must not hijack.
function ControlsFixture(props: Partial<React.ComponentProps<typeof Drawer.Root>> = {}) {
  return (
    <Drawer.Root
      {...props}
      _now={() => clock.t}
    >
      <Drawer.Portal>
        <Drawer.Backdrop data-testid='backdrop' />
        <Drawer.Viewport>
          <Drawer.Popup>
            <Drawer.Title>Controls</Drawer.Title>
            <input
              type='range'
              data-testid='range'
              aria-label='Range'
            />
            <div
              role='slider'
              tabIndex={0}
              data-testid='slider'
              aria-label='Slider'
              aria-valuenow={50}
            />
            <input
              type='text'
              data-testid='text-input'
              aria-label='Text input'
              defaultValue='Selectable text'
            />
            <textarea
              data-testid='textarea'
              aria-label='Text area'
              defaultValue='Selectable text'
            />
            <div
              contentEditable
              suppressContentEditableWarning
              data-testid='editable'
            >
              Editable text
            </div>
            <span data-testid='plain-text'>Plain selectable text</span>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

// A drawer whose popup is wrapped in a scrollable ancestor (inside the viewport).
function AncestorScrollFixture(props: Partial<React.ComponentProps<typeof Drawer.Root>> = {}) {
  return (
    <Drawer.Root
      {...props}
      _now={() => clock.t}
    >
      <Drawer.Portal>
        <Drawer.Viewport>
          <div data-testid='scroll-ancestor'>
            <Drawer.Popup>
              <Drawer.Title>Ancestor</Drawer.Title>
              <span data-testid='ancestor-item'>content</span>
            </Drawer.Popup>
          </div>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

// A drawer hosting a (non-drawer) Dialog, which must not be counted as nested.
function DrawerWithDialog() {
  return (
    <Drawer.Root
      defaultOpen
      _now={() => clock.t}
    >
      <Drawer.Portal>
        <Drawer.Viewport>
          <Drawer.Popup>
            <Drawer.Title>Drawer with dialog</Drawer.Title>
            <Dialog.Root>
              <Dialog.Trigger>Open dialog</Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Viewport>
                  <Dialog.Popup>
                    <Dialog.Title>Inner dialog</Dialog.Title>
                    <Dialog.Close>Close dialog</Dialog.Close>
                  </Dialog.Popup>
                </Dialog.Viewport>
              </Dialog.Portal>
            </Dialog.Root>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** Selects the first ~5 characters of an element's text via the window selection. */
function selectText(el: HTMLElement) {
  const selection = window.getSelection();
  const node = el.firstChild;
  if (!selection || !node) {
    return;
  }
  const range = document.createRange();
  range.setStart(node, 0);
  range.setEnd(node, Math.min(5, (node.textContent ?? '').length));
  selection.removeAllRanges();
  selection.addRange(range);
}

// ---------------------------------------------------------------------------
// Drag harness
// ---------------------------------------------------------------------------

function stubHeight(el: HTMLElement, height: number) {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ height } as DOMRect);
}

function makeScrollable(
  el: HTMLElement,
  {
    scrollHeight,
    clientHeight,
    scrollTop,
    overflowY = 'auto',
  }: { scrollHeight: number; clientHeight: number; scrollTop: number; overflowY?: string },
) {
  Object.defineProperty(el, 'scrollHeight', { value: scrollHeight, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: clientHeight, configurable: true });
  el.style.overflowY = overflowY;
  el.scrollTop = scrollTop;
}

interface DragOptions {
  steps?: number;
  /** Advance the clock past the open-grace window before pressing (default true). */
  settle?: boolean;
}

async function drag(
  el: HTMLElement,
  from: number,
  to: number,
  ms: number,
  { steps = 4, settle = true }: DragOptions = {},
) {
  if (settle) {
    clock.t += OPEN_GRACE_PERIOD + 50;
  }
  await dispatch.pointerDown(el, { pointerId: 1, clientY: from, button: 0, isPrimary: true, pointerType: 'touch' });
  for (let i = 1; i <= steps; i++) {
    clock.t += ms / steps;
    await dispatch.pointerMove(el, { pointerId: 1, clientY: from + ((to - from) * i) / steps });
  }
  await dispatch.pointerUp(el, { pointerId: 1, clientY: to });
}

const swipeY = (el: HTMLElement) => el.style.getPropertyValue(DrawerCssVars.swipeY);
const swipeProgress = (el: HTMLElement) => el.style.getPropertyValue(DrawerCssVars.swipeProgress);

describe('Drawer', () => {
  describe('open/close + parts', () => {
    it('opens on trigger click', async () => {
      await render(<DrawerFixture />);

      const trigger = query.button('Open drawer');
      await click(trigger);

      expect(trigger).toHaveAttribute('data-open', '');
      expect(query.dialog()).toBeInTheDocument();
    });

    it('closes on Escape', async () => {
      await render(<DrawerFixture defaultOpen />);

      await press.Escape();

      expect(screen.getByTestId('trigger')).toHaveAttribute('data-closed', '');
    });

    it('closes via Close button', async () => {
      await render(<DrawerFixture defaultOpen />);

      await click(query.button('Close'));

      expect(screen.getByTestId('trigger')).toHaveAttribute('data-closed', '');
    });

    it('calls onOpenChange when toggled', async () => {
      const onOpenChange = vi.fn();
      await render(<DrawerFixture onOpenChange={onOpenChange} />);

      await click(query.button('Open drawer'));

      expect(onOpenChange).toHaveBeenCalledWith(true);
    });

    it('respects controlled open prop', async () => {
      await render(<DrawerFixture open />);
      expect(query.dialog()).toBeInTheDocument();
    });

    it('does not open when controlled open is false', async () => {
      await render(<DrawerFixture open={false} />);

      await click(query.button('Open drawer'));

      expect(query.dialog.maybe()).toBeNull();
    });

    it('does not render content when closed', async () => {
      await render(<DrawerFixture />);
      expect(query.text.maybe('Drawer body content')).toBeNull();
      expect(screen.queryByTestId('backdrop')).not.toBeInTheDocument();
      expect(screen.queryByTestId('viewport')).not.toBeInTheDocument();
    });
  });

  describe('final focus', () => {
    // A close driven from outside — a controlled `open` flipping — never passes through
    // floating-ui's own emit, so the function is consulted when focus is restored instead.
    it('returns focus where the finalFocus function points, on a controlled close', async () => {
      function Controlled() {
        const [open, setOpen] = React.useState(true);
        const target = React.useRef<HTMLButtonElement>(null);
        return (
          <>
            <button
              ref={target}
              data-testid='target'
            >
              Landing
            </button>
            <button
              data-testid='outside-close'
              onClick={() => setOpen(false)}
            >
              Close from outside
            </button>
            <Drawer.Root
              open={open}
              onOpenChange={setOpen}
            >
              <Drawer.Portal>
                <Drawer.Viewport>
                  <Drawer.Popup finalFocus={() => target.current}>
                    <Drawer.Title>Sheet</Drawer.Title>
                    <button
                      data-testid='inside-close'
                      onClick={() => setOpen(false)}
                    >
                      Choose
                    </button>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </>
        );
      }
      await render(<Controlled />);
      await click(screen.getByTestId('inside-close'));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      await waitFor(() => expect(screen.getByTestId('target')).toHaveFocus());
    });
  });

  describe('dismiss behavior', () => {
    it('outside press closes a modal drawer', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );

      // FloatingOverlay covers the page; press the viewport background.
      await click(document.body);

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('does not close on outside press when dismissible is false', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          dismissible={false}
          onOpenChange={onOpenChange}
        />,
      );

      await click(document.body);
      await press.Escape();

      expect(onOpenChange).not.toHaveBeenCalled();
      expect(query.dialog()).toBeInTheDocument();
    });
  });

  describe('detached handle', () => {
    function DetachedFixture(
      handle: ReturnType<typeof Drawer.createDrawerHandle>,
      props: Partial<React.ComponentProps<typeof Drawer.Root>> = {},
    ) {
      return (
        <>
          <Drawer.Trigger
            handle={handle}
            data-testid='ext-trigger'
          >
            Open external
          </Drawer.Trigger>
          <Drawer.Root
            handle={handle}
            _now={() => clock.t}
            {...props}
          >
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup>
                  <Drawer.Title>External Drawer</Drawer.Title>
                  <Drawer.Close>Close</Drawer.Close>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.Root>
        </>
      );
    }

    it('a trigger outside Root opens the drawer via a shared handle', async () => {
      const handle = Drawer.createDrawerHandle();
      await render(DetachedFixture(handle));

      expect(query.dialog.maybe()).toBeNull();

      await click(screen.getByTestId('ext-trigger'));

      expect(query.dialog()).toBeInTheDocument();
      expect(handle.isOpen).toBe(true);
      expect(screen.getByTestId('ext-trigger')).toHaveAttribute('data-open', '');
    });

    it('handle.close() closes the drawer and updates the trigger', async () => {
      const handle = Drawer.createDrawerHandle();
      await render(DetachedFixture(handle));

      await click(screen.getByTestId('ext-trigger'));
      await click(query.button('Close'));

      expect(handle.isOpen).toBe(false);
      expect(screen.getByTestId('ext-trigger')).toHaveAttribute('data-closed', '');
    });

    it('fires onOpenChange for handle-driven transitions', async () => {
      const onOpenChange = vi.fn();
      const handle = Drawer.createDrawerHandle();
      await render(DetachedFixture(handle, { onOpenChange }));

      await click(screen.getByTestId('ext-trigger'));
      expect(onOpenChange).toHaveBeenLastCalledWith(true);

      await click(query.button('Close'));
      expect(onOpenChange).toHaveBeenLastCalledWith(false);
    });

    it('honors defaultOpen when a handle is provided', async () => {
      const handle = Drawer.createDrawerHandle();
      await render(DetachedFixture(handle, { defaultOpen: true }));

      expect(query.dialog()).toBeInTheDocument();
      expect(handle.isOpen).toBe(true);
    });

    it('honors a controlled open prop when a handle is provided', async () => {
      const handle = Drawer.createDrawerHandle();
      const { rerender } = await render(DetachedFixture(handle, { open: false }));
      expect(query.dialog.maybe()).toBeNull();

      await rerender(DetachedFixture(handle, { open: true }));
      expect(query.dialog()).toBeInTheDocument();
      expect(handle.isOpen).toBe(true);
    });

    it('adopts an imperative open requested before the root mounts', async () => {
      const handle = Drawer.createDrawerHandle();
      handle.open(); // called before render/connect
      await render(DetachedFixture(handle));

      expect(query.dialog()).toBeInTheDocument();
      expect(handle.isOpen).toBe(true);
    });
  });

  describe('ARIA + lifecycle', () => {
    it('describes the drawer only while the custom description is present', async () => {
      const drawer = (described: boolean) => (
        <Drawer.Root defaultOpen>
          <Drawer.Popup>
            <Drawer.Title>Settings</Drawer.Title>
            {described && <Drawer.Description render={props => <span {...props} />}>Choose a theme</Drawer.Description>}
          </Drawer.Popup>
        </Drawer.Root>
      );

      const { rerender } = await render(drawer(false));
      const popup = query.dialog('Settings');
      expect(popup).not.toHaveAccessibleDescription();

      await rerender(drawer(true));
      expect(popup).toHaveAccessibleDescription('Choose a theme');

      await rerender(drawer(false));
      expect(popup).not.toHaveAccessibleDescription();
      expect(popup).toHaveAccessibleName('Settings');
    });

    it('preserves explicit references to content outside the drawer', async () => {
      await render(
        <>
          <h2 id='title'>Settings</h2>
          <p id='help'>Choose a theme</p>
          <Drawer.Root defaultOpen>
            <Drawer.Popup
              aria-labelledby='title'
              aria-describedby='help'
            >
              <Drawer.Title>Appearance</Drawer.Title>
            </Drawer.Popup>
          </Drawer.Root>
        </>,
      );

      expect(query.dialog('Settings')).toHaveAccessibleDescription('Choose a theme');
    });

    it('popup has role=dialog with aria-labelledby/describedby', async () => {
      await render(<DrawerFixture defaultOpen />);

      const popup = query.dialog();
      const title = query.text('Drawer Title');
      const desc = query.text('Some drawer description');

      expect(popup).toHaveAttribute('aria-labelledby', title.getAttribute('id'));
      expect(popup).toHaveAttribute('aria-describedby', desc.getAttribute('id'));
    });

    it('applies data-open on popup, backdrop and viewport when open', async () => {
      await render(<DrawerFixture />);

      await click(query.button('Open drawer'));

      expect(query.dialog()).toHaveAttribute('data-open', '');
      expect(screen.getByTestId('backdrop')).toHaveAttribute('data-open', '');
      expect(screen.getByTestId('viewport')).toHaveAttribute('data-open', '');
    });
  });

  describe('focus management', () => {
    it('does not move focus to an inner field by default (autoFocus=false)', async () => {
      await render(<DrawerFixture />);

      await click(query.button('Open drawer'));

      const dialog = query.dialog();
      expect(screen.getByTestId('field')).not.toHaveFocus();
      expect(dialog.contains(document.activeElement)).toBe(true);
    });

    it('returns focus to the trigger on close', async () => {
      await render(<DrawerFixture />);

      const trigger = query.button('Open drawer');
      await click(trigger);
      await press.Escape();

      expect(trigger).toHaveFocus();
    });
  });

  describe('drag to dismiss (no snap points)', () => {
    it('drag past the close threshold closes', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);

      await drag(popup, 0, 120, 200); // 120 > 400 * 0.25

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('a small slow drag resets and stays open', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);

      await drag(popup, 0, 40, 300); // 40 < 100, slow

      expect(swipeY(popup)).toBe('0px');
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(query.dialog()).toBeInTheDocument();
    });

    it('a fast downward flick closes regardless of distance', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);

      await drag(popup, 0, 60, 20); // 60px in 20ms => 3px/ms > 0.4

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it.each([4, 8, 16])('recognizes the same flick in %i samples', async steps => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);

      await drag(popup, 0, 40, 64, { steps });

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('cancels a downward flick when the finger reverses within one frame', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);
      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 80 });
      clock.t += 8;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 110 });
      clock.t += 4;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 105 });
      await dispatch.pointerUp(popup, { pointerId: 1, clientY: 105 });

      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it('returns to rest when the system cancels a drag past the close threshold', async () => {
      await render(<DrawerFixture defaultOpen />);
      const popup = query.dialog();
      stubHeight(popup, 400);
      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 100 });
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 250 });
      await dispatch.pointerCancel(popup, { pointerId: 1, clientY: 250 });

      expect(query.dialog()).not.toHaveAttribute('data-swiping');
      expect(swipeY(popup)).toBe('0px');
      expect(swipeProgress(popup)).toBe('0');
    });

    it('restores the scrim as the finger crosses back above the starting point', async () => {
      await render(<DrawerFixture defaultOpen />);
      const popup = query.dialog();
      stubHeight(popup, 400);
      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 100 });
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 190 });
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 95 });

      expect(swipeProgress(screen.getByTestId('backdrop'))).toBe('0');
      expect(parseFloat(swipeY(popup))).toBeLessThan(0);
    });

    it('a fast upward flick after dragging down stays open', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 0, button: 0, pointerType: 'touch' });
      clock.t += 200;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 80 }); // dragged down, below the 100px threshold
      clock.t += 10;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 50 }); // fast flick back up (still net-downward)
      await dispatch.pointerUp(popup, { pointerId: 1, clientY: 50 });

      // The release velocity is upward, so it must not read as a downward flick-to-dismiss.
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(swipeY(popup)).toBe('0px');
    });

    it('does not drag at all when dismissible is false and no snap points', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          dismissible={false}
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);

      await drag(popup, 0, 200, 200);

      expect(swipeY(popup)).toBe('');
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
    });

    it('mirrors the swipe vars onto the backdrop, which cannot inherit them from the popup', async () => {
      await render(<DrawerFixture defaultOpen />);
      const popup = query.dialog();
      stubHeight(popup, 400);
      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 0, button: 0, isPrimary: true, pointerType: 'touch' });
      clock.t += 50;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 100 });

      const backdrop = screen.getByTestId('backdrop');
      expect(swipeProgress(backdrop)).toBe(swipeProgress(popup));
      expect(swipeY(backdrop)).toBe('100px');

      await dispatch.pointerUp(popup, { pointerId: 1, clientY: 100 });
    });

    // A press on a control inside the sheet is not a drag: nothing that keys on `data-swiping` — the
    // grip's held colour, the transition freeze — should react until the sheet actually moves.
    it('marks swiping only once a move commits to dragging the sheet', async () => {
      await render(<DrawerFixture defaultOpen />);
      const popup = query.dialog();
      stubHeight(popup, 400);
      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 100, button: 0, pointerType: 'touch' });
      expect(popup).not.toHaveAttribute('data-swiping');
      clock.t += 30;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 140 });
      expect(popup).toHaveAttribute('data-swiping');
      await dispatch.pointerUp(popup, { pointerId: 1, clientY: 140 });
      expect(popup).not.toHaveAttribute('data-swiping');
    });

    it('updates the swipe-progress var and swiping attribute during a drag', async () => {
      await render(<DrawerFixture defaultOpen />);
      const popup = query.dialog();
      stubHeight(popup, 400);

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 0, button: 0, pointerType: 'touch' });
      clock.t += 50;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 50 });

      expect(popup).toHaveAttribute('data-swiping', '');
      expect(swipeProgress(popup)).toBe('0.125'); // 50 / 400

      await dispatch.pointerUp(popup, { pointerId: 1, clientY: 50 });
      expect(popup).not.toHaveAttribute('data-swiping');
    });

    it('rubber-bands an upward drag at rest when nothing under the finger can scroll', async () => {
      await render(<DrawerFixture defaultOpen />);
      const popup = query.dialog();
      stubHeight(popup, 400);

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 300, button: 0, pointerType: 'touch' });
      clock.t += 30;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 100 }); // up 200px, never dragged down

      expect(parseFloat(swipeY(popup))).toBeLessThan(0);
      expect(popup).toHaveAttribute('data-swiping');

      await dispatch.pointerUp(popup, { pointerId: 1, clientY: 100 });
      expect(swipeY(popup)).toBe('0px');
    });

    // The styled sheet bleeds below the screen, so its viewport measures taller than it shows; that
    // is not inner content, and must not swallow the upward drag.
    it('rubber-bands upward at rest even when the viewport above the sheet overflows', async () => {
      await render(<DrawerFixture defaultOpen />);
      const popup = query.dialog();
      stubHeight(popup, 400);
      makeScrollable(screen.getByTestId('viewport'), { scrollHeight: 940, clientHeight: 844, scrollTop: 0 });

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 300, button: 0, pointerType: 'touch' });
      clock.t += 30;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 100 });

      expect(parseFloat(swipeY(popup))).toBeLessThan(0);

      await dispatch.pointerUp(popup, { pointerId: 1, clientY: 100 });
    });

    // A clipped box with a fixed height overflows the same way a scroller does and scrolls not at
    // all; it is not inner content.
    it('rubber-bands upward at rest over a box that overflows but cannot scroll', async () => {
      await render(<DrawerFixture defaultOpen />);
      const popup = query.dialog();
      stubHeight(popup, 400);
      const box = screen.getByTestId('scrollable');
      makeScrollable(box, { scrollHeight: 500, clientHeight: 100, scrollTop: 0, overflowY: 'clip' });

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(box, { pointerId: 1, clientY: 300, button: 0, pointerType: 'touch' });
      clock.t += 30;
      await dispatch.pointerMove(box, { pointerId: 1, clientY: 100 });

      expect(parseFloat(swipeY(popup))).toBeLessThan(0);

      await dispatch.pointerUp(box, { pointerId: 1, clientY: 100 });
    });

    it('lets inner content scroll on an upward drag at rest when it has room to', async () => {
      await render(<DrawerFixture defaultOpen />);
      const popup = query.dialog();
      stubHeight(popup, 400);
      const list = screen.getByTestId('scrollable');
      makeScrollable(list, { scrollHeight: 500, clientHeight: 100, scrollTop: 0 });

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(list, { pointerId: 1, clientY: 300, button: 0, pointerType: 'touch' });
      clock.t += 30;
      await dispatch.pointerMove(list, { pointerId: 1, clientY: 100 });

      expect(swipeY(popup)).toBe('');

      await dispatch.pointerUp(list, { pointerId: 1, clientY: 100 });
    });

    // Pointer capture is asked for, not guaranteed. A release the popup never receives used to leave
    // the engine armed: the sheet held its drag offset and `data-swiping`, and the next open started
    // that way too, until a fresh press on the sheet released it.
    it('ends the gesture on a release that reaches only the window', async () => {
      await render(<DrawerFixture defaultOpen />);
      const popup = query.dialog();
      stubHeight(popup, 400);

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 300, button: 0, pointerType: 'mouse' });
      clock.t += 30;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 100 });
      expect(popup).toHaveAttribute('data-swiping');

      await dispatch.pointerUp(window, { pointerId: 1, clientY: 100 });

      expect(popup).not.toHaveAttribute('data-swiping');
      expect(swipeY(popup)).toBe('0px');
    });

    // A dismiss leaves the swipe offset in place for the exit; the next open must not inherit it,
    // or `shouldDrag` short-circuits past the inner-scroll check and drags a list that should scroll.
    it('starts the next open at rest after a swipe dismiss', async () => {
      const onOpenChange = vi.fn();
      await render(<DrawerFixture onOpenChange={onOpenChange} />);
      await click(screen.getByTestId('trigger'));
      stubHeight(query.dialog(), 400);
      await drag(query.dialog(), 0, 200, 200);
      expect(onOpenChange).toHaveBeenLastCalledWith(false);
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());

      await click(screen.getByTestId('trigger'));
      const popup = query.dialog();
      stubHeight(popup, 400);
      const list = screen.getByTestId('scrollable');
      makeScrollable(list, { scrollHeight: 500, clientHeight: 100, scrollTop: 50 });

      await drag(list, 0, 120, 60);

      expect(swipeY(popup)).toBe('');
      expect(popup).toBeInTheDocument();
    });

    it('does not carry a lost gesture into the next open', async () => {
      await render(<DrawerFixture />);
      await click(screen.getByTestId('trigger'));
      const popup = query.dialog();
      stubHeight(popup, 400);

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 300, button: 0, pointerType: 'mouse' });
      clock.t += 30;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 100 });
      // No release at all; close from the keyboard instead.
      await press.Escape();
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());

      await click(screen.getByTestId('trigger'));
      expect(query.dialog()).not.toHaveAttribute('data-swiping');
    });

    it('rubber-bands upward over-drag without ever moving the sheet downward', async () => {
      await render(<DrawerFixture defaultOpen />);
      const popup = query.dialog();
      stubHeight(popup, 400);

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 100, button: 0, pointerType: 'touch' });
      clock.t += 30;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 150 }); // commit (down)
      clock.t += 30;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 97 }); // up 3px past start

      expect(parseFloat(swipeY(popup))).toBeLessThanOrEqual(0);

      await dispatch.pointerUp(popup, { pointerId: 1, clientY: 97 });
    });

    it('removes the iOS touchend fallback listener on release (no leak per gesture)', async () => {
      // iOS registers a `touchend` fallback on pointerdown (it may not dispatch
      // pointerup after a scroll-cancelled gesture). A normal release must remove
      // it so listeners can't pile up on `window` across gestures.
      const hadPlatform = Object.getOwnPropertyDescriptor(navigator, 'platform');
      Object.defineProperty(navigator, 'platform', { value: 'iPhone', configurable: true });
      const add = vi.spyOn(window, 'addEventListener');
      const remove = vi.spyOn(window, 'removeEventListener');
      try {
        await render(<DrawerFixture defaultOpen />);
        const popup = query.dialog();
        stubHeight(popup, 400);

        clock.t += OPEN_GRACE_PERIOD + 50;
        await dispatch.pointerDown(popup, { pointerId: 1, clientY: 0, button: 0, pointerType: 'touch' });
        await dispatch.pointerUp(popup, { pointerId: 1, clientY: 0 });

        const added = add.mock.calls.filter(c => c[0] === 'touchend').length;
        const removed = remove.mock.calls.filter(c => c[0] === 'touchend').length;
        expect(added).toBeGreaterThan(0);
        expect(removed).toBe(added);
      } finally {
        if (hadPlatform) {
          Object.defineProperty(navigator, 'platform', hadPlatform);
        } else {
          Reflect.deleteProperty(navigator, 'platform');
        }
      }
    });
  });

  describe('shouldDrag gate', () => {
    it('does not drag (or close) when dragging scrolled inner content', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const list = screen.getByTestId('scrollable');
      makeScrollable(list, { scrollHeight: 500, clientHeight: 100, scrollTop: 50 });

      await drag(list, 0, 120, 60); // fast enough to flick, but scrollTop !== 0

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(query.dialog()).toBeInTheDocument();
    });

    it('does not drag from a [data-drawer-no-drag] subtree', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      stubHeight(query.dialog(), 400);

      await drag(screen.getByTestId('nodrag'), 0, 200, 60);

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
    });

    it('does not drag from a <select>', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      stubHeight(query.dialog(), 400);

      await drag(screen.getByTestId('native-select'), 0, 200, 60);

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
    });

    it('suppresses drag during the open grace window', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);

      // settle:false => press immediately after open, within the grace window.
      await drag(popup, 0, 200, 200, { settle: false });

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(swipeY(popup)).toBe('');
    });

    it('allows a downward drag at the top of scrollable inner content', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);
      const list = screen.getByTestId('scrollable');
      makeScrollable(list, { scrollHeight: 500, clientHeight: 100, scrollTop: 0 });

      await drag(list, 0, 120, 200); // scrollTop === 0 => the sheet drags

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('drags to dismiss when there is no scroll container', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);

      await drag(query.text('Drawer body content'), 0, 120, 200);

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    // Nothing above the sheet is inner content: the walk ends at the sheet in either direction, so
    // a scrolled box the sheet happens to sit in never takes the gesture from it.
    it('drags when a scrollable ancestor of the popup is scrolled', async () => {
      const onOpenChange = vi.fn();
      await render(
        <AncestorScrollFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);
      makeScrollable(screen.getByTestId('scroll-ancestor'), { scrollHeight: 500, clientHeight: 100, scrollTop: 60 });

      await drag(screen.getByTestId('ancestor-item'), 0, 120, 200);

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    // A portalled sheet's ancestors above the viewport are the page itself; the walk used to reach a
    // scrolled `<html>` and read it as inner content, so a drawer over a scrolled page could not be
    // dragged at all unless the sheet happened to scroll.
    it('drags when the page behind the sheet is scrolled', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);
      makeScrollable(document.documentElement, { scrollHeight: 3000, clientHeight: 800, scrollTop: 900 });

      try {
        await drag(popup, 0, 120, 200);
      } finally {
        delete (document.documentElement as unknown as Record<string, unknown>).scrollHeight;
        delete (document.documentElement as unknown as Record<string, unknown>).clientHeight;
        document.documentElement.scrollTop = 0;
      }

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('ignores cross-axis (horizontal) jitter during a vertical drag', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientX: 0, clientY: 0, button: 0, pointerType: 'touch' });
      const steps = 4;
      for (let i = 1; i <= steps; i++) {
        clock.t += 200 / steps;
        await dispatch.pointerMove(popup, { pointerId: 1, clientX: i % 2 ? 4 : -4, clientY: (120 * i) / steps });
      }
      await dispatch.pointerUp(popup, { pointerId: 1, clientX: 4, clientY: 120 });

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('does not drag from a native range input', async () => {
      const onOpenChange = vi.fn();
      await render(
        <ControlsFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();

      await drag(screen.getByTestId('range'), 0, 200, 200);

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(swipeY(popup)).toBe('');
    });

    it('does not drag from a role=slider thumb', async () => {
      const onOpenChange = vi.fn();
      await render(
        <ControlsFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();

      await drag(screen.getByTestId('slider'), 0, 200, 200);

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(swipeY(popup)).toBe('');
    });

    it('does not drag while an input has an active text selection', async () => {
      const onOpenChange = vi.fn();
      await render(
        <ControlsFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      const input = screen.getByTestId<HTMLInputElement>('text-input');
      input.focus();
      input.setSelectionRange(0, 5);

      await drag(popup, 0, 200, 200);

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(swipeY(popup)).toBe('');
    });

    it('does not drag while a textarea has an active text selection', async () => {
      const onOpenChange = vi.fn();
      await render(
        <ControlsFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      const textarea = screen.getByTestId<HTMLTextAreaElement>('textarea');
      textarea.focus();
      textarea.setSelectionRange(0, 5);

      await drag(popup, 0, 200, 200);

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(swipeY(popup)).toBe('');
    });

    it('does not drag while a contenteditable has an active selection', async () => {
      const onOpenChange = vi.fn();
      await render(
        <ControlsFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      selectText(screen.getByTestId('editable'));

      await drag(popup, 0, 200, 200);

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(swipeY(popup)).toBe('');
    });

    it('does not drag while regular DOM text is selected', async () => {
      const onOpenChange = vi.fn();
      await render(
        <ControlsFixture
          defaultOpen
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      selectText(screen.getByTestId('plain-text'));

      await drag(popup, 0, 200, 200);

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(swipeY(popup)).toBe('');
    });
  });

  describe('handleOnly', () => {
    it('drags from the handle but not from the body', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          handleOnly
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      stubHeight(popup, 400);

      // Body press: must not drag.
      await drag(query.text('Drawer body content'), 0, 200, 200);
      expect(onOpenChange).not.toHaveBeenCalledWith(false);

      // Handle press: drags and closes.
      stubHeight(popup, 400);
      await drag(screen.getByTestId('handle'), 0, 200, 200);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  describe('snap points', () => {
    // snapPoints [0.5, 1] @ 800px viewport => offset(0) = 400, offset(1) = 0.
    const SNAP_POINTS = [0.5, 1];
    const snapOffset = (el: HTMLElement) => el.style.getPropertyValue(DrawerCssVars.snapOffset);

    beforeEach(() => {
      Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true, writable: true });
    });

    it('keeps the same snap fraction after rotation', async () => {
      await render(
        <DrawerFixture
          defaultOpen
          snapPoints={SNAP_POINTS}
          defaultActiveSnapPoint={0}
        />,
      );
      const popup = query.dialog();
      expect(snapOffset(popup)).toBe('400px');

      Object.defineProperty(window, 'innerHeight', { value: 360, configurable: true });
      await dispatch.resize(window);

      expect(snapOffset(popup)).toBe('180px');
    });

    it('rests at the last (most open) snap point by default', async () => {
      await render(
        <DrawerFixture
          defaultOpen
          snapPoints={SNAP_POINTS}
        />,
      );
      const popup = query.dialog();
      expect(snapOffset(popup)).toBe('0px');
      expect(popup).toHaveAttribute('data-snap', '1');
      expect(popup).toHaveAttribute('data-expanded', '');
    });

    it('rests fully open when snapPoints shrinks below the active index', async () => {
      const { rerender } = await render(
        <DrawerFixture
          defaultOpen
          snapPoints={[0.25, 0.5, 1]}
        />,
      );
      await rerender(
        <DrawerFixture
          defaultOpen
          snapPoints={SNAP_POINTS}
        />,
      );
      expect(snapOffset(query.dialog())).toBe('0px');
    });

    it('positions at a controlled activeSnapPoint', async () => {
      await render(
        <DrawerFixture
          defaultOpen
          snapPoints={SNAP_POINTS}
          activeSnapPoint={0}
        />,
      );
      const popup = query.dialog();
      expect(snapOffset(popup)).toBe('400px');
      expect(popup).toHaveAttribute('data-snap', '0');
      expect(popup).not.toHaveAttribute('data-expanded');
    });

    it('settles to the closest snap point on a slow release', async () => {
      const onActiveSnapPointChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          snapPoints={SNAP_POINTS}
          defaultActiveSnapPoint={1}
          onActiveSnapPointChange={onActiveSnapPointChange}
        />,
      );
      const popup = query.dialog();

      await drag(popup, 0, 260, 300); // pos 260 is closest to offset(0)=400

      expect(onActiveSnapPointChange).toHaveBeenCalledWith(0);
      expect(snapOffset(popup)).toBe('400px');
      expect(popup).toHaveAttribute('data-snap', '0');
    });

    it('fast upward flick steps to the next-higher snap point', async () => {
      const onActiveSnapPointChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          snapPoints={SNAP_POINTS}
          defaultActiveSnapPoint={0}
          onActiveSnapPointChange={onActiveSnapPointChange}
        />,
      );
      const popup = query.dialog();

      await drag(popup, 200, 0, 20); // fast flick up from snap 0

      expect(onActiveSnapPointChange).toHaveBeenCalledWith(1);
      expect(snapOffset(popup)).toBe('0px');
    });

    it('fast downward flick at the first snap point closes when dismissible', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          snapPoints={SNAP_POINTS}
          defaultActiveSnapPoint={0}
          onOpenChange={onOpenChange}
        />,
      );

      await drag(query.dialog(), 0, 200, 20); // fast flick down from snap 0

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('fast downward flick at the first snap point stays open when not dismissible', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          snapPoints={SNAP_POINTS}
          defaultActiveSnapPoint={0}
          dismissible={false}
          onOpenChange={onOpenChange}
        />,
      );

      await drag(query.dialog(), 0, 200, 20);

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(query.dialog()).toBeInTheDocument();
    });

    it('does not dismiss on an upward drag at the full snap point', async () => {
      const onOpenChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          snapPoints={SNAP_POINTS}
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      const list = screen.getByTestId('scrollable');
      makeScrollable(list, { scrollHeight: 500, clientHeight: 100, scrollTop: 80 });

      await drag(list, 200, 0, 200); // upward swipe at the top (full) snap

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(swipeY(popup)).toBe('');
    });

    it('a fast upward flick after dragging down expands instead of dismissing', async () => {
      const onOpenChange = vi.fn();
      const onActiveSnapPointChange = vi.fn();
      await render(
        <DrawerFixture
          defaultOpen
          snapPoints={SNAP_POINTS}
          defaultActiveSnapPoint={0}
          onOpenChange={onOpenChange}
          onActiveSnapPointChange={onActiveSnapPointChange}
        />,
      );
      const popup = query.dialog();

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(popup, { pointerId: 1, clientY: 0, button: 0, pointerType: 'touch' });
      clock.t += 200;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 100 }); // dragged down toward dismissal
      clock.t += 10;
      await dispatch.pointerMove(popup, { pointerId: 1, clientY: 40 }); // fast flick back up
      await dispatch.pointerUp(popup, { pointerId: 1, clientY: 40 });

      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(onActiveSnapPointChange).toHaveBeenCalledWith(1);
      expect(snapOffset(popup)).toBe('0px');
    });

    it('treats an empty snapPoints array as no snap points', async () => {
      await render(
        <DrawerFixture
          defaultOpen
          snapPoints={[]}
        />,
      );
      const popup = query.dialog();
      expect(popup).not.toHaveAttribute('data-snap');
      expect(snapOffset(popup)).toBe('');
    });

    it('clamps an out-of-range controlled activeSnapPoint', async () => {
      await render(
        <DrawerFixture
          defaultOpen
          snapPoints={SNAP_POINTS}
          activeSnapPoint={5}
        />,
      );
      const popup = query.dialog();
      expect(popup).toHaveAttribute('data-snap', '1'); // clamped to lastIndex, not NaN
      expect(snapOffset(popup)).toBe('0px');
    });
  });

  describe('snap point lifecycle', () => {
    const SNAP_POINTS = [0.5, 1];
    const snapOffset = (el: HTMLElement) => el.style.getPropertyValue(DrawerCssVars.snapOffset);

    beforeEach(() => {
      Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true, writable: true });
    });

    it('returns to the default snap point after closing and reopening', async () => {
      await render(<DrawerFixture snapPoints={SNAP_POINTS} />); // default active = last (1)

      await click(query.button('Open drawer'));
      let popup = query.dialog();
      expect(popup).toHaveAttribute('data-snap', '1');

      await drag(popup, 0, 260, 300); // settle to snap 0 (closest to offset(0) = 400)
      expect(popup).toHaveAttribute('data-snap', '0');

      await press.Escape();
      await click(query.button('Open drawer'));

      popup = query.dialog();
      expect(popup).toHaveAttribute('data-snap', '1'); // reset to the default
      expect(snapOffset(popup)).toBe('0px');
    });

    it('returns to a provided defaultActiveSnapPoint after closing', async () => {
      await render(
        <DrawerFixture
          snapPoints={SNAP_POINTS}
          defaultActiveSnapPoint={0}
        />,
      );

      await click(query.button('Open drawer'));
      let popup = query.dialog();
      expect(popup).toHaveAttribute('data-snap', '0');

      await drag(popup, 400, 0, 300); // move up to snap 1
      expect(popup).toHaveAttribute('data-snap', '1');

      await press.Escape();
      await click(query.button('Open drawer'));

      popup = query.dialog();
      expect(popup).toHaveAttribute('data-snap', '0'); // back to the provided default
    });

    it('does not reset the snap point when a close is canceled', async () => {
      const onOpenChange = vi.fn();
      // Controlled + always open: the close is canceled, so no reset happens.
      await render(
        <DrawerFixture
          open
          snapPoints={SNAP_POINTS}
          defaultActiveSnapPoint={0}
          onOpenChange={onOpenChange}
        />,
      );
      const popup = query.dialog();
      expect(popup).toHaveAttribute('data-snap', '0');

      await drag(popup, 400, 0, 300); // move up to snap 1
      expect(popup).toHaveAttribute('data-snap', '1');

      await press.Escape();

      expect(onOpenChange).toHaveBeenCalledWith(false); // the consumer was asked to close
      expect(popup).toHaveAttribute('data-snap', '1'); // but the snap point was not reset
    });
  });

  describe('getSnapPointSwipeMovement', () => {
    it('returns the raw movement when the drag does not overshoot the open edge', () => {
      expect(getSnapPointSwipeMovement(100, -50)).toBe(-50);
      expect(getSnapPointSwipeMovement(0, 20)).toBe(20);
    });

    it('returns the raw movement at the open edge (nextOffset === 0)', () => {
      expect(getSnapPointSwipeMovement(100, -100)).toBe(-100);
    });

    it('resists only the distance past the open edge', () => {
      expect(getSnapPointSwipeMovement(0, -120)).toBeCloseTo(-20);
      expect(getSnapPointSwipeMovement(100, -220)).toBeCloseTo(-120);
    });
  });

  describe('safeCapture', () => {
    it('no-ops when the pointer-capture method is unavailable', () => {
      const el = document.createElement('div');
      Object.defineProperty(el, 'setPointerCapture', { value: undefined, configurable: true });
      expect(() => safeCapture(el, 1, 'setPointerCapture')).not.toThrow();
    });

    it('swallows a NotFoundError from releasing an uncaptured pointer', () => {
      const el = document.createElement('div');
      Object.defineProperty(el, 'releasePointerCapture', {
        value: () => {
          throw new DOMException('not found', 'NotFoundError');
        },
        configurable: true,
      });
      expect(() => safeCapture(el, 1, 'releasePointerCapture')).not.toThrow();
    });
  });

  describe('virtual keyboard (repositionInputs)', () => {
    class FakeVisualViewport extends EventTarget {
      height = window.innerHeight;
      offsetTop = 0;
      scale = 1;
    }
    const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');

    function setVisualViewport(value: unknown) {
      Object.defineProperty(window, 'visualViewport', { value, configurable: true, writable: true });
    }

    function keyboardInset() {
      return document.documentElement.style.getPropertyValue('--_cl-keyboard-inset');
    }

    afterEach(() => {
      if (original) {
        Object.defineProperty(window, 'visualViewport', original);
      } else {
        Reflect.deleteProperty(window, 'visualViewport');
      }
    });

    it('is inert when visualViewport is unavailable', async () => {
      setVisualViewport(null);
      await render(<DrawerFixture defaultOpen />);

      expect(keyboardInset()).toBe('');
    });

    it('publishes the keyboard inset while open, and stops once closed', async () => {
      setVisualViewport(new FakeVisualViewport());
      const { rerender } = await render(<DrawerFixture open />);

      expect(keyboardInset()).toBe('0px');

      await rerender(<DrawerFixture open={false} />);

      await waitFor(() => expect(keyboardInset()).toBe(''));
    });

    it('focuses a tapped field without the browser reveal pan', async () => {
      setVisualViewport(new FakeVisualViewport());
      await render(<DrawerFixture defaultOpen />);
      const field = screen.getByTestId('field');

      const start = touchOn(field, 'touchstart');
      const end = touchOn(field, 'touchend');

      expect(start.defaultPrevented).toBe(false);
      expect(end.defaultPrevented).toBe(true);
      expect(field).toHaveFocus();
    });

    it('leaves the keyboard to the browser when repositionInputs is off', async () => {
      setVisualViewport(new FakeVisualViewport());
      await render(
        <DrawerFixture
          defaultOpen
          repositionInputs={false}
        />,
      );
      const field = screen.getByTestId('field');

      touchOn(field, 'touchstart');
      const end = touchOn(field, 'touchend');

      expect(keyboardInset()).toBe('');
      expect(end.defaultPrevented).toBe(false);
    });

    function touchOn(target: Element, type: 'touchstart' | 'touchend'): Event {
      const point = { clientX: 10, clientY: 100 };
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        touches: { value: type === 'touchend' ? [] : [point] },
        changedTouches: { value: [point] },
      });
      target.dispatchEvent(event);
      return event;
    }
  });

  describe('nested drawers', () => {
    function NestedFixture() {
      return (
        <Drawer.Root
          defaultOpen
          _now={() => clock.t}
        >
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup>
                <Drawer.Title>Parent drawer</Drawer.Title>
                <Drawer.Root _now={() => clock.t}>
                  <Drawer.Trigger>Open child</Drawer.Trigger>
                  <Drawer.Portal>
                    <Drawer.Viewport>
                      <Drawer.Popup>
                        <Drawer.Title>Child drawer</Drawer.Title>
                        <Drawer.Close>Close child</Drawer.Close>
                      </Drawer.Popup>
                    </Drawer.Viewport>
                  </Drawer.Portal>
                </Drawer.Root>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      );
    }

    it('marks the parent as nested-open and counts open children when a child opens', async () => {
      await render(<NestedFixture />);

      const parentPopup = query.dialog(); // only the parent is open initially
      expect(parentPopup).not.toHaveAttribute('data-nested-drawer-open');

      await click(query.button('Open child'));

      expect(parentPopup).toHaveAttribute('data-nested-drawer-open', '');
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedCount)).toBe('1');

      const childPopup = query.text('Child drawer').closest('[role="dialog"]');
      expect(childPopup).toHaveAttribute('data-nested', '');
      expect(parentPopup).toHaveAttribute('data-open', ''); // parent survives the child opening
    });

    it('clears the parent nested-open state when the child closes', async () => {
      await render(<NestedFixture />);

      const parentPopup = query.dialog();
      await click(query.button('Open child'));
      expect(parentPopup).toHaveAttribute('data-nested-drawer-open', '');

      await click(query.button('Close child'));

      expect(parentPopup).not.toHaveAttribute('data-nested-drawer-open');
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedCount)).toBe('0');
    });

    it('does not count a Dialog opened inside a drawer as a nested drawer', async () => {
      await render(<DrawerWithDialog />);

      const parentPopup = query.dialog();
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedCount)).toBe('0');

      await click(query.button('Open dialog'));

      expect(query.text('Inner dialog')).toBeInTheDocument();
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedCount)).toBe('0');
      expect(parentPopup).not.toHaveAttribute('data-nested-drawer-open');
    });

    function getChildPopup() {
      const childPopup = query.text('Child drawer').closest('[role="dialog"]');
      if (!(childPopup instanceof HTMLElement)) {
        throw new Error('expected the child drawer popup to be an HTMLElement');
      }
      return childPopup;
    }

    it('reports live progress while dragging and settles the parent to full (1) on a dismiss', async () => {
      await render(<NestedFixture />);
      const parentPopup = query.dialog(); // only the parent is open initially
      await click(query.button('Open child'));
      const childPopup = getChildPopup();
      stubHeight(childPopup, 400);

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(childPopup, {
        pointerId: 1,
        clientY: 0,
        button: 0,
        isPrimary: true,
        pointerType: 'touch',
      });
      clock.t += 50;
      await dispatch.pointerMove(childPopup, { pointerId: 1, clientY: 200 }); // 200 / 400 = 0.5

      expect(parentPopup).toHaveAttribute('data-nested-drawer-swiping', '');
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedDragProgress)).toBe('0.5');

      // Fast, past-threshold release = dismiss. The parent settles toward full (1),
      // the same direction the open-count drop takes it, so the styled scale never
      // jumps backward.
      await dispatch.pointerUp(childPopup, { pointerId: 1, clientY: 200 });
      expect(parentPopup).not.toHaveAttribute('data-nested-drawer-swiping');
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedDragProgress)).toBe('1');
      expect(parentPopup).not.toHaveAttribute('data-nested-drawer-open'); // child dismissed
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedCount)).toBe('0');
    });

    it('settles the parent back to the scaled rest (0) when the child stays open on release', async () => {
      await render(<NestedFixture />);
      const parentPopup = query.dialog();
      await click(query.button('Open child'));
      const childPopup = getChildPopup();
      stubHeight(childPopup, 400);

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(childPopup, {
        pointerId: 1,
        clientY: 0,
        button: 0,
        isPrimary: true,
        pointerType: 'touch',
      });
      clock.t += 400; // slow drag => low release velocity
      await dispatch.pointerMove(childPopup, { pointerId: 1, clientY: 40 }); // 40 < 400 * 0.25 threshold
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedDragProgress)).toBe('0.1');

      // Small, slow release = snap back. The child stays open, so the parent
      // returns to its scaled-back rest (0) and remains nested-open.
      await dispatch.pointerUp(childPopup, { pointerId: 1, clientY: 40 });
      expect(parentPopup).not.toHaveAttribute('data-nested-drawer-swiping');
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedDragProgress)).toBe('0');
      expect(parentPopup).toHaveAttribute('data-nested-drawer-open', '');
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedCount)).toBe('1');
    });

    it('resets the parent progress to 0 when the next child opens after a dismiss', async () => {
      await render(<NestedFixture />);
      const parentPopup = query.dialog();
      await click(query.button('Open child'));
      const childPopup = getChildPopup();
      stubHeight(childPopup, 400);

      // Dismiss the first child by dragging it down; progress parks at 1 (full).
      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(childPopup, {
        pointerId: 1,
        clientY: 0,
        button: 0,
        isPrimary: true,
        pointerType: 'touch',
      });
      clock.t += 50;
      await dispatch.pointerMove(childPopup, { pointerId: 1, clientY: 300 });
      await dispatch.pointerUp(childPopup, { pointerId: 1, clientY: 300 });
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedDragProgress)).toBe('1');

      // Opening the next child must re-scale the parent, not leave it parked at 1.
      await click(query.button('Open child'));
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedDragProgress)).toBe('0');
      expect(parentPopup).toHaveAttribute('data-nested-drawer-open', '');
    });

    it('clamps the reported nested progress to the 0..1 range', async () => {
      await render(<NestedFixture />);
      const parentPopup = query.dialog(); // only the parent is open initially
      await click(query.button('Open child'));
      const childPopup = getChildPopup();
      stubHeight(childPopup, 400);

      clock.t += OPEN_GRACE_PERIOD + 50;
      await dispatch.pointerDown(childPopup, {
        pointerId: 1,
        clientY: 0,
        button: 0,
        isPrimary: true,
        pointerType: 'touch',
      });

      clock.t += 20;
      await dispatch.pointerMove(childPopup, { pointerId: 1, clientY: 600 }); // past the sheet height
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedDragProgress)).toBe('1');

      clock.t += 20;
      await dispatch.pointerMove(childPopup, { pointerId: 1, clientY: -100 }); // upward: no dismiss progress
      expect(parentPopup.style.getPropertyValue(DrawerCssVars.nestedDragProgress)).toBe('0');

      await dispatch.pointerUp(childPopup, { pointerId: 1, clientY: -100 });
    });
  });

  describe('nested portals (form controls)', () => {
    function DrawerWithSelect() {
      return (
        <Drawer.Root
          defaultOpen
          _now={() => clock.t}
        >
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup>
                <Drawer.Title>Drawer with select</Drawer.Title>
                <Select.Root>
                  <Select.Trigger>
                    <Select.Value placeholder='Pick' />
                  </Select.Trigger>
                  <Select.Positioner>
                    <Select.Popup>
                      <Select.Item
                        value='a'
                        label='A'
                      >
                        A
                      </Select.Item>
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Root>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      );
    }

    it('opening a Select inside the drawer does not close the drawer', async () => {
      await render(<DrawerWithSelect />);

      await click(query.text('Pick'));
      expect(query.listbox()).toBeInTheDocument();

      await click(query.option('A'));

      expect(query.text('Drawer with select')).toBeInTheDocument();
    });

    it('Escape closes the listbox before the drawer', async () => {
      await render(<DrawerWithSelect />);

      await click(query.text('Pick'));
      expect(query.listbox()).toBeInTheDocument();

      await press.Escape();

      expect(query.listbox.maybe()).toBeNull();
      const trigger = query.combobox();
      expect(trigger).toHaveFocus();
      expect(trigger.closest('[inert], [aria-hidden="true"]')).toBeNull();
      expect(query.dialog('Drawer with select')).toContainElement(trigger);
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations when open', async () => {
      await render(<DrawerFixture defaultOpen />);
      expect(
        await axe(document.body, {
          rules: {
            region: { enabled: false },
            'aria-command-name': { enabled: false },
            'aria-hidden-focus': { enabled: false },
          },
        }),
      ).toHaveNoViolations();
    });
  });
});
