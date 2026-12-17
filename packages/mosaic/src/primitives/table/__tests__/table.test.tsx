import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { DirectionProvider } from '../../direction-provider';
import { Menu } from '../../menu';
import { axe } from '../../test-utils/axe';
import {
  Table,
  type TableBodyProps,
  type TableReorderEvent,
  type TableRootProps,
  type TableRowProps,
  type TableSort,
} from '../index';

afterEach(() => cleanup());

type Log = { id: string; message: string; children?: Log[] };

const LOGS: Log[] = [
  {
    id: 'a',
    message: 'Alpha',
    children: [
      { id: 'a1', message: 'Alpha one' },
      { id: 'a2', message: 'Alpha two' },
    ],
  },
  { id: 'b', message: 'Bravo' },
  { id: 'c', message: 'Charlie' },
];

const FLAT_LOGS = LOGS.map(({ id, message }) => ({ id, message }));

const LOGS_WITH_GRANDCHILDREN: Log[] = [
  {
    id: 'a',
    message: 'Alpha',
    children: [{ id: 'a1', message: 'Alpha one', children: [{ id: 'a1x', message: 'Alpha one retry' }] }],
  },
  { id: 'b', message: 'Bravo' },
];

const toValue = (log: Log) => log.id;
const toChildren = (log: Log) => log.children;

