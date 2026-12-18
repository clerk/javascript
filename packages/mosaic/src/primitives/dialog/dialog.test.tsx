import { act, cleanup, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, expectAccessible, focus, press, query, render } from '../../__tests__/testing';
import { Menu } from '../menu';
import { Popover } from '../popover';
import { useRequiredContext } from '../utils/context';
import { DialogContext } from './dialog-context';
import { Dialog } from './index';

afterEach(() => cleanup());

// Headless parts carry no slot identity — that is applied by the styled (mosaic) layer.
// Tests locate the surface-only parts (backdrop, viewport, trigger) via `data-testid` and
// everything else via its accessible role or text.
async function renderDialog(props: Partial<React.ComponentProps<typeof Dialog.Root>> = {}) {
  return render(
    <Dialog.Root {...props}>
      <Dialog.Trigger data-testid='dialog-trigger'>Open dialog</Dialog.Trigger>
      <Dialog.Backdrop data-testid='dialog-backdrop' />
      <Dialog.Viewport data-testid='dialog-viewport'>
        <Dialog.Popup>
          <Dialog.Title>Dialog Title</Dialog.Title>
          <Dialog.Description>Some dialog description</Dialog.Description>
          <p>Dialog body content</p>
          <Dialog.Close>Close</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Viewport>
    </Dialog.Root>,
  );
}

