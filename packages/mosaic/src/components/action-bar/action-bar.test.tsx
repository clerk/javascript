import * as stylex from '@stylexjs/stylex';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MosaicProvider } from '../../mosaic-provider';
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
  it('localizes the dismiss action', () => {
    render(
      <MosaicProvider localization={{ overrides: { 'actionBar.dismiss': 'Effacer la sélection' } }}>
        <BulkActions />
      </MosaicProvider>,
    );
    expect(screen.getByRole('button', { name: 'Effacer la sélection' })).toBeInTheDocument();
  });

  it('renders a labelled toolbar tied to its table and described by its count', () => {
    render(<BulkActions />);
    const bar = screen.getByRole('toolbar', { name: 'Bulk actions' });
    expect(bar).toHaveClass('cl-action-bar');
    expect(bar).toHaveAttribute('data-open', 'true');
    expect(bar).not.toHaveAttribute('data-starting-style');
    expect(bar.style.transition).toBe('');
    expect(bar).toHaveAttribute('aria-controls', 'members');
    expect(bar).toHaveAttribute('aria-orientation', 'horizontal');
    expect(bar).toHaveAccessibleDescription('3 selected');
    expect(screen.getAllByRole('separator')).toHaveLength(2);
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
    render(<App />);

    expect(screen.getByTestId('container')).toContainElement(
      await screen.findByRole('toolbar', { name: 'Bulk actions' }),
    );
  });

  it('renders nothing while closed', () => {
    render(<BulkActions open={false} />);
    expect(screen.queryByRole('toolbar', { hidden: true })).not.toBeInTheDocument();
  });

  it('announces the bar opening, then selection changes, from outside the bar', () => {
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
    const { rerender } = render(<Selection count={0} />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('');
    expect(status.closest('[role="toolbar"]')).toBeNull();

    rerender(<Selection count={1} />);
    expect(status).toHaveTextContent('1 selected, bulk actions follow the table');

    rerender(<Selection count={3} />);
    expect(status).toHaveTextContent(/^3 selected$/);

    rerender(<Selection count={0} />);
    expect(status).toHaveTextContent('');

    rerender(<Selection count={2} />);
    expect(status).toHaveTextContent('2 selected, bulk actions follow the table');
  });

  it('positions against the viewport so a clipping portal container cannot cut it off', () => {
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
    render(<Clipped />);
    expect(screen.getByRole('toolbar', { name: 'Bulk actions' }).parentElement).toHaveStyle({ position: 'fixed' });
  });

  it('styles the positioner independently from the bar', () => {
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
    render(<Positioned />);
    expect(screen.getByRole('toolbar', { name: 'Bulk actions' }).parentElement).toHaveClass(
      ...(stylex.props(testStyles.positioner).className as string).split(' '),
    );
  });

  it('is a single tab stop', async () => {
    const user = userEvent.setup();
    render(<BulkActions />);
    await user.click(screen.getByRole('checkbox', { name: 'Select Kyle' }));
    await user.tab();
    expect(screen.getByRole('button', { name: 'Change role' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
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
    const user = userEvent.setup();
    render(<WithPlainControl />);
    screen.getByRole('button', { name: 'Change role' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Plain' })).not.toHaveAttribute('tabindex');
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
    const user = userEvent.setup();
    render(<WithDisabledAction />);
    screen.getByRole('button', { name: 'Change role' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: 'Change role' })).toHaveFocus();
  });

  it('moves between controls with the arrow keys, wrapping at the ends', async () => {
    const user = userEvent.setup();
    render(<BulkActions />);
    await user.click(screen.getByRole('checkbox', { name: 'Select Kyle' }));
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Clear selection' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Change role' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: 'Clear selection' })).toHaveFocus();
  });

  it('returns to the last focused control when tabbed back into', async () => {
    const user = userEvent.setup();
    render(<BulkActions />);
    await user.click(screen.getByRole('checkbox', { name: 'Select Kyle' }));
    await user.tab();
    await user.keyboard('{ArrowRight}');
    await user.tab({ shift: true });
    await user.tab();
    expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus();
  });

  it('leaves Home and End alone', async () => {
    const user = userEvent.setup();
    render(<BulkActions />);
    screen.getByRole('button', { name: 'Remove' }).focus();
    await user.keyboard('{Home}{End}');
    expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus();
  });

  it('leaves arrow keys inside a portalled menu to the menu', async () => {
    const user = userEvent.setup();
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
    render(<WithMenu />);
    await user.click(screen.getByRole('button', { name: 'Change role' }));
    const item = await screen.findByRole('menuitem', { name: 'Admin' });
    item.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Remove' })).not.toHaveFocus();
  });

  it('sends focus to finalFocus when the bar closes around it', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [open, setOpen] = React.useState(true);
      return (
        <BulkActions
          open={open}
          onDismiss={() => setOpen(false)}
        />
      );
    }
    render(<Harness />);
    const checkbox = screen.getByRole('checkbox', { name: 'Select Kyle' });
    await user.click(checkbox);
    await user.tab();
    await user.keyboard('{ArrowLeft}{Enter}');
    await waitFor(() => expect(checkbox).toHaveFocus());
  });

  it('resolves a function finalFocus when it closes', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [open, setOpen] = React.useState(true);
      return (
        <>
          <button type='button'>Next row</button>
          <ActionBar.Root
            open={open}
            anchor={useAnchor()}
            aria-label='Bulk actions'
            finalFocus={() => screen.getByRole('button', { name: 'Next row' })}
          >
            <ActionBar.Dismiss onClick={() => setOpen(false)} />
          </ActionBar.Root>
        </>
      );
    }
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Next row' }));
    await user.tab();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next row' })).toHaveFocus());
  });

  it('dismisses with a labelled button', async () => {
    const onDismiss = vi.fn();
    render(<BulkActions onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
  it('renders the dismiss button neutral unless given a color', () => {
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
    render(<Dismissals />);
    expect(screen.getByRole('button', { name: 'Clear selection' })).toHaveAttribute('data-color', 'neutral');
    expect(screen.getByRole('button', { name: 'Discard' })).toHaveAttribute('data-color', 'primary');
  });

  it('styles a negative action as destructive', () => {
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
    render(<Destructive />);
    const destructive = (stylex.props(styles.destructive).className ?? '').split(' ');
    expect(destructive.length).toBeGreaterThan(0);
    for (const name of ['Remove', 'Delete']) {
      expect(screen.getByRole('button', { name })).toHaveClass(...destructive);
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

    it('marks the action busy and announces its pending label', () => {
      render(<SaveDraft isPending />);
      expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('aria-busy', 'true');
      expect(screen.getByRole('progressbar', { name: 'Saving' })).toBeInTheDocument();
    });

    it('keeps focus and its roving tab stop while pending', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<SaveDraft isPending={false} />);
      const save = screen.getByRole('button', { name: 'Save' });
      save.focus();
      rerender(<SaveDraft isPending />);
      expect(save).toHaveFocus();
      expect(save).toHaveAttribute('tabindex', '0');
      expect(screen.getByRole('button', { name: 'Discard changes' })).toHaveAttribute('tabindex', '-1');
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Discard changes' })).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(save).toHaveFocus();
    });

    it('ignores clicks, Enter and Space while pending', async () => {
      const onSave = vi.fn();
      const user = userEvent.setup();
      render(
        <SaveDraft
          isPending
          onSave={onSave}
        />,
      );
      const save = screen.getByRole('button', { name: 'Save' });
      await user.click(save);
      save.focus();
      await user.keyboard('{Enter}[Space]');
      expect(onSave).not.toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('does not submit an enclosing form', async () => {
      const onSave = vi.fn();
      const user = userEvent.setup();
      render(
        <SaveDraft
          isPending={false}
          onSave={onSave}
        />,
      );
      await user.click(screen.getByRole('button', { name: 'Save' }));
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
    const user = userEvent.setup();
    render(<Bar />);

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'After' }));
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
      const user = userEvent.setup();
      render(<ChangeRole />);
      await user.click(screen.getByRole('checkbox', { name: 'Select all' }));
      await user.tab();
      await user.keyboard('{Enter}');
      await screen.findByRole('menuitem', { name: 'Admin' });
      await user.keyboard('{Enter}');
      await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Select all' })).toHaveFocus());
      await waitFor(() => expect(screen.queryByRole('toolbar', { hidden: true })).not.toBeInTheDocument());
    });

    it('lets Tab leave an open menu and Shift+Tab come back to the bar', async () => {
      const user = userEvent.setup();
      render(<ChangeRole />);
      await user.click(screen.getByRole('checkbox', { name: 'Select all' }));
      await user.tab();
      await user.keyboard('{Enter}');
      await screen.findByRole('menuitem', { name: 'Admin' });
      await user.tab();
      await waitFor(() => expect(screen.getByRole('button', { name: 'After' })).toHaveFocus());
      await user.tab({ shift: true });
      expect(screen.getByRole('button', { name: 'Change role' })).toHaveFocus();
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
      const user = userEvent.setup();
      render(<ConfirmRemove />);
      await user.click(screen.getByRole('checkbox', { name: 'Select Kyle' }));
      await user.tab();
      await user.keyboard('{Enter}');
      await user.click(await screen.findByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus());
    });

    it('sends focus to finalFocus when the dialog confirms', async () => {
      const user = userEvent.setup();
      render(<ConfirmRemove />);
      await user.click(screen.getByRole('checkbox', { name: 'Select Kyle' }));
      await user.tab();
      await user.keyboard('{Enter}');
      await user.click(await screen.findByRole('button', { name: 'Confirm' }));
      await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Select Kyle' })).toHaveFocus());
    });
  });
});
