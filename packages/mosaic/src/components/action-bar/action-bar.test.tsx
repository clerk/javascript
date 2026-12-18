import * as stylex from '@stylexjs/stylex';
import { screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { click, focus, press, query, render, waitFor } from '../../__tests__/testing';
import { PortalProvider } from '../../primitives/portal';
import { Dialog } from '../dialog';
import { Menu } from '../menu';
import { ActionBar } from '.';
import { styles } from './action-bar.styles';

const testStyles = stylex.create({
  positioner: {
    bottom: '20px',
  },
});

function BulkActions({ open = true, onDismiss }: { open?: boolean; onDismiss?: () => void }) {
  const tableRef = React.useRef<HTMLTableElement>(null);
  const selectRef = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <table
        ref={tableRef}
        id='members'
      >
        <tbody>
          <tr>
            <td>
              <input
                ref={selectRef}
                type='checkbox'
                aria-label='Select Kyle'
              />
            </td>
          </tr>
        </tbody>
      </table>
      <ActionBar.Root
        open={open}
        anchor={tableRef}
        finalFocus={selectRef}
        aria-label='Bulk actions'
        aria-controls='members'
      >
        <ActionBar.Count>3 selected</ActionBar.Count>
        <ActionBar.Separator />
        <ActionBar.Action>Change role</ActionBar.Action>
        <ActionBar.Action>Remove</ActionBar.Action>
        <ActionBar.Separator />
        <ActionBar.Dismiss onClick={onDismiss} />
      </ActionBar.Root>
      <button type='button'>After</button>
    </>
  );
}

function useAnchor() {
  return React.useRef<HTMLDivElement>(null);
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 40));
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(768);
});