describe('Dialog', () => {
  describe('open/close', () => {
    it('opens on trigger click', async () => {
      await renderDialog();

      const trigger = query.button('Open dialog');
      await click(trigger);

      expect(trigger).toHaveAttribute('data-open', '');
      expect(query.dialog()).toBeInTheDocument();
    });

    it('closes on Escape', async () => {
      await renderDialog({ defaultOpen: true });

      await press.Escape();

      const trigger = query.button('Open dialog');
      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('closes via Close button', async () => {
      await renderDialog({ defaultOpen: true });

      const closeBtn = query.button('Close');
      await click(closeBtn);

      const trigger = query.button('Open dialog');
      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('calls onOpenChange with details naming the trigger', async () => {
      const onOpenChange = vi.fn();
      await renderDialog({ onOpenChange });

      const trigger = query.button('Open dialog');
      await click(trigger);

      expect(onOpenChange).toHaveBeenCalledWith(
        true,
        expect.objectContaining({ trigger, triggerId: expect.any(String) }),
      );
    });

    it('calls onOpenChange with a null trigger on dismissal', async () => {
      const onOpenChange = vi.fn();
      await renderDialog({ defaultOpen: true, onOpenChange });

      await press.Escape();

      expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ trigger: null, triggerId: null }));
    });
  });

  describe('controlled open', () => {
    it('respects controlled open prop', async () => {
      await renderDialog({ open: true });

      expect(query.dialog()).toBeInTheDocument();
    });

    it('does not open when controlled open is false', async () => {
      await renderDialog({ open: false });

      await click(query.button('Open dialog'));

      expect(query.dialog.maybe()).toBeNull();
    });
  });

  describe('ARIA attributes', () => {
    it('tracks the title and description as content changes inside an open dialog', async () => {
      function Content() {
        const [details, setDetails] = React.useState(false);
        return (
          <>
            {details ? <Dialog.Title>Review order</Dialog.Title> : null}
            {details ? <Dialog.Description>Delivery details</Dialog.Description> : null}
            <button
              type='button'
              onClick={() => setDetails(!details)}
            >
              Toggle details
            </button>
          </>
        );
      }

      await render(
        <Dialog.Root defaultOpen>
          <Dialog.Popup aria-label='Order'>
            <Content />
          </Dialog.Popup>
        </Dialog.Root>,
      );
      const popup = query.dialog('Order');
      const toggle = query.button('Toggle details');
      expect(popup).not.toHaveAccessibleDescription();

      await click(toggle);
      expect(popup).toHaveAccessibleName('Review order');
      expect(popup).toHaveAccessibleDescription('Delivery details');

      await click(toggle);
      expect(popup).not.toHaveAccessibleDescription();
      expect(popup).toHaveAccessibleName('Order');
    });

    it('popup has aria-labelledby linked to title', async () => {
      await renderDialog({ defaultOpen: true });

      const title = query.text('Dialog Title');
      const popup = query.dialog();

      expect(title).toHaveAttribute('id');
      expect(popup).toHaveAttribute('aria-labelledby', title.getAttribute('id'));
    });

    it('popup has aria-describedby linked to description', async () => {
      await renderDialog({ defaultOpen: true });

      const desc = query.text('Some dialog description');
      const popup = query.dialog();

      expect(desc).toHaveAttribute('id');
      expect(popup).toHaveAttribute('aria-describedby', desc.getAttribute('id'));
    });

    it('popup has role=dialog', async () => {
      await renderDialog({ defaultOpen: true });

      expect(query.dialog()).toBeInTheDocument();
    });
  });

  describe('animation lifecycle', () => {
    it('backdrop is not rendered when closed', async () => {
      await renderDialog();
      expect(screen.queryByTestId('dialog-backdrop')).not.toBeInTheDocument();
    });

    it('applies data-open on popup when open', async () => {
      await renderDialog();

      await click(query.button('Open dialog'));

      expect(query.dialog()).toHaveAttribute('data-open', '');
    });

    it('applies data-open on backdrop when open', async () => {
      await renderDialog();

      await click(query.button('Open dialog'));

      expect(screen.getByTestId('dialog-backdrop')).toHaveAttribute('data-open', '');
    });

    it('applies data-open on viewport when open', async () => {
      await renderDialog();

      await click(query.button('Open dialog'));

      expect(screen.getByTestId('dialog-viewport')).toHaveAttribute('data-open', '');
    });

    it('viewport is not rendered when closed', async () => {
      await renderDialog();
      expect(screen.queryByTestId('dialog-viewport')).not.toBeInTheDocument();
    });
  });

  describe('content rendering', () => {
    it('renders children content when open', async () => {
      await renderDialog();

      await click(query.button('Open dialog'));

      expect(query.text('Dialog body content')).toBeInTheDocument();
      expect(query.text('Dialog Title')).toBeInTheDocument();
      expect(query.text('Some dialog description')).toBeInTheDocument();
    });

    it('does not render content when closed', async () => {
      await renderDialog();
      expect(query.text.maybe('Dialog body content')).toBeNull();
    });

    it('does not render popup when closed and Portal is omitted', async () => {
      await render(
        <Dialog.Root>
          <Dialog.Trigger>Open</Dialog.Trigger>
          <Dialog.Popup>
            <p>Popup content</p>
          </Dialog.Popup>
        </Dialog.Root>,
      );

      expect(query.dialog.maybe()).toBeNull();
      expect(query.text.maybe('Popup content')).toBeNull();

      await click(query.button('Open'));

      expect(query.dialog()).toBeInTheDocument();
      expect(query.text('Popup content')).toBeInTheDocument();
    });

    it('renders a part into an element passed to `render`', async () => {
      function Title({ children, ...props }: { children?: React.ReactNode }) {
        return <h3 {...props}>{children}</h3>;
      }

      await render(
        <Dialog.Root defaultOpen>
          <Dialog.Popup>
            <Dialog.Title render={<Title />}>Element title</Dialog.Title>
          </Dialog.Popup>
        </Dialog.Root>,
      );

      const title = query.heading('Element title');
      expect(title.tagName).toBe('H3');
      expect(title).toHaveAttribute('id');
    });
  });

  describe('trigger state attributes', () => {
    it('trigger has data-closed when dialog is hidden', async () => {
      await renderDialog();
      const trigger = query.button('Open dialog');
      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('trigger has data-open when dialog is visible', async () => {
      await renderDialog({ defaultOpen: true });
      // When modal is open, the trigger's container gets aria-hidden, so query by test id.
      const trigger = screen.getByTestId('dialog-trigger');
      expect(trigger).toHaveAttribute('data-open', '');
    });
  });

  describe('modal behavior', () => {
    it('keeps Tab and Shift+Tab inside the dialog by default', async () => {
      await renderDialog();
      const trigger = query.button('Open dialog');
      await click(trigger);

      const dialog = query.dialog();
      expect(trigger).toHaveAttribute('aria-controls', dialog.id);
      const close = query.button('Close');
      await focus(close);
      await press.Tab();
      expect(close).toHaveFocus();
      await press.ShiftTab();
      expect(close).toHaveFocus();
      expect(close.closest('[inert], [aria-hidden="true"]')).toBeNull();
    });

    it('non-modal dialog allows background interaction', async () => {
      const onBackgroundClick = vi.fn();
      await render(
        <>
          <button
            type='button'
            onClick={onBackgroundClick}
          >
            Background button
          </button>
          <Dialog.Root modal={false}>
            <Dialog.Trigger>Open dialog</Dialog.Trigger>
            <Dialog.Backdrop />
            <Dialog.Viewport data-testid='dialog-viewport'>
              <Dialog.Popup>
                <Dialog.Title>Dialog Title</Dialog.Title>
                <Dialog.Close>Close</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Viewport>
          </Dialog.Root>
        </>,
      );

      await click(query.button('Open dialog'));

      const viewport = screen.getByTestId('dialog-viewport');
      expect(viewport).toHaveStyle({ pointerEvents: 'auto' });
      expect(viewport.parentElement).toHaveStyle({ pointerEvents: 'none' });

      await click(query.button('Background button'));
      expect(onBackgroundClick).toHaveBeenCalledTimes(1);
    });
  });

  describe('closedBy', () => {
    // The viewport is the element outside the popup that a light dismiss lands on.
    const pressOutside = () => click(screen.getByTestId('dialog-viewport'));

    it('defaults to dismissing on both Escape and outside press', async () => {
      await renderDialog({ defaultOpen: true });

      await pressOutside();
      expect(query.dialog.maybe()).toBeNull();

      await click(query.button('Open dialog'));
      await press.Escape();
      expect(query.dialog.maybe()).toBeNull();
    });

    it('closerequest dismisses on Escape but not outside press', async () => {
      await renderDialog({ defaultOpen: true, closedBy: 'closerequest' });

      await pressOutside();
      expect(query.dialog()).toBeInTheDocument();

      await press.Escape();
      expect(query.dialog.maybe()).toBeNull();
    });

    it('none dismisses on neither', async () => {
      await renderDialog({ defaultOpen: true, closedBy: 'none' });

      await pressOutside();
      await press.Escape();

      expect(query.dialog()).toBeInTheDocument();
    });

    it('leaves the Close button working regardless of closedBy', async () => {
      await renderDialog({ defaultOpen: true, closedBy: 'none' });

      await click(query.button('Close'));

      expect(query.dialog.maybe()).toBeNull();
    });

    it('leaves controlled open authoritative regardless of closedBy', async () => {
      const onOpenChange = vi.fn();
      await renderDialog({ open: true, closedBy: 'none', onOpenChange });

      await pressOutside();
      await press.Escape();

      expect(onOpenChange).not.toHaveBeenCalled();
      expect(query.dialog()).toBeInTheDocument();
    });
  });

  describe('focus management', () => {
    it('moves focus into dialog on open', async () => {
      await renderDialog();

      await click(query.button('Open dialog'));

      const dialog = query.dialog();
      expect(dialog.contains(document.activeElement)).toBe(true);
      expect(dialog).toHaveAccessibleName('Dialog Title');
      expect(dialog).toHaveAccessibleDescription('Some dialog description');
    });

    it('returns focus to trigger on close via Escape', async () => {
      await renderDialog();

      const trigger = query.button('Open dialog');
      await click(trigger);
      await press.Escape();

      expect(trigger).toHaveFocus();
    });

    it('returns focus to trigger on close via Close button', async () => {
      await renderDialog();

      const trigger = query.button('Open dialog');
      await click(trigger);

      await click(query.button('Close'));

      expect(trigger).toHaveFocus();
    });
  });

  describe('detached triggers (createDialogHandle)', () => {
    it('opens a root from a trigger rendered outside it', async () => {
      const handle = Dialog.createDialogHandle();
      await render(
        <>
          <Dialog.Trigger handle={handle}>Open detached</Dialog.Trigger>
          <Dialog.Root handle={handle}>
            <Dialog.Popup>
              <Dialog.Title>Detached</Dialog.Title>
              <Dialog.Close>Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        </>,
      );

      const trigger = query.button('Open detached');
      expect(trigger).toHaveAttribute('data-closed', '');

      await click(trigger);

      expect(query.dialog()).toBeInTheDocument();
      // Queried by text: the open modal marks everything outside itself inert.
      expect(query.text('Open detached')).toHaveAttribute('data-open', '');
    });

    it('returns focus to the detached trigger on Escape', async () => {
      const handle = Dialog.createDialogHandle();
      await render(
        <>
          <Dialog.Trigger handle={handle}>Open detached</Dialog.Trigger>
          <Dialog.Root handle={handle}>
            <Dialog.Popup>
              <Dialog.Title>Detached</Dialog.Title>
              <Dialog.Close>Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        </>,
      );

      const trigger = query.button('Open detached');
      await click(trigger);
      await press.Escape();

      expect(trigger).toHaveFocus();
    });

    it('supports imperative open and close, ignored while no root is attached', async () => {
      const handle = Dialog.createDialogHandle();

      // No root mounted: ignored, no crash.
      handle.open();
      expect(handle.isOpen).toBe(false);

      await render(
        <Dialog.Root handle={handle}>
          <Dialog.Popup>
            <Dialog.Title>Imperative</Dialog.Title>
          </Dialog.Popup>
        </Dialog.Root>,
      );

      act(() => handle.open());
      expect(query.dialog()).toBeInTheDocument();
      expect(handle.isOpen).toBe(true);

      act(() => handle.close());
      expect(handle.isOpen).toBe(false);
    });
  });

  describe('multiple triggers and payload', () => {
    async function renderMultiTrigger(rootProps: Partial<React.ComponentProps<typeof Dialog.Root<string>>> = {}) {
      const handle = Dialog.createDialogHandle<string>();
      await render(
        <>
          <Dialog.Trigger
            handle={handle}
            id='trigger-a'
            payload='payload-a'
          >
            Open A
          </Dialog.Trigger>
          <Dialog.Trigger
            handle={handle}
            id='trigger-b'
            payload='payload-b'
          >
            Open B
          </Dialog.Trigger>
          <Dialog.Root
            handle={handle}
            {...rootProps}
          >
            {({ payload }) => (
              <Dialog.Popup>
                <Dialog.Title>{payload ?? 'no payload'}</Dialog.Title>
                <Dialog.Close>Close</Dialog.Close>
              </Dialog.Popup>
            )}
          </Dialog.Root>
        </>,
      );
      return handle;
    }

    it('renders per-trigger content from the payload', async () => {
      await renderMultiTrigger();

      await click(query.button('Open A'));
      expect(query.dialog('payload-a')).toBeInTheDocument();

      await press.Escape();
      await click(query.button('Open B'));
      expect(query.dialog('payload-b')).toBeInTheDocument();
    });

    it('attributes the open to the activated trigger only', async () => {
      await renderMultiTrigger();

      await click(query.button('Open A'));

      // Queried by text: the open modal marks everything outside itself inert.
      expect(query.text('Open A')).toHaveAttribute('data-open', '');
      expect(query.text('Open B')).toHaveAttribute('data-closed', '');
    });

    it('reports the activated trigger id through onOpenChange details', async () => {
      const onOpenChange = vi.fn();
      await renderMultiTrigger({ onOpenChange });

      await click(query.button('Open B'));

      expect(onOpenChange).toHaveBeenCalledWith(true, expect.objectContaining({ triggerId: 'trigger-b' }));
    });

    it('resolves the payload from a controlled triggerId on programmatic open', async () => {
      await renderMultiTrigger({ open: true, triggerId: 'trigger-b' });

      expect(query.dialog('payload-b')).toBeInTheDocument();
    });

    // The programmatic counterpart of a trigger's payload, for an open that no element initiated —
    // a confirmation raised by a close request, say, which has to say what it is asking.
    describe('handle.open(payload)', () => {
      async function renderDetached() {
        const handle = Dialog.createDialogHandle<string>();
        await render(
          <Dialog.Root handle={handle}>
            {({ payload }) => (
              <>
                <Dialog.Trigger id='trigger-a'>Open A</Dialog.Trigger>
                <Dialog.Trigger
                  id='trigger-b'
                  payload='from-trigger-b'
                >
                  Open B
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Viewport>
                    <Dialog.Popup>
                      <Dialog.Title>{payload ?? 'no payload'}</Dialog.Title>
                    </Dialog.Popup>
                  </Dialog.Viewport>
                </Dialog.Portal>
              </>
            )}
          </Dialog.Root>,
        );
        return handle;
      }

      it('delivers it to the children render function', async () => {
        const handle = await renderDetached();

        act(() => handle.open('from-handle'));

        expect(query.dialog('from-handle')).toBeInTheDocument();
      });

      it('survives the registry lookup that runs once the dialog is open', async () => {
        const handle = await renderDetached();

        act(() => handle.open('from-handle'));
        // The lookup effect re-runs on `open`; without a fallback it would resolve to `undefined`
        // a commit later and blank the dialog.
        await act(async () => {
          await Promise.resolve();
        });

        expect(query.dialog('from-handle')).toBeInTheDocument();
      });

      it('is superseded by a trigger, which names its own payload', async () => {
        const handle = await renderDetached();

        act(() => handle.open('from-handle'));
        act(() => handle.close());
        await click(query.button('Open A'));

        expect(query.dialog('no payload')).toBeInTheDocument();
      });

      it('supersedes the trigger that opened the dialog last', async () => {
        const handle = await renderDetached();

        // `activeTriggerId` is never reset on close, so without an explicit precedence the
        // registry lookup would hand this open the previous trigger's payload back.
        await click(query.button('Open B'));
        act(() => handle.close());
        act(() => handle.open('from-handle'));
        await act(async () => {
          await Promise.resolve();
        });

        expect(query.dialog('from-handle')).toBeInTheDocument();
      });

      it('survives a `handle.close()` for the length of the exit transition', async () => {
        // Keep an animation pending so the popup stays mounted after the close.
        const original = (Element.prototype as { getAnimations?: unknown }).getAnimations;
        (Element.prototype as { getAnimations?: unknown }).getAnimations = () => [
          { finished: new Promise<void>(() => {}) },
        ];
        try {
          const handle = await renderDetached();

          act(() => handle.open('from-handle'));
          act(() => handle.close());

          // `close()` carries no payload; blanking it here would render the dialog empty on its
          // way out, or throw in a children function that dereferences it.
          expect(query.dialog('from-handle')).toBeInTheDocument();
        } finally {
          if (original) {
            (Element.prototype as { getAnimations?: unknown }).getAnimations = original;
          } else {
            delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
          }
        }
      });
    });
  });

  describe('initialFocus', () => {
    type InitialFocus = React.ComponentProps<typeof Dialog.Popup>['initialFocus'];

    function InitialFocusFixture({
      initialFocus,
      useInputRef,
    }: {
      initialFocus?: InitialFocus;
      useInputRef?: boolean;
    }) {
      const inputRef = React.useRef<HTMLInputElement | null>(null);
      return (
        <Dialog.Root>
          <Dialog.Trigger>Open dialog</Dialog.Trigger>
          <Dialog.Popup initialFocus={useInputRef ? inputRef : initialFocus}>
            <Dialog.Title>Title</Dialog.Title>
            <button type='button'>First</button>
            <input
              ref={inputRef}
              aria-label='Name'
            />
          </Dialog.Popup>
        </Dialog.Root>
      );
    }

    it('names the dialog before initial focus reaches a text field', async () => {
      const input = React.createRef<HTMLInputElement>();
      const onFocus = vi.fn(() =>
        screen.queryByRole('dialog', { name: 'Edit profile', description: 'Update your name' }),
      );
      await render(
        <Dialog.Root>
          <Dialog.Trigger>Open dialog</Dialog.Trigger>
          <Dialog.Popup initialFocus={input}>
            <Dialog.Title>Edit profile</Dialog.Title>
            <Dialog.Description>Update your name</Dialog.Description>
            <input
              ref={input}
              aria-label='Name'
              onFocus={onFocus}
            />
          </Dialog.Popup>
        </Dialog.Root>,
      );

      await click(query.button('Open dialog'));

      expect(onFocus).toHaveReturnedWith(query.dialog());
    });

    it('focuses a ref target instead of the first tabbable', async () => {
      await render(<InitialFocusFixture useInputRef />);

      await click(query.button('Open dialog'));

      expect(query.textbox('Name')).toHaveFocus();
    });

    it('does not move focus when false', async () => {
      await render(<InitialFocusFixture initialFocus={false} />);

      await click(query.button('Open dialog'));

      expect(query.dialog().contains(document.activeElement)).toBe(false);
    });

    it('passes the interaction type to a function form', async () => {
      const initialFocus = vi.fn(() => undefined);
      await render(<InitialFocusFixture initialFocus={initialFocus} />);

      const trigger = query.button('Open dialog');
      await focus(trigger);
      await press.Enter();

      expect(initialFocus).toHaveBeenCalledWith('keyboard');
    });
  });

  describe('finalFocus', () => {
    type FinalFocus = React.ComponentProps<typeof Dialog.Popup>['finalFocus'];

    function FinalFocusFixture({ finalFocus, useTargetRef }: { finalFocus?: FinalFocus; useTargetRef?: boolean }) {
      const targetRef = React.useRef<HTMLButtonElement | null>(null);
      return (
        <>
          <button
            type='button'
            ref={targetRef}
          >
            Elsewhere
          </button>
          <Dialog.Root>
            <Dialog.Trigger>Open dialog</Dialog.Trigger>
            <Dialog.Popup finalFocus={useTargetRef ? targetRef : finalFocus}>
              <Dialog.Title>Title</Dialog.Title>
              <Dialog.Close>Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        </>
      );
    }

    it('restores focus to a ref target on close', async () => {
      await render(<FinalFocusFixture useTargetRef />);

      await click(query.button('Open dialog'));
      await press.Escape();

      expect(query.button('Elsewhere')).toHaveFocus();
    });

    it('resolves a function form with the close interaction type', async () => {
      const finalFocus = vi.fn(() => undefined);
      await render(<FinalFocusFixture finalFocus={finalFocus} />);

      await click(query.button('Open dialog'));
      await press.Escape();

      expect(finalFocus).toHaveBeenCalledWith('keyboard');
      // Default behaviour on `undefined`: back to the trigger.
      expect(query.button('Open dialog')).toHaveFocus();
    });

    it('resolves the function form with the forwarded interaction type on Close press', async () => {
      const finalFocus = vi.fn(() => undefined);
      await render(<FinalFocusFixture finalFocus={finalFocus} />);

      await click(query.button('Open dialog'));
      await click(query.button('Close'));

      expect(finalFocus).toHaveBeenCalledWith('mouse');
      // A Close press is not a dismissal, so the default still returns focus to the trigger.
      expect(query.button('Open dialog')).toHaveFocus();
    });

    describe('opened from a menu item', () => {
      function MenuFixture() {
        const [open, setOpen] = React.useState(false);
        return (
          <Menu.Root>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item
                  label='Remove'
                  onClick={() => setOpen(true)}
                >
                  Remove
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
            <Dialog.Root
              open={open}
              onOpenChange={setOpen}
            >
              <Dialog.Popup>
                <Dialog.Title>Remove?</Dialog.Title>
                <Dialog.Close>Cancel</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Root>
          </Menu.Root>
        );
      }

      it('returns focus to the menu trigger on Escape', async () => {
        await render(<MenuFixture />);

        const trigger = query.button('Actions');
        await focus(trigger);
        await press.Enter();
        await press.Enter();
        expect(query.dialog()).toBeInTheDocument();

        await press.Escape();

        expect(trigger).toHaveFocus();
      });

      it('returns focus to the menu trigger on Close press', async () => {
        await render(<MenuFixture />);

        const trigger = query.button('Actions');
        await click(trigger);
        await click(query.menuitem('Remove'));
        await click(query.button('Cancel'));

        expect(trigger).toHaveFocus();
      });
    });

    describe('opened from a menu item into a dialog mounted elsewhere', () => {
      function HoistedFixture() {
        const handle = React.useMemo(() => Dialog.createDialogHandle<string>(), []);
        return (
          <>
            <Menu.Root>
              <Menu.Trigger>Actions</Menu.Trigger>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item
                    label='Remove'
                    onClick={() => handle.open('item-1')}
                  >
                    Remove
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Root>
            <Dialog.Root handle={handle}>
              {({ payload }) => (
                <Dialog.Popup>
                  <Dialog.Title>Remove {payload}?</Dialog.Title>
                  <Dialog.Close>Cancel</Dialog.Close>
                </Dialog.Popup>
              )}
            </Dialog.Root>
          </>
        );
      }

      it('returns focus to the menu trigger on Escape', async () => {
        await render(<HoistedFixture />);

        const trigger = query.button('Actions');
        await focus(trigger);
        await press.Enter();
        await press.Enter();
        expect(query.dialog('Remove item-1?')).toBeInTheDocument();

        await press.Escape();

        expect(trigger).toHaveFocus();
      });

      it('returns focus to the menu trigger on Close press', async () => {
        await render(<HoistedFixture />);

        const trigger = query.button('Actions');
        await click(trigger);
        await click(query.menuitem('Remove'));
        await click(query.button('Cancel'));

        expect(trigger).toHaveFocus();
      });
    });

    it('resolves the function form with an empty type on programmatic close', async () => {
      const handle = Dialog.createDialogHandle();
      const finalFocus = vi.fn(() => undefined);
      await render(
        <Dialog.Root
          handle={handle}
          defaultOpen
        >
          <Dialog.Popup finalFocus={finalFocus}>
            <Dialog.Title>Title</Dialog.Title>
          </Dialog.Popup>
        </Dialog.Root>,
      );

      act(() => handle.close());

      expect(finalFocus).toHaveBeenCalledWith('');
    });
  });

  describe('role', () => {
    it('renders role=alertdialog when asked', async () => {
      await renderDialog({ defaultOpen: true, role: 'alertdialog' });

      expect(query.alertdialog()).toBeInTheDocument();
      expect(query.dialog.maybe()).toBeNull();
    });

    // A styled layer branches on the role — pinning a size, demanding a description — and the
    // parts are where it branches, so the role has to reach them through the context.
    it('publishes the role on the context', async () => {
      const seen: string[] = [];
      function Probe() {
        seen.push(useRequiredContext(DialogContext, 'Dialog.Root').role);
        return null;
      }
      await render(
        <Dialog.Root
          defaultOpen
          role='alertdialog'
        >
          <Probe />
        </Dialog.Root>,
      );

      expect(seen).toContain('alertdialog');
    });
  });

  describe('viewport overlay', () => {
    it('renders in flow without a fixed overlay or a scroll lock when overlay is false', async () => {
      await render(
        <Dialog.Root
          open
          modal={false}
        >
          <Dialog.Viewport
            data-testid='dialog-viewport'
            overlay={false}
          >
            <Dialog.Popup initialFocus={false}>Body</Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Root>,
      );

      const viewport = screen.getByTestId('dialog-viewport');
      expect(viewport.parentElement).toBe(document.body.firstElementChild);
      expect(viewport.parentElement?.style.position).not.toBe('fixed');
      expect(document.body.style.overflow).toBe('');
    });
  });

  describe('exit', () => {
    // A machine driving the dialog resets to its initial state on close, in the same commit that
    // starts the exit. Without holding the frame, the dialog would repaint that reset state and
    // fade out showing the wrong thing.
    it('holds the contents at their last frame while the popup exits', async () => {
      const original = (Element.prototype as { getAnimations?: unknown }).getAnimations;
      (Element.prototype as { getAnimations?: unknown }).getAnimations = () => [
        { finished: new Promise<void>(() => {}) },
      ];
      try {
        function Fixture({ open, label }: { open: boolean; label: string }) {
          return (
            <Dialog.Root open={open}>
              <Dialog.Viewport>
                <Dialog.Popup>{label}</Dialog.Popup>
              </Dialog.Viewport>
            </Dialog.Root>
          );
        }
        const { rerender } = await render(
          <Fixture
            open
            label='Confirming'
          />,
        );

        await rerender(
          <Fixture
            open={false}
            label='Idle'
          />,
        );

        const popup = query.dialog.hidden();
        expect(popup).toHaveAttribute('data-closed', '');
        expect(popup).toHaveTextContent('Confirming');
      } finally {
        if (original) {
          (Element.prototype as { getAnimations?: unknown }).getAnimations = original;
        } else {
          delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
        }
      }
    });
  });

  describe('stacking', () => {
    // Two dialogs, the inner one rendered inside the outer's popup. `outer`/`inner` prefixes on
    // the test ids because both levels render the same parts.
    async function renderStack({
      outerOpen = true,
      innerOpen = true,
    }: { outerOpen?: boolean; innerOpen?: boolean } = {}) {
      return render(
        <Dialog.Root open={outerOpen}>
          <Dialog.Backdrop data-testid='outer-backdrop' />
          <Dialog.Viewport>
            <Dialog.Popup data-testid='outer-popup'>
              <Dialog.Title>Outer</Dialog.Title>
              <Dialog.Root open={innerOpen}>
                <Dialog.Backdrop data-testid='inner-backdrop' />
                <Dialog.Viewport>
                  <Dialog.Popup data-testid='inner-popup'>
                    <Dialog.Title>Inner</Dialog.Title>
                  </Dialog.Popup>
                </Dialog.Viewport>
              </Dialog.Root>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Root>,
      );
    }

    it('marks the dialog on top stacked and the one beneath a stack base', async () => {
      await renderStack();

      expect(screen.getByTestId('inner-popup')).toHaveAttribute('data-stacked', '');
      expect(screen.getByTestId('inner-popup')).not.toHaveAttribute('data-stack-base');
      expect(screen.getByTestId('outer-popup')).toHaveAttribute('data-stack-base', '');
      expect(screen.getByTestId('outer-popup')).not.toHaveAttribute('data-stacked');
    });

    it('marks the stacked backdrop, so only one scrim in the stack paints', async () => {
      await renderStack();

      expect(screen.getByTestId('inner-backdrop')).toHaveAttribute('data-stacked', '');
      expect(screen.getByTestId('outer-backdrop')).not.toHaveAttribute('data-stacked');
    });

    it('drops the stack base marking when the dialog on top closes', async () => {
      const { rerender } = await renderStack();
      expect(screen.getByTestId('outer-popup')).toHaveAttribute('data-stack-base', '');

      await rerender(
        <Dialog.Root open>
          <Dialog.Viewport>
            <Dialog.Popup data-testid='outer-popup'>
              <Dialog.Title>Outer</Dialog.Title>
              <Dialog.Root open={false}>
                <Dialog.Viewport>
                  <Dialog.Popup data-testid='inner-popup'>
                    <Dialog.Title>Inner</Dialog.Title>
                  </Dialog.Popup>
                </Dialog.Viewport>
              </Dialog.Root>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Root>,
      );

      expect(screen.getByTestId('outer-popup')).not.toHaveAttribute('data-stack-base');
    });

    it('stays stacked while the dialog beneath is exiting', async () => {
      // Keep an animation pending so the one beneath stays mounted for its exit instead of
      // unmounting in the same commit.
      const original = (Element.prototype as { getAnimations?: unknown }).getAnimations;
      (Element.prototype as { getAnimations?: unknown }).getAnimations = () => [
        { finished: new Promise<void>(() => {}) },
      ];
      try {
        const { rerender } = await renderStack();

        // The one beneath closes first. Its backdrop is still on screen for the length of the
        // exit, so the one on top has to keep suppressing its own scrim rather than paint a
        // second one over the fading original.
        await rerender(
          <Dialog.Root open={false}>
            <Dialog.Backdrop data-testid='outer-backdrop' />
            <Dialog.Viewport>
              <Dialog.Popup data-testid='outer-popup'>
                <Dialog.Title>Outer</Dialog.Title>
                <Dialog.Root open>
                  <Dialog.Backdrop data-testid='inner-backdrop' />
                  <Dialog.Viewport>
                    <Dialog.Popup data-testid='inner-popup'>
                      <Dialog.Title>Inner</Dialog.Title>
                    </Dialog.Popup>
                  </Dialog.Viewport>
                </Dialog.Root>
              </Dialog.Popup>
            </Dialog.Viewport>
          </Dialog.Root>,
        );

        expect(screen.getByTestId('outer-backdrop')).toBeInTheDocument();
        expect(screen.getByTestId('inner-backdrop')).toHaveAttribute('data-stacked', '');
      } finally {
        if (original) {
          (Element.prototype as { getAnimations?: unknown }).getAnimations = original;
        } else {
          delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
        }
      }
    });

    it('is not stacked on a dialog that is closed', async () => {
      // A confirmation root mounted beside its dialog's portal is inside the root but outlives
      // the open state; on its own it owns the scrim like any root-level dialog.
      await render(
        <Dialog.Root open={false}>
          <Dialog.Root open>
            <Dialog.Backdrop data-testid='inner-backdrop' />
            <Dialog.Viewport>
              <Dialog.Popup data-testid='inner-popup'>
                <Dialog.Title>Inner</Dialog.Title>
              </Dialog.Popup>
            </Dialog.Viewport>
          </Dialog.Root>
        </Dialog.Root>,
      );

      expect(screen.getByTestId('inner-popup')).not.toHaveAttribute('data-stacked');
      expect(screen.getByTestId('inner-backdrop')).not.toHaveAttribute('data-stacked');
    });

    it('marks the middle of a three-deep stack as both', async () => {
      await render(
        <Dialog.Root open>
          <Dialog.Viewport>
            <Dialog.Popup data-testid='bottom-popup'>
              <Dialog.Title>Bottom</Dialog.Title>
              <Dialog.Root open>
                <Dialog.Viewport>
                  <Dialog.Popup data-testid='middle-popup'>
                    <Dialog.Title>Middle</Dialog.Title>
                    <Dialog.Root open>
                      <Dialog.Viewport>
                        <Dialog.Popup data-testid='top-popup'>
                          <Dialog.Title>Top</Dialog.Title>
                        </Dialog.Popup>
                      </Dialog.Viewport>
                    </Dialog.Root>
                  </Dialog.Popup>
                </Dialog.Viewport>
              </Dialog.Root>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Root>,
      );

      const middle = screen.getByTestId('middle-popup');
      expect(middle).toHaveAttribute('data-stacked', '');
      expect(middle).toHaveAttribute('data-stack-base', '');
      expect(screen.getByTestId('bottom-popup')).not.toHaveAttribute('data-stacked');
      expect(screen.getByTestId('top-popup')).not.toHaveAttribute('data-stack-base');
    });

    it('does not treat a floating but non-dialog ancestor as a stack', async () => {
      // The distinction `data-nested` cannot make: a dialog opened from a popover has a floating
      // ancestor, but it sits on the bare page and still owns its scrim.
      await render(
        <Popover.Root>
          <Popover.Trigger>Open popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup>
                <Dialog.Root>
                  <Dialog.Trigger>Open dialog</Dialog.Trigger>
                  <Dialog.Backdrop data-testid='dialog-backdrop' />
                  <Dialog.Viewport>
                    <Dialog.Popup data-testid='dialog-popup'>
                      <Dialog.Title>Dialog in a popover</Dialog.Title>
                    </Dialog.Popup>
                  </Dialog.Viewport>
                </Dialog.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      await click(query.button('Open popover'));
      await click(query.button('Open dialog'));

      const popup = screen.getByTestId('dialog-popup');
      expect(popup).toHaveAttribute('data-nested', '');
      expect(popup).not.toHaveAttribute('data-stacked');
      expect(screen.getByTestId('dialog-backdrop')).not.toHaveAttribute('data-stacked');
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations when closed', async () => {
      const { container } = await renderDialog();
      await expectAccessible(container);
    });

    it('has no violations when open', async () => {
      await renderDialog({ defaultOpen: true });
      await expectAccessible(document.body);
    });
  });
});
