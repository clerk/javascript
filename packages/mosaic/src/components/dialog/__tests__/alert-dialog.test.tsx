import { act, cleanup } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, press, query, render, waitFor } from '../../../__tests__/testing';
import { Card } from '../../card';
import { Dialog } from '..';
import type { DialogRootProps } from '../dialog';

afterEach(() => cleanup());

// Both dev warnings defer by a task, so the assertions have to let one elapse.
const settle = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

function Confirm({ onOpenChange }: Pick<DialogRootProps, 'onOpenChange'> = {}) {
  return (
    <Dialog.Root
      defaultOpen
      role='alertdialog'
      onOpenChange={onOpenChange}
    >
      <Dialog.Popup>
        <Card.Root>
          <Card.Header>
            <Card.Title>Discard changes?</Card.Title>
            <Card.Description>This address has not been saved.</Card.Description>
          </Card.Header>
          <Card.Footer>
            <Dialog.Close>Keep editing</Dialog.Close>
            <button type='button'>Discard</button>
          </Card.Footer>
        </Card.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

describe('role="alertdialog"', () => {
  it('renders as an alertdialog, named and described by the card inside it', async () => {
    await render(<Confirm />);

    const popup = query.alertdialog('Discard changes?');
    expect(popup).toHaveAccessibleDescription('This address has not been saved.');
  });

  it('keeps the alertdialog role when a consumer passes one to the popup', async () => {
    await render(
      <Dialog.Root
        defaultOpen
        role='alertdialog'
      >
        <Dialog.Popup role='dialog'>
          <Card.Root>
            <Card.Header>
              <Card.Title>Discard changes?</Card.Title>
              <Card.Description>This address has not been saved.</Card.Description>
            </Card.Header>
          </Card.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );

    expect(query.alertdialog('Discard changes?')).toBeInTheDocument();
    expect(query.dialog.maybe()).toBeNull();
  });

  it('carries the dialog slot classes, so it inherits the surface and its motion', async () => {
    await render(<Confirm />);

    expect(document.querySelector('.cl-dialog-backdrop')).toBeInTheDocument();
    expect(document.querySelector('.cl-dialog-viewport')).toBeInTheDocument();
    expect(document.querySelector('.cl-dialog-popup')).toBeInTheDocument();
  });

  // The role decides the dismissal policy, and nothing else: an alert is a `Card` at the card
  // size like every other dialog, and may be asked for any size and placement.
  it('takes the size it is given, like any other dialog', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(<Confirm />);

    expect(document.querySelector('.cl-dialog-popup')).toHaveAttribute('data-variant', 'card');
    expect(warn).not.toHaveBeenCalled();
  });

  // A corner X answers the question by leaving, which is the one thing an alert must not offer.
  it('renders no dismiss in the card header, unlike a plain dialog', async () => {
    const { unmount } = await render(<Confirm />);
    expect(query.button.maybe('Close')).toBeNull();
    unmount();

    await render(
      <Dialog.Root defaultOpen>
        <Dialog.Popup>
          <Card.Root>
            <Card.Header>
              <Card.Title>Add email address</Card.Title>
            </Card.Header>
          </Card.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );

    expect(query.button('Close')).toBeInTheDocument();
  });

  it('opens from a trigger', async () => {
    await render(
      <Dialog.Root role='alertdialog'>
        <Dialog.Trigger>Delete</Dialog.Trigger>
        <Dialog.Popup>
          <Card.Root>
            <Card.Header>
              <Card.Title>Delete this key?</Card.Title>
              <Card.Description>Applications using it stop working.</Card.Description>
            </Card.Header>
          </Card.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );

    expect(query.alertdialog.maybe()).toBeNull();

    await click(query.button('Delete'));

    expect(query.alertdialog()).toBeInTheDocument();
  });

  // With no corner dismiss to take it, the opening focus lands on the first button in the footer
  // — which is why the cancel is rendered first.
  it('opens focused on the cancel button, as the first element in the footer', async () => {
    await render(<Confirm />);

    // `FloatingFocusManager` moves focus asynchronously after mount, so this waits rather than
    // letting a single task elapse — under a loaded run the one task is not always enough.
    await waitFor(() => expect(query.button('Keep editing')).toHaveFocus());
  });

  it('closes on Dialog.Close, reporting it through onOpenChange', async () => {
    const onOpenChange = vi.fn();
    await render(<Confirm onOpenChange={onOpenChange} />);

    await click(query.button('Keep editing'));

    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
    expect(query.alertdialog.maybe()).toBeNull();
  });
});

// An alert raised by a veto has no trigger, so without `finalFocus` there is nothing for focus to
// return to and answering the question drops the user on the body.
describe('focus', () => {
  it('returns focus where finalFocus points when it closes', async () => {
    function Guarded() {
      const [confirmOpen, setConfirmOpen] = React.useState(true);
      const inputRef = React.useRef<HTMLInputElement>(null);
      return (
        <>
          <input
            ref={inputRef}
            aria-label='Email address'
          />
          <Dialog.Root
            role='alertdialog'
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
          >
            <Dialog.Popup finalFocus={inputRef}>
              <Card.Root>
                <Card.Header>
                  <Card.Title>Discard changes?</Card.Title>
                  <Card.Description>This address has not been saved.</Card.Description>
                </Card.Header>
                <Card.Footer>
                  <Dialog.Close>Keep editing</Dialog.Close>
                </Card.Footer>
              </Card.Root>
            </Dialog.Popup>
          </Dialog.Root>
        </>
      );
    }
    await render(<Guarded />);

    await click(query.button('Keep editing'));

    await waitFor(() => expect(query.textbox('Email address')).toHaveFocus());
  });
});

// The dismissal policy is the behavioural half of what makes this an alert dialog: it cannot be
// answered by clicking next to it, but Escape — the keyboard's cancel — still works.
describe('dismissal', () => {
  it('does not close on an outside press', async () => {
    await render(<Confirm />);

    await click(document.querySelector('.cl-dialog-backdrop') as HTMLElement);

    expect(query.alertdialog()).toBeInTheDocument();
  });

  it('closes on Escape', async () => {
    await render(<Confirm />);

    await press.Escape();

    expect(query.alertdialog.maybe()).toBeNull();
  });

  it('lets a controlled consumer decline a close', async () => {
    function Guarded() {
      const [open, setOpen] = React.useState(true);
      return (
        <Dialog.Root
          role='alertdialog'
          open={open}
          onOpenChange={next => {
            if (next) {
              setOpen(true);
            }
          }}
        >
          <Dialog.Popup>
            <Card.Root>
              <Card.Header>
                <Card.Title>Discard changes?</Card.Title>
                <Card.Description>This address has not been saved.</Card.Description>
              </Card.Header>
              <Card.Footer>
                <Dialog.Close>Keep editing</Dialog.Close>
              </Card.Footer>
            </Card.Root>
          </Dialog.Popup>
        </Dialog.Root>
      );
    }
    await render(<Guarded />);

    await press.Escape();
    await click(query.button('Keep editing'));

    expect(query.alertdialog()).toBeInTheDocument();
  });
});

describe('dev warnings', () => {
  it('warns when the alert dialog has no description', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(
      <Dialog.Root
        defaultOpen
        role='alertdialog'
      >
        <Dialog.Popup>
          <Card.Root>
            <Card.Header>
              <Card.Title>Discard changes?</Card.Title>
            </Card.Header>
          </Card.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );

    await settle();

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no description'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('<Card.Description>'));
  });

  it('does not ask a plain dialog for a description', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(
      <Dialog.Root defaultOpen>
        <Dialog.Popup>
          <Card.Root>
            <Card.Header>
              <Card.Title>Notifications</Card.Title>
            </Card.Header>
          </Card.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );

    await settle();

    expect(warn).not.toHaveBeenCalled();
  });

  // The name warning skipped any role but `dialog` before alert dialogs existed, which would have
  // made it silently inert for every one of them.
  it('warns when it has no accessible name', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(
      <Dialog.Root
        defaultOpen
        role='alertdialog'
      >
        <Dialog.Popup>
          <Card.Root>
            <Card.Header>
              <Card.Description>This address has not been saved.</Card.Description>
            </Card.Header>
          </Card.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );

    await settle();

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no accessible name'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('<Card.Title>'));
  });

  it('stays quiet when both are supplied', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(<Confirm />);

    await settle();

    expect(warn).not.toHaveBeenCalled();
  });
});