function LogsTable({
  items = FLAT_LOGS,
  tree = false,
  rowProps,
  renderEmptyState,
  onReorder,
  dragMessages,
  sortable = false,
  ...rootProps
}: TableRootProps &
  Pick<TableBodyProps<Log>, 'onReorder' | 'dragMessages'> & {
    items?: Log[];
    tree?: boolean;
    rowProps?: (log: Log) => TableRowProps;
    renderEmptyState?: () => ReactNode;
    sortable?: boolean;
  }) {
  const selectable = (rootProps.selectionMode ?? 'none') !== 'none';
  return (
    <>
      <button type='button'>Before</button>
      <Table.Root
        aria-label='Logs'
        {...rootProps}
      >
        <Table.Header>
          {selectable ? (
            <Table.Column>
              <Table.SelectionCheckbox aria-label='Select all' />
            </Table.Column>
          ) : null}
          <Table.Column
            value='message'
            sortable={sortable}
            rowHeader
          >
            Message
          </Table.Column>
          <Table.Column>Actions</Table.Column>
        </Table.Header>
        <Table.Body
          items={items}
          itemToStringValue={toValue}
          onReorder={onReorder}
          dragMessages={dragMessages}
          itemToChildren={tree ? toChildren : undefined}
          renderEmptyState={renderEmptyState}
        >
          {log => (
            <Table.Row {...rowProps?.(log)}>
              {selectable ? (
                <Table.Cell>
                  <Table.SelectionCheckbox aria-label='Select' />
                </Table.Cell>
              ) : null}
              <Table.Cell>
                <Table.ExpandButton aria-label='Expand' />
                {log.message}
              </Table.Cell>
              <Table.Cell>
                {onReorder ? (
                  <Table.DragHandle aria-label='Move' />
                ) : (
                  <button type='button'>{`Copy ${log.message}`}</button>
                )}
              </Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
      <button type='button'>After</button>
    </>
  );
}

const row = (name: string) => {
  const tableRow = screen.getByText(name).closest('tr');
  if (!tableRow) {
    throw new Error(`No row for ${name}`);
  }
  return tableRow;
};
const firstCell = (name: string) => row(name).cells[0];
const checkbox = (name: string) => screen.getByRole('checkbox', { name: `Select ${name}` });
const focused = () => document.activeElement;

async function tabIntoTable(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Before' }));
  await user.tab();
}

describe('Table', () => {
  describe('role', () => {
    it('is a plain table with no tab stops when nothing is interactive', () => {
      render(<LogsTable />);

      expect(screen.getByRole('table', { name: 'Logs' })).not.toHaveAttribute('role');
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
      expect(row('Alpha')).not.toHaveAttribute('tabindex');
      expect(screen.getByRole('button', { name: 'Copy Alpha' })).not.toHaveAttribute('tabindex');
    });

    it('is a grid when rows can be selected', () => {
      render(<LogsTable selectionMode='multiple' />);

      expect(screen.getByRole('grid', { name: 'Logs' })).toBeInTheDocument();
    });

    it('is a grid when a row has an action', () => {
      render(<LogsTable rowProps={log => (log.id === 'b' ? { onClick: () => {} } : {})} />);

      expect(screen.getByRole('grid', { name: 'Logs' })).toBeInTheDocument();
    });

    it('is a treegrid when rows can expand', () => {
      render(
        <LogsTable
          items={LOGS}
          tree
        />,
      );

      expect(screen.getByRole('treegrid', { name: 'Logs' })).toBeInTheDocument();
    });
  });

  describe('labels', () => {
    it('labels each row by its row header cell', () => {
      render(<LogsTable selectionMode='multiple' />);

      expect(screen.getByRole('rowheader', { name: 'Bravo' })).toBe(firstCell('Bravo').nextElementSibling);
      expect(row('Bravo')).toHaveAccessibleName('Bravo');
    });

    it('names the selection checkboxes from their aria-label and the row header', () => {
      render(<LogsTable selectionMode='multiple' />);

      expect(screen.getByRole('checkbox', { name: 'Select all' })).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Select Bravo' })).toBeInTheDocument();
    });

    it('names the expand button from its aria-label and the row header, and reports its state', async () => {
      const user = userEvent.setup();
      render(
        <LogsTable
          items={LOGS}
          tree
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Expand Alpha' }));

      expect(screen.getByRole('button', { name: 'Expand Alpha' })).toHaveAttribute('aria-expanded', 'true');
    });

    it('adds no text of its own to the checkbox and expand button names', () => {
      render(
        <Table.Root
          aria-label='Logs'
          selectionMode='multiple'
        >
          <Table.Header>
            <Table.Column>
              <Table.SelectionCheckbox />
            </Table.Column>
            <Table.Column rowHeader>Message</Table.Column>
          </Table.Header>
          <Table.Body
            items={LOGS}
            itemToStringValue={toValue}
            itemToChildren={toChildren}
          >
            {log => (
              <Table.Row>
                <Table.Cell>
                  <Table.SelectionCheckbox />
                </Table.Cell>
                <Table.Cell>
                  <Table.ExpandButton />
                  {log.message}
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>,
      );

      const [selectAll, selectAlpha] = screen.getAllByRole('checkbox');
      expect(selectAll).toHaveAccessibleName('');
      expect(selectAlpha).toHaveAccessibleName('Alpha');
      expect(screen.getByRole('button')).toHaveAccessibleName('Alpha');
    });
  });

  describe('row actions', () => {
    it('calls onClick when the row is clicked, but not from a nested control or portaled content', async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(<LogsTable rowProps={() => ({ onClick })} />);

      await user.click(screen.getByRole('button', { name: 'Copy Bravo' }));
      expect(onClick).not.toHaveBeenCalled();

      await user.click(screen.getByText('Bravo'));
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('ignores clicks from custom controls and editable content inside the row', async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(
        <Table.Root aria-label='Logs'>
          <Table.Body
            items={FLAT_LOGS}
            itemToStringValue={toValue}
          >
            {log => (
              <Table.Row onClick={onClick}>
                <Table.Cell>
                  <span
                    role='switch'
                    aria-checked='false'
                    tabIndex={0}
                  >{`Mute ${log.message}`}</span>
                  <span
                    contentEditable
                    suppressContentEditableWarning
                    data-testid={`${log.id}-note`}
                  >
                    note
                  </span>
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>,
      );

      await user.click(screen.getByRole('switch', { name: 'Mute Alpha' }));
      await user.click(screen.getByTestId('a-note'));

      expect(onClick).not.toHaveBeenCalled();
    });

    it('ignores clicks from portaled content rendered inside the row', async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(
        <Table.Root aria-label='Logs'>
          <Table.Body
            items={FLAT_LOGS.slice(0, 1)}
            itemToStringValue={toValue}
          >
            {() => (
              <Table.Row onClick={onClick}>
                <Table.Cell>
                  <Menu.Root>
                    <Menu.Trigger>Actions</Menu.Trigger>
                    <Menu.Portal>
                      <Menu.Positioner>
                        <Menu.Popup>
                          <Menu.Item label='Archive'>Archive</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.Root>
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>,
      );

      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Archive' }));

      expect(onClick).not.toHaveBeenCalled();
    });

    it('runs the action with Enter on a focused row or cell', async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(<LogsTable rowProps={() => ({ onClick })} />);

      await tabIntoTable(user);
      expect(row('Alpha')).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(onClick).toHaveBeenCalledTimes(1);

      await user.keyboard('{ArrowRight}');
      expect(firstCell('Alpha')).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(onClick).toHaveBeenCalledTimes(2);
    });

    it('follows href with the same modifier keys, target, rel and download', async () => {
      const user = userEvent.setup();
      const clicks: Array<{ href: string; target: string; rel: string; download: string | null; meta: boolean }> = [];
      const onDocumentClick = (event: MouseEvent) => {
        if (event.target instanceof HTMLAnchorElement) {
          event.preventDefault();
          clicks.push({
            href: event.target.getAttribute('href') ?? '',
            target: event.target.target,
            rel: event.target.rel,
            download: event.target.getAttribute('download'),
            meta: event.metaKey,
          });
        }
      };
      document.addEventListener('click', onDocumentClick);
      render(
        <LogsTable
          rowProps={log =>
            log.id === 'a'
              ? { href: '/logs/a' }
              : { href: `/logs/${log.id}`, target: '_blank', rel: 'noreferrer', download: 'log.json' }
          }
        />,
      );

      await user.click(screen.getByText('Alpha'));
      await user.keyboard('{Meta>}');
      await user.click(screen.getByText('Alpha'));
      await user.keyboard('{/Meta}');
      await user.click(screen.getByText('Bravo'));
      document.removeEventListener('click', onDocumentClick);

      expect(clicks).toEqual([
        { href: '/logs/a', target: '', rel: '', download: null, meta: false },
        { href: '/logs/a', target: '', rel: '', download: null, meta: true },
        { href: '/logs/b', target: '_blank', rel: 'noreferrer', download: 'log.json', meta: false },
      ]);
    });

    it('does not follow href when onClick prevents default', async () => {
      const user = userEvent.setup();
      const onDocumentClick = vi.fn((event: MouseEvent) => event.preventDefault());
      document.addEventListener('click', onDocumentClick);
      render(<LogsTable rowProps={() => ({ href: '/logs', onClick: event => event.preventDefault() })} />);

      await user.click(screen.getByText('Alpha'));
      document.removeEventListener('click', onDocumentClick);

      expect(onDocumentClick).toHaveBeenCalledTimes(1);
    });

    it('does not run the action of a disabled row and skips it in keyboard navigation', async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(<LogsTable rowProps={log => ({ onClick, disabled: log.id === 'b' })} />);

      expect(row('Bravo')).toHaveAttribute('aria-disabled', 'true');
      await user.click(screen.getByText('Bravo'));
      expect(onClick).not.toHaveBeenCalled();

      await tabIntoTable(user);
      await user.keyboard('{ArrowDown}');
      expect(row('Charlie')).toHaveFocus();
    });
  });

  describe('selection', () => {
    it('toggles selection with the checkbox', async () => {
      const user = userEvent.setup();
      render(<LogsTable selectionMode='multiple' />);

      await user.click(checkbox('Alpha'));
      expect(checkbox('Alpha')).toBeChecked();
      expect(row('Alpha')).toHaveAttribute('aria-selected', 'true');
      expect(row('Bravo')).toHaveAttribute('aria-selected', 'false');

      await user.click(checkbox('Alpha'));
      expect(row('Alpha')).toHaveAttribute('aria-selected', 'false');
    });

    it('toggles selection with Space and selects a range with Shift+Space', async () => {
      const user = userEvent.setup();
      render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      await user.keyboard(' ');
      expect(row('Alpha')).toHaveAttribute('aria-selected', 'true');

      await user.keyboard('{ArrowDown}{ArrowDown}{Shift>} {/Shift}');
      expect(row('Bravo')).toHaveAttribute('aria-selected', 'true');
      expect(row('Charlie')).toHaveAttribute('aria-selected', 'true');
    });

    it('selects a range with Shift-click on a checkbox', async () => {
      const user = userEvent.setup();
      render(<LogsTable selectionMode='multiple' />);

      await user.click(checkbox('Alpha'));
      await user.keyboard('{Shift>}');
      await user.click(checkbox('Charlie'));
      await user.keyboard('{/Shift}');

      expect(checkbox('Bravo')).toBeChecked();
    });

    it('toggles selection on row click when the row has no action', async () => {
      const user = userEvent.setup();
      render(<LogsTable selectionMode='multiple' />);

      await user.click(screen.getByText('Bravo'));

      expect(checkbox('Bravo')).toBeChecked();
    });

    it('runs the action on click until a row is selected, then toggles selection', async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(
        <LogsTable
          selectionMode='multiple'
          rowProps={() => ({ onClick })}
        />,
      );

      await user.click(screen.getByText('Alpha'));
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(checkbox('Alpha')).not.toBeChecked();

      await user.click(checkbox('Alpha'));
      await user.click(screen.getByText('Bravo'));
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(checkbox('Bravo')).toBeChecked();

      await user.keyboard('{Enter}');
      expect(onClick).toHaveBeenCalledTimes(2);
    });

    it('does not select a disabled row, including in a range', async () => {
      const user = userEvent.setup();
      render(
        <LogsTable
          selectionMode='multiple'
          rowProps={log => ({ disabled: log.id === 'b' })}
        />,
      );

      expect(checkbox('Bravo')).toBeDisabled();
      expect(row('Bravo')).not.toHaveAttribute('aria-selected');
      await user.click(screen.getByText('Bravo'));
      expect(checkbox('Bravo')).not.toBeChecked();

      await user.click(checkbox('Alpha'));
      await user.keyboard('{Shift>}');
      await user.click(checkbox('Charlie'));
      await user.keyboard('{/Shift}');
      expect(checkbox('Charlie')).toBeChecked();
      expect(checkbox('Bravo')).not.toBeChecked();
    });

    it('drives the select-all checkbox from the selectable rows', async () => {
      const user = userEvent.setup();
      render(
        <LogsTable
          selectionMode='multiple'
          rowProps={log => ({ disabled: log.id === 'b' })}
        />,
      );
      const selectAll = screen.getByRole('checkbox', { name: 'Select all' });

      expect(selectAll).not.toBeChecked();
      await user.click(checkbox('Alpha'));
      expect(selectAll).toHaveProperty('indeterminate', true);

      await user.click(selectAll);
      expect(selectAll).toBeChecked();
      expect(selectAll).toHaveProperty('indeterminate', false);
      expect(checkbox('Charlie')).toBeChecked();
      expect(checkbox('Bravo')).not.toBeChecked();

      await user.click(selectAll);
      expect(checkbox('Alpha')).not.toBeChecked();
    });

    it('replaces the selection in single mode and hides select all', async () => {
      const user = userEvent.setup();
      render(<LogsTable selectionMode='single' />);

      expect(screen.queryByRole('checkbox', { name: 'Select all' })).not.toBeInTheDocument();
      await user.click(checkbox('Alpha'));
      await user.click(checkbox('Bravo'));

      expect(checkbox('Alpha')).not.toBeChecked();
      expect(checkbox('Bravo')).toBeChecked();
    });

    it('selects all with Ctrl+A and clears with Escape', async () => {
      const user = userEvent.setup();
      const onKeyDown = vi.fn();
      const onDocumentKeyDown = (event: KeyboardEvent) => onKeyDown(event.key);
      document.addEventListener('keydown', onDocumentKeyDown);
      onTestFinished(() => document.removeEventListener('keydown', onDocumentKeyDown));
      render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      await user.keyboard('{Control>}a{/Control}');
      expect(screen.getAllByRole('checkbox').every(box => box instanceof HTMLInputElement && box.checked)).toBe(true);

      await user.keyboard('{Escape}');
      expect(screen.getAllByRole('checkbox').some(box => box instanceof HTMLInputElement && box.checked)).toBe(false);
      expect(onKeyDown).not.toHaveBeenCalledWith('Escape');

      await user.keyboard('{Escape}');
      expect(onKeyDown).toHaveBeenCalledWith('Escape');
    });

    it('keeps the selection when a widget handles Escape', async () => {
      const user = userEvent.setup();
      render(
        <Table.Root
          aria-label='Logs'
          selectionMode='multiple'
          defaultSelection={['a']}
        >
          <Table.Body
            items={FLAT_LOGS}
            itemToStringValue={toValue}
          >
            {log => (
              <Table.Row>
                <Table.Cell>{log.message}</Table.Cell>
                <Table.Cell>
                  <input
                    aria-label={`${log.message} note`}
                    onKeyDown={event => {
                      if (event.key === 'Escape') {
                        event.preventDefault();
                      }
                    }}
                  />
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>,
      );

      await user.tab();
      await user.keyboard('{ArrowRight}{ArrowRight}{F2}');
      expect(screen.getByRole('textbox', { name: 'Alpha note' })).toHaveFocus();
      await user.keyboard('{Escape}');

      expect(row('Alpha')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('textbox', { name: 'Alpha note' })).toHaveFocus();
    });

    it('starts from defaultSelection and reports changes', async () => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      render(
        <LogsTable
          selectionMode='multiple'
          defaultSelection={['c']}
          onSelectionChange={onSelectionChange}
        />,
      );

      expect(checkbox('Charlie')).toBeChecked();
      await user.click(checkbox('Alpha'));

      expect(onSelectionChange).toHaveBeenLastCalledWith(['c', 'a']);
      expect(checkbox('Alpha')).toBeChecked();
    });

    it('works with a controlled selection', async () => {
      const user = userEvent.setup();
      function Controlled() {
        const [selection, setSelection] = useState(['c']);
        return (
          <>
            <LogsTable
              selectionMode='multiple'
              selection={selection}
              onSelectionChange={setSelection}
            />
            <button
              type='button'
              onClick={() => setSelection([])}
            >
              Clear
            </button>
          </>
        );
      }
      render(<Controlled />);

      expect(checkbox('Charlie')).toBeChecked();
      await user.click(checkbox('Alpha'));
      expect(checkbox('Alpha')).toBeChecked();
      expect(checkbox('Charlie')).toBeChecked();

      await user.click(screen.getByRole('button', { name: 'Clear' }));
      expect(checkbox('Alpha')).not.toBeChecked();
      expect(checkbox('Charlie')).not.toBeChecked();
    });

    it('does not change a controlled selection on its own', async () => {
      const user = userEvent.setup();
      const onSelectionChange = vi.fn();
      render(
        <LogsTable
          selectionMode='multiple'
          selection={[]}
          onSelectionChange={onSelectionChange}
        />,
      );

      await user.click(checkbox('Alpha'));

      expect(onSelectionChange).toHaveBeenCalledWith(['a']);
      expect(checkbox('Alpha')).not.toBeChecked();
    });
  });

  describe('tree rows', () => {
    it('describes each row in the tree and renders children only when expanded', async () => {
      const user = userEvent.setup();
      render(
        <LogsTable
          items={LOGS}
          tree
        />,
      );

      expect(row('Alpha')).toHaveAttribute('aria-expanded', 'false');
      expect(row('Alpha')).toHaveAttribute('aria-level', '1');
      expect(row('Alpha')).toHaveAttribute('aria-posinset', '1');
      expect(row('Alpha')).toHaveAttribute('aria-setsize', '3');
      expect(row('Bravo')).not.toHaveAttribute('aria-expanded');
      expect(screen.queryByText('Alpha one')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Expand Bravo' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Expand Alpha' }));

      expect(row('Alpha')).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('button', { name: 'Expand Alpha' })).toHaveAttribute('aria-expanded', 'true');
      expect(row('Alpha two')).toHaveAttribute('aria-level', '2');
      expect(row('Alpha two')).toHaveAttribute('aria-posinset', '2');
      expect(row('Alpha two')).toHaveAttribute('aria-setsize', '2');
      expect(row('Alpha two').style.getPropertyValue('--table-row-depth')).toBe('1');
    });

    it('keeps the expand button out of the tab order and does not run the row action', async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(
        <LogsTable
          items={LOGS}
          tree
          rowProps={() => ({ onClick })}
        />,
      );

      expect(screen.getByRole('button', { name: 'Expand Alpha' })).toHaveAttribute('tabindex', '-1');
      await user.click(screen.getByRole('button', { name: 'Expand Alpha' }));

      expect(onClick).not.toHaveBeenCalled();
    });

    it('expands with the forward arrow, collapses with the back arrow and moves to the parent', async () => {
      const user = userEvent.setup();
      render(
        <LogsTable
          items={LOGS}
          tree
        />,
      );

      await tabIntoTable(user);
      await user.keyboard('{ArrowRight}');
      expect(row('Alpha')).toHaveAttribute('aria-expanded', 'true');
      expect(row('Alpha')).toHaveFocus();

      await user.keyboard('{ArrowRight}');
      expect(firstCell('Alpha')).toHaveFocus();
      await user.keyboard('{ArrowLeft}{ArrowDown}{ArrowDown}');
      expect(row('Alpha two')).toHaveFocus();

      await user.keyboard('{ArrowLeft}');
      expect(row('Alpha')).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(row('Alpha')).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByText('Alpha two')).not.toBeInTheDocument();
    });

    it.each(['ltr', 'rtl', undefined] as const)(
      'uses provider direction %s for expansion and navigation despite conflicting DOM direction',
      async direction => {
        const user = userEvent.setup();
        const content = (
          <LogsTable
            items={LOGS}
            tree
            dir={direction === 'rtl' ? 'ltr' : 'rtl'}
            style={{ direction: direction === 'rtl' ? 'ltr' : 'rtl' }}
          />
        );
        render(direction ? <DirectionProvider direction={direction}>{content}</DirectionProvider> : content);
        const forward = direction === 'rtl' ? '{ArrowLeft}' : '{ArrowRight}';
        const backward = direction === 'rtl' ? '{ArrowRight}' : '{ArrowLeft}';

        await tabIntoTable(user);
        await user.keyboard(forward);
        expect(row('Alpha')).toHaveAttribute('aria-expanded', 'true');
        expect(row('Alpha')).toHaveFocus();
        await user.keyboard(forward);
        expect(firstCell('Alpha')).toHaveFocus();
        await user.keyboard(forward);
        expect(screen.getByRole('button', { name: 'Copy Alpha' })).toHaveFocus();
        await user.keyboard(backward + backward + '{ArrowDown}');
        expect(row('Alpha one')).toHaveFocus();
        await user.keyboard(backward);
        expect(row('Alpha')).toHaveFocus();
        await user.keyboard(backward);
        expect(row('Alpha')).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByText('Alpha one')).not.toBeInTheDocument();
      },
    );

    it('updates navigation and expansion when provider direction changes', async () => {
      const user = userEvent.setup();
      const content = (direction: 'ltr' | 'rtl') => (
        <DirectionProvider direction={direction}>
          <LogsTable
            items={LOGS}
            tree
          />
        </DirectionProvider>
      );
      const { rerender } = render(content('ltr'));
      await tabIntoTable(user);
      rerender(content('rtl'));
      await user.keyboard('{ArrowLeft}');
      expect(row('Alpha')).toHaveAttribute('aria-expanded', 'true');
      await user.keyboard('{ArrowLeft}');
      expect(firstCell('Alpha')).toHaveFocus();
      rerender(content('ltr'));
      await user.keyboard('{ArrowLeft}{ArrowLeft}');
      expect(row('Alpha')).toHaveAttribute('aria-expanded', 'false');
    });

    it('starts from defaultExpanded and reports changes', async () => {
      const user = userEvent.setup();
      const onExpandedChange = vi.fn();
      render(
        <LogsTable
          items={LOGS}
          tree
          defaultExpanded={['a']}
          onExpandedChange={onExpandedChange}
        />,
      );

      expect(screen.getByText('Alpha one')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Expand Alpha' }));

      expect(onExpandedChange).toHaveBeenCalledWith([]);
      expect(screen.queryByText('Alpha one')).not.toBeInTheDocument();
    });

    it('works with controlled expanded state', async () => {
      const user = userEvent.setup();
      const onExpandedChange = vi.fn();
      const { rerender } = render(
        <LogsTable
          items={LOGS}
          tree
          expanded={[]}
          onExpandedChange={onExpandedChange}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Expand Alpha' }));
      expect(onExpandedChange).toHaveBeenCalledWith(['a']);
      expect(screen.queryByText('Alpha one')).not.toBeInTheDocument();

      rerender(
        <LogsTable
          items={LOGS}
          tree
          expanded={['a']}
          onExpandedChange={onExpandedChange}
        />,
      );
      expect(screen.getByText('Alpha one')).toBeInTheDocument();
    });

    it('hides grandchildren with their parent and keeps their expanded state', async () => {
      const user = userEvent.setup();
      render(
        <LogsTable
          items={LOGS_WITH_GRANDCHILDREN}
          tree
          defaultExpanded={['a', 'a1']}
        />,
      );

      expect(row('Alpha one retry')).toHaveAttribute('aria-level', '3');
      await user.click(screen.getByRole('button', { name: 'Expand Alpha' }));
      expect(screen.queryByText('Alpha one')).not.toBeInTheDocument();
      expect(screen.queryByText('Alpha one retry')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Expand Alpha' }));
      expect(screen.getByText('Alpha one retry')).toBeInTheDocument();
    });

    it('lets a row without loaded children expand when it is expandable', async () => {
      const user = userEvent.setup();
      const onExpandedChange = vi.fn();
      render(
        <LogsTable
          items={LOGS}
          tree
          rowProps={log => ({ expandable: log.id === 'b' })}
          onExpandedChange={onExpandedChange}
        />,
      );

      expect(row('Bravo')).toHaveAttribute('aria-expanded', 'false');
      expect(row('Charlie')).not.toHaveAttribute('aria-expanded');
      await user.click(screen.getByRole('button', { name: 'Expand Bravo' }));

      expect(onExpandedChange).toHaveBeenCalledWith(['b']);
      expect(row('Bravo')).toHaveAttribute('aria-expanded', 'true');
    });

    it('moves focus from a child row to its parent when the parent collapses', async () => {
      const user = userEvent.setup();
      render(
        <LogsTable
          items={LOGS}
          tree
          defaultExpanded={['a']}
        />,
      );

      await tabIntoTable(user);
      await user.keyboard('{ArrowDown}{ArrowDown}');
      expect(row('Alpha two')).toHaveFocus();
      await user.click(screen.getByRole('button', { name: 'Expand Alpha' }));

      expect(row('Alpha')).toHaveFocus();
    });
  });

  describe('reordering', () => {
    const handle = (name: string) => screen.getByRole('button', { name: `Move ${name}` });
    const names = () => screen.getAllByRole('rowheader').map(cell => cell.textContent);

    it('uses the current body callback and messages and returns to a plain table when reordering is removed', async () => {
      const user = userEvent.setup();
      const initial = vi.fn();
      const current = vi.fn();
      const { rerender } = render(<LogsTable onReorder={initial} />);
      rerender(
        <LogsTable
          onReorder={current}
          dragMessages={{ instructions: 'Move a log' }}
        />,
      );

      expect(screen.getByRole('grid')).toBeInTheDocument();
      expect(handle('Alpha')).toHaveAccessibleDescription('Move a log');
      await user.click(handle('Alpha'));
      await user.keyboard('{End}{Enter}');
      expect(current).toHaveBeenCalledOnce();
      expect(initial).not.toHaveBeenCalled();

      rerender(<LogsTable />);
      expect(screen.getByRole('table')).toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('announces a keyboard move and resumes grid navigation from the moved handle', async () => {
      const user = userEvent.setup();
      function Controlled() {
        const [items, setItems] = useState(FLAT_LOGS);
        return (
          <LogsTable
            items={items}
            onReorder={({ items }) => setItems(items)}
          />
        );
      }
      render(<Controlled />);
      const status = screen.getByRole('status');

      await tabIntoTable(user);
      await user.keyboard('{ArrowLeft}');
      expect(handle('Alpha')).toHaveFocus();
      expect(handle('Alpha')).toHaveAccessibleDescription(/arrow/i);
      await user.keyboard('{Enter}');
      expect(status).toHaveTextContent(/arrow/i);
      await user.keyboard('{ArrowDown}');
      expect(status).toHaveTextContent(/Bravo/);
      expect(row('Bravo')).toHaveAttribute('data-drop-position', 'after');
      expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
      await user.keyboard(' ');
      expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
      expect(status).toHaveTextContent(/moved|dropped/i);
      expect(handle('Alpha')).toHaveFocus();
      await user.keyboard('{ArrowUp}');
      expect(handle('Bravo')).toHaveFocus();
    });

    it('cancels with Escape before clearing the selection', async () => {
      const user = userEvent.setup();
      const onReorder = vi.fn();
      render(
        <LogsTable
          selectionMode='multiple'
          defaultSelection={['c']}
          onReorder={onReorder}
        />,
      );

      await tabIntoTable(user);
      await user.keyboard('{End}{ArrowLeft} {Home}');
      expect(row('Alpha')).toHaveAttribute('data-drop-position', 'before');
      await user.keyboard('{Escape}');
      expect(screen.getByRole('status')).toHaveTextContent(/cancel/i);
      expect(handle('Charlie')).toHaveFocus();
      expect(checkbox('Charlie')).toBeChecked();
      expect(onReorder).not.toHaveBeenCalled();
      await user.keyboard('{Escape}');
      expect(checkbox('Charlie')).not.toBeChecked();
    });

    it('moves the enabled selection together in display order', async () => {
      const user = userEvent.setup();
      const onReorder = vi.fn();
      const delta = { id: 'd', message: 'Delta' };
      render(
        <LogsTable
          items={[...FLAT_LOGS, delta]}
          rowProps={log => ({ disabled: log.id === 'b' })}
          selectionMode='multiple'
          defaultSelection={['c', 'b', 'a']}
          onReorder={onReorder}
        />,
      );

      expect(handle('Bravo')).toBeDisabled();
      await tabIntoTable(user);
      await user.keyboard('{ArrowLeft} {End}{Enter}');
      expect(onReorder).toHaveBeenCalledExactlyOnceWith({
        keys: ['a', 'c'],
        target: { key: 'd', dropPosition: 'after' },
        order: ['b', 'd', 'a', 'c'],
        items: [FLAT_LOGS[1], delta, FLAT_LOGS[0], FLAT_LOGS[2]],
      });
    });

    it.each(['ArrowUp', 'ArrowDown'])('gathers a split selection at the grabbed row on the first %s', async key => {
      const user = userEvent.setup();
      const onReorder = vi.fn();
      render(
        <LogsTable
          items={[...FLAT_LOGS, { id: 'd', message: 'Delta' }]}
          selectionMode='multiple'
          defaultSelection={['a', 'c']}
          onReorder={onReorder}
        />,
      );

      handle('Charlie').focus();
      await user.keyboard(`{Enter}{${key}}`);
      expect(screen.getByRole('status')).toHaveTextContent('Drop after Bravo');
      await user.keyboard('{Enter}');
      expect(onReorder).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ keys: ['a', 'c'], order: ['b', 'a', 'c', 'd'] }),
      );
    });

    it('returns the current records by reference when their contents change during a move', async () => {
      const user = userEvent.setup();
      const onReorder = vi.fn<(event: TableReorderEvent<Log>) => void>();
      const { rerender } = render(<LogsTable onReorder={onReorder} />);
      await user.click(handle('Alpha'));
      const updated = FLAT_LOGS.map(log => ({ ...log, message: log.message.toUpperCase() }));
      rerender(
        <LogsTable
          items={updated}
          onReorder={onReorder}
        />,
      );
      await user.keyboard('{End}{Enter}');

      const reordered = onReorder.mock.calls[0]?.[0].items;
      expect(reordered?.[0]).toBe(updated[1]);
      expect(reordered?.[1]).toBe(updated[2]);
      expect(reordered?.[2]).toBe(updated[0]);
    });

    it('lets two clicks move an unselected row and leaves the order up to the caller', async () => {
      const user = userEvent.setup();
      const onReorder = vi.fn();
      render(
        <LogsTable
          selectionMode='multiple'
          defaultSelection={['b']}
          onReorder={onReorder}
        />,
      );

      await user.click(handle('Charlie'));
      await user.click(screen.getByRole('button', { name: /before Alpha/i }));
      expect(onReorder).toHaveBeenCalledExactlyOnceWith({
        keys: ['c'],
        target: { key: 'a', dropPosition: 'before' },
        order: ['c', 'a', 'b'],
        items: [FLAT_LOGS[2], FLAT_LOGS[0], FLAT_LOGS[1]],
      });
      expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
      expect(checkbox('Bravo')).toBeChecked();
      expect(handle('Charlie')).toHaveFocus();
    });

    it('offers the insertion point after a disabled row and before the next enabled row', async () => {
      const user = userEvent.setup();
      const onReorder = vi.fn();
      render(
        <LogsTable
          rowProps={log => ({ disabled: log.id === 'b' })}
          onReorder={onReorder}
        />,
      );
      await user.click(handle('Alpha'));
      await user.keyboard('{ArrowDown}{Enter}');

      expect(onReorder).toHaveBeenCalledExactlyOnceWith({
        keys: ['a'],
        target: { key: 'c', dropPosition: 'before' },
        order: ['b', 'a', 'c'],
        items: [FLAT_LOGS[1], FLAT_LOGS[0], FLAT_LOGS[2]],
      });
    });

    it('keeps the outer gaps reachable when both end rows are disabled', async () => {
      const user = userEvent.setup();
      const onReorder = vi.fn();
      render(
        <LogsTable
          rowProps={log => ({ disabled: log.id !== 'b' })}
          onReorder={onReorder}
        />,
      );

      handle('Bravo').focus();
      await user.keyboard('{Enter}{Home}');
      expect(handle('Alpha')).toBeDisabled();
      expect(screen.getByRole('status')).toHaveTextContent('Drop before Alpha');
      await user.keyboard('{Enter}');
      expect(onReorder).toHaveBeenCalledWith(expect.objectContaining({ order: ['b', 'a', 'c'] }));

      await user.keyboard('{Enter}{End}');
      expect(handle('Charlie')).toBeDisabled();
      expect(screen.getByRole('status')).toHaveTextContent('Drop after Charlie');
      await user.keyboard('{Enter}');
      expect(onReorder).toHaveBeenLastCalledWith(expect.objectContaining({ order: ['a', 'c', 'b'] }));
    });

    it('allows a keyboard move after the pressed row disappears before dragging', async () => {
      const user = userEvent.setup();
      const onReorder = vi.fn();
      const { rerender } = render(<LogsTable onReorder={onReorder} />);

      await user.pointer({ keys: '[MouseLeft>]', target: handle('Alpha') });
      rerender(
        <LogsTable
          items={FLAT_LOGS.slice(1)}
          onReorder={onReorder}
        />,
      );
      await user.pointer({ keys: '[/MouseLeft]', target: document.body });

      handle('Bravo').focus();
      await user.keyboard('{Enter}{ArrowDown}{Enter}');
      expect(onReorder).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ order: ['c', 'b'] }));
      expect(handle('Bravo')).toHaveFocus();
    });

    it('cancels an active move when the available rows change', async () => {
      const user = userEvent.setup();
      const onReorder = vi.fn();
      const { rerender } = render(<LogsTable onReorder={onReorder} />);
      await user.click(handle('Alpha'));
      await user.keyboard('{End}');
      rerender(
        <LogsTable
          items={FLAT_LOGS.slice(0, 2)}
          onReorder={onReorder}
        />,
      );

      expect(screen.getByRole('status')).toHaveTextContent(/cancel/i);
      expect(handle('Alpha')).toHaveFocus();
      expect(onReorder).not.toHaveBeenCalled();
    });

    it('ignores a drop in the original position without running the row action', async () => {
      const user = userEvent.setup();
      const onReorder = vi.fn();
      const onClick = vi.fn();
      render(
        <LogsTable
          rowProps={() => ({ onClick })}
          onReorder={onReorder}
        />,
      );

      await user.click(handle('Alpha'));
      await user.keyboard('{Enter}');
      expect(onReorder).not.toHaveBeenCalled();
      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe('sorting', () => {
    const header = (name: string) => screen.getByRole('columnheader', { name });

    it('sorts ascending, then flips the direction on each click', async () => {
      const user = userEvent.setup();
      const onSortChange = vi.fn();
      render(
        <LogsTable
          sortable
          onSortChange={onSortChange}
        />,
      );

      expect(screen.getByRole('grid', { name: 'Logs' })).toBeInTheDocument();
      expect(header('Message')).toHaveAttribute('aria-sort', 'none');
      expect(header('Actions')).not.toHaveAttribute('aria-sort');

      await user.click(header('Message'));
      expect(onSortChange).toHaveBeenLastCalledWith({ column: 'message', direction: 'ascending' });
      expect(header('Message')).toHaveAttribute('aria-sort', 'ascending');
      expect(header('Message')).toHaveAttribute('data-sort-direction', 'ascending');

      await user.click(header('Message'));
      expect(onSortChange).toHaveBeenLastCalledWith({ column: 'message', direction: 'descending' });
      expect(header('Message')).toHaveAttribute('aria-sort', 'descending');

      await user.click(header('Actions'));
      expect(onSortChange).toHaveBeenCalledTimes(2);
    });

    it('does not sort when a control inside the header is clicked', async () => {
      const user = userEvent.setup();
      const onSortChange = vi.fn();
      render(
        <Table.Root
          aria-label='Logs'
          onSortChange={onSortChange}
        >
          <Table.Header>
            <Table.Column
              value='message'
              sortable
            >
              Message
              <button type='button'>Filter</button>
            </Table.Column>
          </Table.Header>
          <Table.Body
            items={FLAT_LOGS}
            itemToStringValue={toValue}
          >
            {log => (
              <Table.Row>
                <Table.Cell>{log.message}</Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>,
      );

      await user.click(screen.getByRole('button', { name: 'Filter' }));

      expect(onSortChange).not.toHaveBeenCalled();
    });

    it('starts ascending when another column was sorted', async () => {
      const user = userEvent.setup();
      const onSortChange = vi.fn();
      render(
        <LogsTable
          sortable
          defaultSort={{ column: 'status', direction: 'descending' }}
          onSortChange={onSortChange}
        />,
      );

      await user.click(header('Message'));

      expect(onSortChange).toHaveBeenCalledWith({ column: 'message', direction: 'ascending' });
    });

    it('sorts with Enter and Space on the focused column header', async () => {
      const user = userEvent.setup();
      render(<LogsTable sortable />);

      await tabIntoTable(user);
      await user.keyboard('{ArrowUp}');
      expect(header('Message')).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(header('Message')).toHaveAttribute('aria-sort', 'ascending');
      await user.keyboard(' ');
      expect(header('Message')).toHaveAttribute('aria-sort', 'descending');
    });

    it('works with a controlled sort', async () => {
      const user = userEvent.setup();
      function Controlled() {
        const [sort, setSort] = useState<TableSort | null>({ column: 'message', direction: 'descending' });
        return (
          <LogsTable
            sortable
            sort={sort}
            onSortChange={setSort}
          />
        );
      }
      render(<Controlled />);

      expect(header('Message')).toHaveAttribute('aria-sort', 'descending');
      await user.click(header('Message'));

      expect(header('Message')).toHaveAttribute('aria-sort', 'ascending');
    });
  });

  describe('empty state', () => {
    it('renders the empty content in one cell that spans every column', () => {
      render(
        <LogsTable
          items={[]}
          selectionMode='multiple'
          renderEmptyState={() => 'No logs'}
        />,
      );

      const cell = screen.getByText('No logs');
      expect(cell.tagName).toBe('TD');
      expect(cell).toHaveAttribute('colspan', '3');
      expect(screen.getByRole('checkbox', { name: 'Select all' })).toBeDisabled();
    });

    it('moves focus to the column headers when tabbing into an empty grid', async () => {
      const user = userEvent.setup();
      render(
        <LogsTable
          items={[]}
          selectionMode='multiple'
          renderEmptyState={() => 'No logs'}
        />,
      );

      await tabIntoTable(user);

      expect(screen.getByRole('checkbox', { name: 'Select all' })).not.toHaveFocus();
      expect(focused()).toBe(screen.getAllByRole('columnheader')[0]);
    });
  });

  describe('keyboard navigation', () => {
    it('has a single tab stop that starts on the first body row', async () => {
      const user = userEvent.setup();
      render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      expect(row('Alpha')).toHaveFocus();
      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    });

    it('moves between rows and cells with the arrow keys', async () => {
      const user = userEvent.setup();
      render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      await user.keyboard('{ArrowDown}');
      expect(row('Bravo')).toHaveFocus();
      await user.keyboard('{ArrowRight}');
      expect(checkbox('Bravo')).toHaveFocus();
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('rowheader', { name: 'Bravo' })).toHaveFocus();
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Copy Bravo' })).toHaveFocus();
      await user.keyboard('{ArrowRight}');
      expect(row('Bravo')).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Copy Bravo' })).toHaveFocus();
      await user.keyboard('{ArrowUp}{ArrowUp}');
      expect(focused()).toHaveTextContent('Actions');
    });

    it('moves from the first row to the first column header', async () => {
      const user = userEvent.setup();
      render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      await user.keyboard('{ArrowUp}');

      expect(screen.getByRole('checkbox', { name: 'Select all' })).toHaveFocus();
    });

    it('jumps with Home and End, and to the corners with Ctrl', async () => {
      const user = userEvent.setup();
      render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      await user.keyboard('{End}');
      expect(row('Charlie')).toHaveFocus();
      await user.keyboard('{Home}');
      expect(row('Alpha')).toHaveFocus();
      await user.keyboard('{ArrowRight}{End}');
      expect(screen.getByRole('button', { name: 'Copy Alpha' })).toHaveFocus();
      await user.keyboard('{Home}');
      expect(checkbox('Alpha')).toHaveFocus();
      await user.keyboard('{Control>}{End}{/Control}');
      expect(screen.getByRole('button', { name: 'Copy Charlie' })).toHaveFocus();
      await user.keyboard('{Control>}{Home}{/Control}');
      expect(screen.getByRole('checkbox', { name: 'Select all' })).toHaveFocus();
    });

    it('jumps to the last enabled row with Ctrl+End', async () => {
      const user = userEvent.setup();
      render(
        <LogsTable
          selectionMode='multiple'
          rowProps={log => ({ disabled: log.message === 'Charlie' })}
        />,
      );

      await tabIntoTable(user);
      await user.keyboard('{ArrowRight}{Control>}{End}{/Control}');

      expect(screen.getByRole('button', { name: 'Copy Bravo' })).toHaveFocus();
    });

    it('returns to the last focused item when tabbed back into', async () => {
      const user = userEvent.setup();
      render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      await user.keyboard('{ArrowDown}{ArrowRight}{ArrowRight}{ArrowRight}');
      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
      await user.tab({ shift: true });

      expect(screen.getByRole('button', { name: 'Copy Bravo' })).toHaveFocus();
    });

    it('enters a cell of several controls with Enter and leaves it with Escape', async () => {
      const user = userEvent.setup();
      render(
        <Table.Root
          aria-label='Logs'
          selectionMode='single'
        >
          <Table.Body
            items={FLAT_LOGS}
            itemToStringValue={toValue}
          >
            {log => (
              <Table.Row>
                <Table.Cell>
                  <button type='button'>{`Edit ${log.message}`}</button>
                  <button type='button'>{`Remove ${log.message}`}</button>
                </Table.Cell>
                <Table.Cell>
                  <input aria-label={`${log.message} note`} />
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>,
      );

      await user.tab();
      await user.keyboard('{ArrowRight}');
      const cell = focused();
      expect(cell).toContainElement(screen.getByRole('button', { name: 'Edit Alpha' }));
      await user.keyboard('{Enter}');
      expect(screen.getByRole('button', { name: 'Edit Alpha' })).toHaveFocus();
      await user.tab();
      expect(screen.getByRole('button', { name: 'Remove Alpha' })).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('button', { name: 'Remove Alpha' })).toHaveFocus();
      await user.keyboard('{Escape}');
      expect(cell).toHaveFocus();

      await user.keyboard('{ArrowRight}{F2}');
      const input = screen.getByRole('textbox', { name: 'Alpha note' });
      expect(input).toHaveFocus();
      await user.keyboard('hi{ArrowLeft}{ArrowDown}');
      expect(input).toHaveFocus();
      expect(input).toHaveValue('hi');
    });

    it('opens a cell menu with Enter and leaves its arrow keys alone', async () => {
      const user = userEvent.setup();
      render(
        <Table.Root
          aria-label='Logs'
          selectionMode='single'
        >
          <Table.Body
            items={FLAT_LOGS}
            itemToStringValue={toValue}
          >
            {log => (
              <Table.Row>
                <Table.Cell>
                  <Menu.Root>
                    <Menu.Trigger>{`${log.message} actions`}</Menu.Trigger>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item label='Archive'>Archive</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Root>
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>,
      );

      await user.tab();
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Alpha actions' })).toHaveFocus();
      await user.keyboard('{Enter}');
      const item = await screen.findByRole('menuitem', { name: 'Archive' });
      await waitFor(() => expect(item).toHaveFocus());
      await user.keyboard('{ArrowDown}');

      expect(screen.getByRole('menuitem', { name: 'Archive' })).toBeInTheDocument();
    });

    it('lets a menu in a cell close on Escape before leaving the cell', async () => {
      const user = userEvent.setup();
      render(
        <Table.Root
          aria-label='Logs'
          selectionMode='single'
        >
          <Table.Body
            items={FLAT_LOGS}
            itemToStringValue={toValue}
          >
            {log => (
              <Table.Row>
                <Table.Cell>
                  <Menu.Root>
                    <Menu.Trigger>{`${log.message} actions`}</Menu.Trigger>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item label='Archive'>Archive</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Root>
                  <button type='button'>{`Copy ${log.message}`}</button>
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>,
      );

      await user.tab();
      await user.keyboard('{ArrowRight}{Enter}');
      expect(screen.getByRole('button', { name: 'Alpha actions' })).toHaveFocus();
      await user.keyboard('{Enter}');
      await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Archive' })).toHaveFocus());
      await user.keyboard('{Escape}');

      await waitFor(() => expect(screen.queryByRole('menuitem', { name: 'Archive' })).not.toBeInTheDocument());
      expect(screen.getByRole('button', { name: 'Alpha actions' })).toHaveFocus();
      await user.keyboard('{Escape}');
      expect(focused()).toBe(screen.getByRole('button', { name: 'Alpha actions' }).closest('td'));
    });

    it('moves focus to the nearest row when the focused row is removed', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      await user.keyboard('{End}');
      expect(row('Charlie')).toHaveFocus();
      rerender(
        <LogsTable
          selectionMode='multiple'
          items={FLAT_LOGS.slice(0, 2)}
        />,
      );

      await waitFor(() => expect(row('Bravo')).toHaveFocus());
      await user.keyboard('{ArrowUp}');
      expect(row('Alpha')).toHaveFocus();
    });

    it('leaves focus outside the table when a row is removed', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      await user.keyboard('{End}');
      await user.click(screen.getByRole('button', { name: 'After' }));
      rerender(
        <LogsTable
          selectionMode='multiple'
          items={FLAT_LOGS.slice(0, 2)}
        />,
      );

      await new Promise(resolve => setTimeout(resolve, 0));
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    });

    it('leaves focus alone when navigation comes back after focus left', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      rerender(<LogsTable selectionMode='none' />);
      screen.getByRole('button', { name: 'After' }).focus();
      rerender(<LogsTable selectionMode='multiple' />);

      await new Promise(resolve => setTimeout(resolve, 0));
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    });

    it('keeps the tab stop on the same row when navigation comes back', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      await user.keyboard('{End}');
      rerender(<LogsTable selectionMode='none' />);
      rerender(<LogsTable selectionMode='multiple' />);

      expect(row('Charlie')).toHaveAttribute('tabindex', '0');
    });

    it('leaves focus outside the table when rows return after the table emptied', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      rerender(
        <LogsTable
          selectionMode='multiple'
          items={[]}
        />,
      );
      await new Promise(resolve => setTimeout(resolve, 0));
      screen.getByRole('button', { name: 'After' }).focus();
      rerender(<LogsTable selectionMode='multiple' />);

      await new Promise(resolve => setTimeout(resolve, 0));
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    });

    it('keeps a tab stop when the focused row becomes disabled', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      expect(row('Alpha')).toHaveFocus();
      rerender(
        <LogsTable
          selectionMode='multiple'
          rowProps={log => ({ disabled: log.message === 'Alpha' })}
        />,
      );
      await tabIntoTable(user);

      expect(row('Bravo')).toHaveFocus();
    });

    it('restores the tab order when navigation turns off', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      rerender(<LogsTable selectionMode='none' />);

      expect(row('Alpha')).not.toHaveAttribute('tabindex');
      expect(row('Alpha').cells[0]).not.toHaveAttribute('tabindex');
      expect(screen.getByRole('button', { name: 'Copy Alpha' })).not.toHaveAttribute('tabindex');
      expect(screen.getByRole('button', { name: 'Copy Bravo' })).not.toHaveAttribute('tabindex');
    });

    it('keeps a tab stop when the focused row is removed', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable(user);
      await user.keyboard('{End}');
      rerender(
        <LogsTable
          selectionMode='multiple'
          items={FLAT_LOGS.slice(0, 2)}
        />,
      );
      await tabIntoTable(user);

      expect(row('Bravo')).toHaveFocus();
    });
  });

  describe('accessibility', () => {
    it.each([
      ['plain', {}],
      ['grid', { selectionMode: 'multiple' as const }],
      ['treegrid', { items: LOGS, tree: true, defaultExpanded: ['a'] }],
      ['sortable table', { sortable: true, defaultSort: { column: 'message', direction: 'ascending' as const } }],
      ['empty table', { items: [], renderEmptyState: () => 'No logs', selectionMode: 'multiple' as const }],
      ['grid with actions', { rowProps: () => ({ href: '/logs' }) }],
      ['reorderable grid', { onReorder: vi.fn() }],
    ])('has no axe violations as a %s', async (_, props) => {
      const { container } = render(<LogsTable {...props} />);

      expect(await axe(container)).toHaveNoViolations();
    });
  });

  it('throws when a part is rendered outside Table.Root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() =>
      render(
        <table>
          <tbody>
            <tr>
              <Table.Cell />
            </tr>
          </tbody>
        </table>,
      ),
    ).toThrow('Must be rendered inside <Table.Root>.');
  });
});