describe('Mosaic ActionBar', () => {
  it('renders a labelled toolbar tied to its table and described by its count', async () => {
    await render(<BulkActions />);
    const bar = query.toolbar('Bulk actions');
    expect(bar).toHaveClass('cl-action-bar');
    expect(bar).toHaveAttribute('data-open', 'true');
    expect(bar).not.toHaveAttribute('data-starting-style');
    expect(bar.style.transition).toBe('');
    expect(bar).toHaveAttribute('aria-controls', 'members');
    expect(bar).toHaveAttribute('aria-orientation', 'horizontal');
    expect(bar).toHaveAccessibleDescription('3 selected');
    expect(query.separator.all()).toHaveLength(2);
  });

  it('portals into the PortalProvider container', async () => {
    function App() {
      const ref = React.useRef<HTMLDivElement>(null);
      return (
        <div
          ref={ref}
          data-testid='container'
        >
          <PortalProvider container={ref}>
            <BulkActions />
          </PortalProvider>
        </div>
      );
    }
    await render(<App />);

    expect(screen.getByTestId('container')).toContainElement(await query.toolbar.wait('Bulk actions'));
  });

  it('renders nothing while closed', async () => {
    await render(<BulkActions open={false} />);
    expect(query.toolbar.maybe.hidden()).not.toBeInTheDocument();
  });

  it('announces the bar opening, then selection changes, from outside the bar', async () => {
    function Selection({ count }: { count: number }) {
      return (
        <ActionBar.Root
          open={count > 0}
          anchor={useAnchor()}
          aria-label='Bulk actions'
          announcement={`${count} selected`}
          openAnnouncement={`${count} selected, bulk actions follow the table`}
        >
          <ActionBar.Count>{count} selected</ActionBar.Count>
        </ActionBar.Root>
      );
    }
    const { rerender } = await render(<Selection count={0} />);
    const status = query.status();
    expect(status).toHaveTextContent('');
    expect(status.closest('[role="toolbar"]')).toBeNull();

    await rerender(<Selection count={1} />);
    expect(status).toHaveTextContent('1 selected, bulk actions follow the table');

    await rerender(<Selection count={3} />);
    expect(status).toHaveTextContent(/^3 selected$/);

    await rerender(<Selection count={0} />);
    expect(status).toHaveTextContent('');

    await rerender(<Selection count={2} />);
    expect(status).toHaveTextContent('2 selected, bulk actions follow the table');
  });

  it('positions against the viewport so a clipping portal container cannot cut it off', async () => {
    function Clipped() {
      const [container, setContainer] = React.useState<HTMLDivElement | null>(null);
      return (
        <div
          ref={setContainer}
          style={{ overflow: 'hidden', position: 'relative', width: 200 }}
        >
          <ActionBar.Root
            open
            anchor={useAnchor()}
            portalRoot={container}
            aria-label='Bulk actions'
          />
        </div>
      );
    }
    await render(<Clipped />);
    expect(query.toolbar('Bulk actions').parentElement).toHaveStyle({ position: 'fixed' });
  });

  it('styles the positioner independently from the bar', async () => {
    function Positioned() {
      return (
        <ActionBar.Root
          open
          anchor={useAnchor()}
          aria-label='Bulk actions'
          positionerXstyle={testStyles.positioner}
        />
      );
    }
    await render(<Positioned />);
    expect(query.toolbar('Bulk actions').parentElement).toHaveClass(
      ...(stylex.props(testStyles.positioner).className as string).split(' '),
    );
  });

  it('is a single tab stop', async () => {
    await render(<BulkActions />);
    await click(query.checkbox('Select Kyle'));
    await press.Tab();
    expect(query.button('Change role')).toHaveFocus();
    await press.Tab();
    expect(query.button('After')).toHaveFocus();
  });

  it('leaves a control that is not an action out of arrow key navigation', async () => {
    function WithPlainControl() {
      const anchor = useAnchor();
      return (
        <>
          <div ref={anchor} />
          <ActionBar.Root
            open
            anchor={anchor}
            aria-label='Bulk actions'
          >
            <ActionBar.Action>Change role</ActionBar.Action>
            <button type='button'>Plain</button>
            <ActionBar.Action>Remove</ActionBar.Action>
          </ActionBar.Root>
        </>
      );
    }
    await render(<WithPlainControl />);
    await focus(query.button('Change role'));
    await press.ArrowRight();
    expect(query.button('Remove')).toHaveFocus();
    expect(query.button('Plain')).not.toHaveAttribute('tabindex');
  });

  it('skips a disabled action with the arrow keys', async () => {
    function WithDisabledAction() {
      const anchor = useAnchor();
      return (
        <>
          <div ref={anchor} />
          <ActionBar.Root
            open
            anchor={anchor}
            aria-label='Bulk actions'
          >
            <ActionBar.Action>Change role</ActionBar.Action>
            <ActionBar.Action disabled>Export</ActionBar.Action>
            <ActionBar.Action>Remove</ActionBar.Action>
          </ActionBar.Root>
        </>
      );
    }
    await render(<WithDisabledAction />);
    await focus(query.button('Change role'));
    await press.ArrowRight();
    expect(query.button('Remove')).toHaveFocus();
    await press.ArrowLeft();
    expect(query.button('Change role')).toHaveFocus();
  });

  it('moves between controls with the arrow keys, wrapping at the ends', async () => {
    await render(<BulkActions />);
    await click(query.checkbox('Select Kyle'));
    await press.Tab();
    await press.ArrowRight();
    expect(query.button('Remove')).toHaveFocus();
    await press.ArrowRight();
    expect(query.button('Clear selection')).toHaveFocus();
    await press.ArrowRight();
    expect(query.button('Change role')).toHaveFocus();
    await press.ArrowLeft();
    expect(query.button('Clear selection')).toHaveFocus();
  });

  it('returns to the last focused control when tabbed back into', async () => {
    await render(<BulkActions />);
    await click(query.checkbox('Select Kyle'));
    await press.Tab();
    await press.ArrowRight();
    await press.ShiftTab();
    await press.Tab();
    expect(query.button('Remove')).toHaveFocus();
  });

  it('leaves Home and End alone', async () => {
    await render(<BulkActions />);
    await focus(query.button('Remove'));
    await press.Home();
    await press.End();
    expect(query.button('Remove')).toHaveFocus();
  });

  it('leaves arrow keys inside a portalled menu to the menu', async () => {
    function WithMenu() {
      return (
        <ActionBar.Root
          open
          anchor={useAnchor()}
          aria-label='Bulk actions'
        >
          <Menu.Root>
            <Menu.Trigger render={<ActionBar.Action />}>Change role</Menu.Trigger>
            <Menu.Popup>
              <Menu.Item label='Admin'>
                <Menu.Label>Admin</Menu.Label>
              </Menu.Item>
            </Menu.Popup>
          </Menu.Root>
          <ActionBar.Action>Remove</ActionBar.Action>
        </ActionBar.Root>
      );
    }
    await render(<WithMenu />);
    await click(query.button('Change role'));
    const item = await query.menuitem.wait('Admin');
    await focus(item);
    await press.ArrowRight();
    expect(query.button('Remove')).not.toHaveFocus();
  });

  it('sends focus to finalFocus when the bar closes around it', async () => {
    function Harness() {
      const [open, setOpen] = React.useState(true);
      return (
        <BulkActions
          open={open}
          onDismiss={() => setOpen(false)}
        />
      );
    }
    await render(<Harness />);
    const checkbox = query.checkbox('Select Kyle');
    await click(checkbox);
    await press.Tab();
    await press.ArrowLeft();
    await press.Enter();
    await waitFor(() => expect(checkbox).toHaveFocus());
  });

  it('resolves a function finalFocus when it closes', async () => {
    function Harness() {
      const [open, setOpen] = React.useState(true);
      return (
        <>
          <button type='button'>Next row</button>
          <ActionBar.Root
            open={open}
            anchor={useAnchor()}
            aria-label='Bulk actions'
            finalFocus={() => query.button('Next row')}
          >
            <ActionBar.Dismiss onClick={() => setOpen(false)} />
          </ActionBar.Root>
        </>
      );
    }
    await render(<Harness />);
    await click(query.button('Next row'));
    await press.Tab();
    await press.Enter();
    await waitFor(() => expect(query.button('Next row')).toHaveFocus());
  });

  it('dismisses with a labelled button', async () => {
    const onDismiss = vi.fn();
    await render(<BulkActions onDismiss={onDismiss} />);
    await click(query.button('Clear selection'));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
  it('renders the dismiss button neutral unless given a color', async () => {
    function Dismissals() {
      const anchor = useAnchor();
      return (
        <>
          <div ref={anchor} />
          <ActionBar.Root
            open
            anchor={anchor}
            aria-label='Bulk actions'
          >
            <ActionBar.Dismiss />
            <ActionBar.Dismiss
              aria-label='Discard'
              color='primary'
            />
          </ActionBar.Root>
        </>
      );
    }
    await render(<Dismissals />);
    expect(query.button('Clear selection')).toHaveAttribute('data-color', 'neutral');
    expect(query.button('Discard')).toHaveAttribute('data-color', 'primary');
  });

  it('styles a negative action as destructive', async () => {
    function Destructive() {
      const anchor = useAnchor();
      return (
        <>
          <div ref={anchor} />
          <ActionBar.Root
            open
            anchor={anchor}
            aria-label='Bulk actions'
          >
            <ActionBar.Action color='negative'>Remove</ActionBar.Action>
            <ActionBar.Action
              color='negative'
              isPending
            >
              Delete
            </ActionBar.Action>
          </ActionBar.Root>
        </>
      );
    }
    await render(<Destructive />);
    const destructive = (stylex.props(styles.destructive).className ?? '').split(' ');
    expect(destructive.length).toBeGreaterThan(0);
    for (const name of ['Remove', 'Delete']) {
      expect(query.button(name)).toHaveClass(...destructive);
    }
  });

  describe('with a pending action', () => {
    function SaveDraft({ isPending, onSave }: { isPending: boolean; onSave?: () => void }) {
      const anchor = useAnchor();
      const formId = React.useId();
      return (
        <>
          <div ref={anchor} />
          <form
            id={formId}
            onSubmit={onSubmit}
          >
            <ActionBar.Root
              open
              anchor={anchor}
              aria-label='Draft actions'
            >
              <ActionBar.Count>Unsaved changes</ActionBar.Count>
              <ActionBar.Action
                form={formId}
                isPending={isPending}
                pendingLabel='Saving'
                onClick={onSave}
              >
                Save
              </ActionBar.Action>
              <ActionBar.Dismiss aria-label='Discard changes' />
            </ActionBar.Root>
          </form>
        </>
      );
    }

    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());

    beforeEach(() => {
      onSubmit.mockClear();
    });

    it('marks the action busy and announces its pending label', async () => {
      await render(<SaveDraft isPending />);
      expect(query.button('Save')).toHaveAttribute('aria-busy', 'true');
      expect(query.progressbar('Saving')).toBeInTheDocument();
    });

    it('keeps focus and its roving tab stop while pending', async () => {
      const { rerender } = await render(<SaveDraft isPending={false} />);
      const save = query.button('Save');
      await focus(save);
      await rerender(<SaveDraft isPending />);
      expect(save).toHaveFocus();
      expect(save).toHaveAttribute('tabindex', '0');
      expect(query.button('Discard changes')).toHaveAttribute('tabindex', '-1');
      await press.ArrowRight();
      expect(query.button('Discard changes')).toHaveFocus();
      await press.ArrowLeft();
      expect(save).toHaveFocus();
    });

    it('ignores clicks, Enter and Space while pending', async () => {
      const onSave = vi.fn();
      await render(
        <SaveDraft
          isPending
          onSave={onSave}
        />,
      );
      const save = query.button('Save');
      await click(save);
      await focus(save);
      await press.Enter();
      await press.Space();
      expect(onSave).not.toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('does not submit an enclosing form', async () => {
      const onSave = vi.fn();
      await render(
        <SaveDraft
          isPending={false}
          onSave={onSave}
        />,
      );
      await click(query.button('Save'));
      expect(onSave).toHaveBeenCalledOnce();
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  it('calls focus handlers passed to the root as focus enters and leaves the bar', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    function Bar() {
      const anchor = useAnchor();
      return (
        <>
          <div ref={anchor} />
          <ActionBar.Root
            open
            anchor={anchor}
            aria-label='Bulk actions'
            onFocus={onFocus}
            onBlur={onBlur}
          >
            <ActionBar.Action>Remove</ActionBar.Action>
          </ActionBar.Root>
          <button type='button'>After</button>
        </>
      );
    }
    await render(<Bar />);

    await click(query.button('Remove'));
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).not.toHaveBeenCalled();

    await click(query.button('After'));
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  describe('with a menu', () => {
    function ChangeRole() {
      const [selected, setSelected] = React.useState(true);
      const selectAllRef = React.useRef<HTMLInputElement>(null);
      return (
        <>
          <input
            ref={selectAllRef}
            type='checkbox'
            aria-label='Select all'
          />
          <ActionBar.Root
            open={selected}
            anchor={selectAllRef}
            aria-label='Bulk actions'
            finalFocus={selectAllRef}
          >
            <Menu.Root>
              <Menu.Trigger render={<ActionBar.Action />}>Change role</Menu.Trigger>
              <Menu.Popup>
                <Menu.Item
                  label='Admin'
                  onClick={() => setSelected(false)}
                >
                  <Menu.Label>Admin</Menu.Label>
                </Menu.Item>
              </Menu.Popup>
            </Menu.Root>
            <ActionBar.Action>Remove</ActionBar.Action>
          </ActionBar.Root>
          <button type='button'>After</button>
        </>
      );
    }

    it('sends focus to finalFocus when a menu item closes the bar', async () => {
      await render(<ChangeRole />);
      await click(query.checkbox('Select all'));
      await press.Tab();
      await press.Enter();
      await query.menuitem.wait('Admin');
      await press.Enter();
      await waitFor(() => expect(query.checkbox('Select all')).toHaveFocus());
      await waitFor(() => expect(query.toolbar.maybe.hidden()).not.toBeInTheDocument());
    });

    it('lets Tab leave an open menu and Shift+Tab come back to the bar', async () => {
      await render(<ChangeRole />);
      await click(query.checkbox('Select all'));
      await press.Tab();
      await press.Enter();
      await query.menuitem.wait('Admin');
      await press.Tab();
      await waitFor(() => expect(query.button('After')).toHaveFocus());
      await press.ShiftTab();
      expect(query.button('Change role')).toHaveFocus();
    });
  });

  describe('with a confirmation dialog beside the bar', () => {
    function ConfirmRemove() {
      const [selected, setSelected] = React.useState(true);
      const handle = React.useMemo(() => Dialog.createDialogHandle(), []);
      const selectRef = React.useRef<HTMLInputElement>(null);
      return (
        <>
          <input
            ref={selectRef}
            type='checkbox'
            aria-label='Select Kyle'
          />
          <ActionBar.Root
            open={selected}
            anchor={selectRef}
            aria-label='Bulk actions'
            finalFocus={selectRef}
          >
            <Dialog.Trigger
              handle={handle}
              render={<ActionBar.Action color='negative' />}
            >
              Remove
            </Dialog.Trigger>
          </ActionBar.Root>
          <Dialog.Root
            handle={handle}
            role='alertdialog'
          >
            <Dialog.Popup finalFocus={() => (selected ? undefined : selectRef.current)}>
              <Dialog.Close>Cancel</Dialog.Close>
              <Dialog.Close onClick={() => setSelected(false)}>Confirm</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        </>
      );
    }

    it('returns focus to the bar when the dialog is cancelled', async () => {
      await render(<ConfirmRemove />);
      await click(query.checkbox('Select Kyle'));
      await press.Tab();
      await press.Enter();
      await click(await query.button.wait('Cancel'));
      await waitFor(() => expect(query.button('Remove')).toHaveFocus());
    });

    it('sends focus to finalFocus when the dialog confirms', async () => {
      await render(<ConfirmRemove />);
      await click(query.checkbox('Select Kyle'));
      await press.Tab();
      await press.Enter();
      await click(await query.button.wait('Confirm'));
      await waitFor(() => expect(query.checkbox('Select Kyle')).toHaveFocus());
    });
  });
});