// A form dialog raising a "discard changes?" over itself is the case the whole stack was built for.
describe('stacked on another dialog', () => {
  it('stacks on a card without warning, and marks the surface beneath', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(
      <Dialog.Root defaultOpen>
        <Dialog.Popup>
          <Card.Root>
            <Card.Header>
              <Card.Title>Add email address</Card.Title>
            </Card.Header>
          </Card.Root>
          <Dialog.Root role='alertdialog'>
            <Dialog.Trigger>Discard</Dialog.Trigger>
            <Dialog.Popup>
              <Card.Root>
                <Card.Header>
                  <Card.Title>Discard changes?</Card.Title>
                  <Card.Description>This address has not been saved.</Card.Description>
                </Card.Header>
              </Card.Root>
            </Dialog.Popup>
          </Dialog.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );

    await click(query.button('Discard'));
    await settle();

    const popups = document.querySelectorAll('.cl-dialog-popup');
    expect(popups[0]).toHaveAttribute('data-stack-base', '');
    expect(popups[1]).toHaveAttribute('data-stacked', '');
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('showCloseButton', () => {
  function Verify({ showCloseButton }: { showCloseButton?: boolean }) {
    return (
      <Dialog.Root
        defaultOpen
        role='alertdialog'
        showCloseButton={showCloseButton}
      >
        <Dialog.Popup>
          <Card.Root>
            <Card.Header>
              <Card.Title>Verify it is you</Card.Title>
              <Card.Description>Enter the code sent to your email.</Card.Description>
            </Card.Header>
          </Card.Root>
        </Dialog.Popup>
      </Dialog.Root>
    );
  }

  it('renders the card header dismiss in an alert dialog that opts in', async () => {
    await render(<Verify showCloseButton />);

    await click(query.button('Close'));

    expect(query.alertdialog.maybe()).toBeNull();
  });

  it('shows and hides the dismiss as the prop changes while open', async () => {
    const { rerender } = await render(<Verify />);
    expect(query.button.maybe('Close')).toBeNull();

    await rerender(<Verify showCloseButton />);
    expect(query.button('Close')).toBeInTheDocument();

    await rerender(<Verify showCloseButton={false} />);
    expect(query.button.maybe('Close')).toBeNull();
  });

  it('hides the card header dismiss in a plain dialog that opts out', async () => {
    await render(
      <Dialog.Root
        defaultOpen
        showCloseButton={false}
      >
        <Dialog.Popup>
          <Card.Root>
            <Card.Header>
              <Card.Title>Add email address</Card.Title>
            </Card.Header>
          </Card.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );

    expect(query.button.maybe('Close')).toBeNull();
  });

  it('does not warn about Dialog.CloseButton in an alert dialog that opts in', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(
      <Dialog.Root
        defaultOpen
        role='alertdialog'
        showCloseButton
      >
        <Dialog.Popup>
          <Dialog.CloseButton />
          <Card.Root>
            <Card.Title>Verify it is you</Card.Title>
            <Card.Description>Enter the code sent to your email.</Card.Description>
          </Card.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await settle();

    expect(warn).not.toHaveBeenCalled();
  });
});
