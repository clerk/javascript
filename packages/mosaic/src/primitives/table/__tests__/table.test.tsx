import { cleanup, screen } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import {
  click,
  expectAccessible,
  focus,
  mouseDown,
  mouseUp,
  press,
  query,
  render,
  type,
  waitFor,
} from '../../../__tests__/testing';
import { DirectionProvider } from '../../direction-provider';
import { Menu } from '../../menu';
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

async function tabIntoTable() {
  await click(query.button('Before'));
  await press.Tab();
}

describe('Table', () => {
  describe('role', () => {
    it('is a plain table with no tab stops when nothing is interactive', async () => {
      await render(<LogsTable />);

      expect(query.table('Logs')).not.toHaveAttribute('role');
      expect(query.checkbox.maybe()).toBeNull();
      expect(row('Alpha')).not.toHaveAttribute('tabindex');
      expect(query.button('Copy Alpha')).not.toHaveAttribute('tabindex');
    });

    it('is a grid when rows can be selected', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      expect(query.grid('Logs')).toBeInTheDocument();
    });

    it('is a grid when a row has an action', async () => {
      await render(<LogsTable rowProps={log => (log.id === 'b' ? { onClick: () => {} } : {})} />);

      expect(query.grid('Logs')).toBeInTheDocument();
    });

    it('is a treegrid when rows can expand', async () => {
      await render(
        <LogsTable
          items={LOGS}
          tree
        />,
      );

      expect(query.treegrid('Logs')).toBeInTheDocument();
    });
  });

  describe('labels', () => {
    it('labels each row by its row header cell', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      expect(query.rowheader('Bravo')).toBe(firstCell('Bravo').nextElementSibling);
      expect(row('Bravo')).toHaveAccessibleName('Bravo');
    });

    it('names the selection checkboxes from their aria-label and the row header', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      expect(query.checkbox('Select all')).toBeInTheDocument();
      expect(query.checkbox('Select Bravo')).toBeInTheDocument();
    });

    it('names the expand button from its aria-label and the row header, and reports its state', async () => {
      await render(
        <LogsTable
          items={LOGS}
          tree
        />,
      );

      await click(query.button('Expand Alpha'));

      expect(query.button('Expand Alpha')).toHaveAttribute('aria-expanded', 'true');
    });

    it('adds no text of its own to the checkbox and expand button names', async () => {
      await render(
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

      const [selectAll, selectAlpha] = query.checkbox.all();
      expect(selectAll).toHaveAccessibleName('');
      expect(selectAlpha).toHaveAccessibleName('Alpha');
      expect(query.button()).toHaveAccessibleName('Alpha');
    });
  });

  describe('row actions', () => {
    it('calls onClick when the row is clicked, but not from a nested control or portaled content', async () => {
      const onClick = vi.fn();
      await render(<LogsTable rowProps={() => ({ onClick })} />);

      await click(query.button('Copy Bravo'));
      expect(onClick).not.toHaveBeenCalled();

      await click(query.text('Bravo'));
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('ignores clicks from custom controls and editable content inside the row', async () => {
      const onClick = vi.fn();
      await render(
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

      await click(query.switch('Mute Alpha'));
      await click(screen.getByTestId('a-note'));

      expect(onClick).not.toHaveBeenCalled();
    });

    it('ignores clicks from portaled content rendered inside the row', async () => {
      const onClick = vi.fn();
      await render(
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

      await click(query.button('Actions'));
      await click(await query.menuitem.wait('Archive'));

      expect(onClick).not.toHaveBeenCalled();
    });

    it('runs the action with Enter on a focused row or cell', async () => {
      const onClick = vi.fn();
      await render(<LogsTable rowProps={() => ({ onClick })} />);

      await tabIntoTable();
      expect(row('Alpha')).toHaveFocus();
      await press.Enter();
      expect(onClick).toHaveBeenCalledTimes(1);

      await press.ArrowRight();
      expect(firstCell('Alpha')).toHaveFocus();
      await press.Enter();
      expect(onClick).toHaveBeenCalledTimes(2);
    });

    it('follows href with the same modifier keys, target, rel and download', async () => {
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
      await render(
        <LogsTable
          rowProps={log =>
            log.id === 'a'
              ? { href: '/logs/a' }
              : { href: `/logs/${log.id}`, target: '_blank', rel: 'noreferrer', download: 'log.json' }
          }
        />,
      );

      await click(query.text('Alpha'));
      await click(query.text('Alpha'), { metaKey: true });
      await click(query.text('Bravo'));
      document.removeEventListener('click', onDocumentClick);

      expect(clicks).toEqual([
        { href: '/logs/a', target: '', rel: '', download: null, meta: false },
        { href: '/logs/a', target: '', rel: '', download: null, meta: true },
        { href: '/logs/b', target: '_blank', rel: 'noreferrer', download: 'log.json', meta: false },
      ]);
    });

    it('does not follow href when onClick prevents default', async () => {
      const onDocumentClick = vi.fn((event: MouseEvent) => event.preventDefault());
      document.addEventListener('click', onDocumentClick);
      await render(<LogsTable rowProps={() => ({ href: '/logs', onClick: event => event.preventDefault() })} />);

      await click(query.text('Alpha'));
      document.removeEventListener('click', onDocumentClick);

      expect(onDocumentClick).toHaveBeenCalledTimes(1);
    });

    it('does not run the action of a disabled row and skips it in keyboard navigation', async () => {
      const onClick = vi.fn();
      await render(<LogsTable rowProps={log => ({ onClick, disabled: log.id === 'b' })} />);

      expect(row('Bravo')).toHaveAttribute('aria-disabled', 'true');
      await click(query.text('Bravo'));
      expect(onClick).not.toHaveBeenCalled();

      await tabIntoTable();
      await press.ArrowDown();
      expect(row('Charlie')).toHaveFocus();
    });
  });

  describe('selection', () => {
    it('toggles selection with the checkbox', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      await click(checkbox('Alpha'));
      expect(checkbox('Alpha')).toBeChecked();
      expect(row('Alpha')).toHaveAttribute('aria-selected', 'true');
      expect(row('Bravo')).toHaveAttribute('aria-selected', 'false');

      await click(checkbox('Alpha'));
      expect(row('Alpha')).toHaveAttribute('aria-selected', 'false');
    });

    it('toggles selection with Space and selects a range with Shift+Space', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await press.Space();
      expect(row('Alpha')).toHaveAttribute('aria-selected', 'true');

      await press.ArrowDown();
      await press.ArrowDown();
      await press.Space({ shiftKey: true });
      expect(row('Bravo')).toHaveAttribute('aria-selected', 'true');
      expect(row('Charlie')).toHaveAttribute('aria-selected', 'true');
    });

    it('selects a range with Shift-click on a checkbox', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      await click(checkbox('Alpha'));
      await click(checkbox('Charlie'), { shiftKey: true });

      expect(checkbox('Bravo')).toBeChecked();
    });

    it('toggles selection on row click when the row has no action', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      await click(query.text('Bravo'));

      expect(checkbox('Bravo')).toBeChecked();
    });

    it('runs the action on click until a row is selected, then toggles selection', async () => {
      const onClick = vi.fn();
      await render(
        <LogsTable
          selectionMode='multiple'
          rowProps={() => ({ onClick })}
        />,
      );

      await click(query.text('Alpha'));
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(checkbox('Alpha')).not.toBeChecked();

      await click(checkbox('Alpha'));
      await click(query.text('Bravo'));
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(checkbox('Bravo')).toBeChecked();

      await press.Enter();
      expect(onClick).toHaveBeenCalledTimes(2);
    });

    it('does not select a disabled row, including in a range', async () => {
      await render(
        <LogsTable
          selectionMode='multiple'
          rowProps={log => ({ disabled: log.id === 'b' })}
        />,
      );

      expect(checkbox('Bravo')).toBeDisabled();
      expect(row('Bravo')).not.toHaveAttribute('aria-selected');
      await click(query.text('Bravo'));
      expect(checkbox('Bravo')).not.toBeChecked();

      await click(checkbox('Alpha'));
      await click(checkbox('Charlie'), { shiftKey: true });
      expect(checkbox('Charlie')).toBeChecked();
      expect(checkbox('Bravo')).not.toBeChecked();
    });

    it('drives the select-all checkbox from the selectable rows', async () => {
      await render(
        <LogsTable
          selectionMode='multiple'
          rowProps={log => ({ disabled: log.id === 'b' })}
        />,
      );
      const selectAll = query.checkbox('Select all');

      expect(selectAll).not.toBeChecked();
      await click(checkbox('Alpha'));
      expect(selectAll).toHaveProperty('indeterminate', true);

      await click(selectAll);
      expect(selectAll).toBeChecked();
      expect(selectAll).toHaveProperty('indeterminate', false);
      expect(checkbox('Charlie')).toBeChecked();
      expect(checkbox('Bravo')).not.toBeChecked();

      await click(selectAll);
      expect(checkbox('Alpha')).not.toBeChecked();
    });

    it('replaces the selection in single mode and hides select all', async () => {
      await render(<LogsTable selectionMode='single' />);

      expect(query.checkbox.maybe('Select all')).toBeNull();
      await click(checkbox('Alpha'));
      await click(checkbox('Bravo'));

      expect(checkbox('Alpha')).not.toBeChecked();
      expect(checkbox('Bravo')).toBeChecked();
    });

    it('selects all with Ctrl+A and clears with Escape', async () => {
      const onKeyDown = vi.fn();
      const onDocumentKeyDown = (event: KeyboardEvent) => onKeyDown(event.key);
      document.addEventListener('keydown', onDocumentKeyDown);
      onTestFinished(() => document.removeEventListener('keydown', onDocumentKeyDown));
      await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await press('a', { ctrlKey: true });
      expect(query.checkbox.all()).toHaveLength(4);
      expect(query.checkbox.all().every(box => box instanceof HTMLInputElement && box.checked)).toBe(true);

      await press.Escape();
      expect(query.checkbox.all()).toHaveLength(4);
      expect(query.checkbox.all().some(box => box instanceof HTMLInputElement && box.checked)).toBe(false);
      expect(onKeyDown).not.toHaveBeenCalledWith('Escape');

      await press.Escape();
      expect(onKeyDown).toHaveBeenCalledWith('Escape');
    });

    it('keeps the selection when a widget handles Escape', async () => {
      await render(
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

      await press.Tab();
      await press.ArrowRight();
      await press.ArrowRight();
      await press('F2');
      expect(query.textbox('Alpha note')).toHaveFocus();
      await press.Escape();

      expect(row('Alpha')).toHaveAttribute('aria-selected', 'true');
      expect(query.textbox('Alpha note')).toHaveFocus();
    });

    it('starts from defaultSelection and reports changes', async () => {
      const onSelectionChange = vi.fn();
      await render(
        <LogsTable
          selectionMode='multiple'
          defaultSelection={['c']}
          onSelectionChange={onSelectionChange}
        />,
      );

      expect(checkbox('Charlie')).toBeChecked();
      await click(checkbox('Alpha'));

      expect(onSelectionChange).toHaveBeenLastCalledWith(['c', 'a']);
      expect(checkbox('Alpha')).toBeChecked();
    });

    it('works with a controlled selection', async () => {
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
      await render(<Controlled />);

      expect(checkbox('Charlie')).toBeChecked();
      await click(checkbox('Alpha'));
      expect(checkbox('Alpha')).toBeChecked();
      expect(checkbox('Charlie')).toBeChecked();

      await click(query.button('Clear'));
      expect(checkbox('Alpha')).not.toBeChecked();
      expect(checkbox('Charlie')).not.toBeChecked();
    });

    it('does not change a controlled selection on its own', async () => {
      const onSelectionChange = vi.fn();
      await render(
        <LogsTable
          selectionMode='multiple'
          selection={[]}
          onSelectionChange={onSelectionChange}
        />,
      );

      await click(checkbox('Alpha'));

      expect(onSelectionChange).toHaveBeenCalledWith(['a']);
      expect(checkbox('Alpha')).not.toBeChecked();
    });
  });

  describe('tree rows', () => {
    it('describes each row in the tree and renders children only when expanded', async () => {
      await render(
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
      expect(query.text.maybe('Alpha one')).toBeNull();
      expect(query.button.maybe('Expand Bravo')).toBeNull();

      await click(query.button('Expand Alpha'));

      expect(row('Alpha')).toHaveAttribute('aria-expanded', 'true');
      expect(query.button('Expand Alpha')).toHaveAttribute('aria-expanded', 'true');
      expect(row('Alpha two')).toHaveAttribute('aria-level', '2');
      expect(row('Alpha two')).toHaveAttribute('aria-posinset', '2');
      expect(row('Alpha two')).toHaveAttribute('aria-setsize', '2');
      expect(row('Alpha two').style.getPropertyValue('--table-row-depth')).toBe('1');
    });

    it('keeps the expand button out of the tab order and does not run the row action', async () => {
      const onClick = vi.fn();
      await render(
        <LogsTable
          items={LOGS}
          tree
          rowProps={() => ({ onClick })}
        />,
      );

      expect(query.button('Expand Alpha')).toHaveAttribute('tabindex', '-1');
      await click(query.button('Expand Alpha'));

      expect(onClick).not.toHaveBeenCalled();
    });

    it('expands with the forward arrow, collapses with the back arrow and moves to the parent', async () => {
      await render(
        <LogsTable
          items={LOGS}
          tree
        />,
      );

      await tabIntoTable();
      await press.ArrowRight();
      expect(row('Alpha')).toHaveAttribute('aria-expanded', 'true');
      expect(row('Alpha')).toHaveFocus();

      await press.ArrowRight();
      expect(firstCell('Alpha')).toHaveFocus();
      await press.ArrowLeft();
      await press.ArrowDown();
      await press.ArrowDown();
      expect(row('Alpha two')).toHaveFocus();

      await press.ArrowLeft();
      expect(row('Alpha')).toHaveFocus();
      await press.ArrowLeft();
      expect(row('Alpha')).toHaveAttribute('aria-expanded', 'false');
      expect(query.text.maybe('Alpha two')).toBeNull();
    });

    it.each(['ltr', 'rtl', undefined] as const)(
      'uses provider direction %s for expansion and navigation despite conflicting DOM direction',
      async direction => {
        const content = (
          <LogsTable
            items={LOGS}
            tree
            dir={direction === 'rtl' ? 'ltr' : 'rtl'}
            style={{ direction: direction === 'rtl' ? 'ltr' : 'rtl' }}
          />
        );
        await render(direction ? <DirectionProvider direction={direction}>{content}</DirectionProvider> : content);
        const forward = direction === 'rtl' ? press.ArrowLeft : press.ArrowRight;
        const backward = direction === 'rtl' ? press.ArrowRight : press.ArrowLeft;

        await tabIntoTable();
        await forward();
        expect(row('Alpha')).toHaveAttribute('aria-expanded', 'true');
        expect(row('Alpha')).toHaveFocus();
        await forward();
        expect(firstCell('Alpha')).toHaveFocus();
        await forward();
        expect(query.button('Copy Alpha')).toHaveFocus();
        await backward();
        await backward();
        await press.ArrowDown();
        expect(row('Alpha one')).toHaveFocus();
        await backward();
        expect(row('Alpha')).toHaveFocus();
        await backward();
        expect(row('Alpha')).toHaveAttribute('aria-expanded', 'false');
        expect(query.text.maybe('Alpha one')).toBeNull();
      },
    );

    it('updates navigation and expansion when provider direction changes', async () => {
      const content = (direction: 'ltr' | 'rtl') => (
        <DirectionProvider direction={direction}>
          <LogsTable
            items={LOGS}
            tree
          />
        </DirectionProvider>
      );
      const { rerender } = await render(content('ltr'));
      await tabIntoTable();
      await rerender(content('rtl'));
      await press.ArrowLeft();
      expect(row('Alpha')).toHaveAttribute('aria-expanded', 'true');
      await press.ArrowLeft();
      expect(firstCell('Alpha')).toHaveFocus();
      await rerender(content('ltr'));
      await press.ArrowLeft();
      await press.ArrowLeft();
      expect(row('Alpha')).toHaveAttribute('aria-expanded', 'false');
    });

    it('starts from defaultExpanded and reports changes', async () => {
      const onExpandedChange = vi.fn();
      await render(
        <LogsTable
          items={LOGS}
          tree
          defaultExpanded={['a']}
          onExpandedChange={onExpandedChange}
        />,
      );

      expect(query.text('Alpha one')).toBeInTheDocument();
      await click(query.button('Expand Alpha'));

      expect(onExpandedChange).toHaveBeenCalledWith([]);
      expect(query.text.maybe('Alpha one')).toBeNull();
    });

    it('works with controlled expanded state', async () => {
      const onExpandedChange = vi.fn();
      const { rerender } = await render(
        <LogsTable
          items={LOGS}
          tree
          expanded={[]}
          onExpandedChange={onExpandedChange}
        />,
      );

      await click(query.button('Expand Alpha'));
      expect(onExpandedChange).toHaveBeenCalledWith(['a']);
      expect(query.text.maybe('Alpha one')).toBeNull();

      await rerender(
        <LogsTable
          items={LOGS}
          tree
          expanded={['a']}
          onExpandedChange={onExpandedChange}
        />,
      );
      expect(query.text('Alpha one')).toBeInTheDocument();
    });

    it('hides grandchildren with their parent and keeps their expanded state', async () => {
      await render(
        <LogsTable
          items={LOGS_WITH_GRANDCHILDREN}
          tree
          defaultExpanded={['a', 'a1']}
        />,
      );

      expect(row('Alpha one retry')).toHaveAttribute('aria-level', '3');
      await click(query.button('Expand Alpha'));
      expect(query.text.maybe('Alpha one')).toBeNull();
      expect(query.text.maybe('Alpha one retry')).toBeNull();

      await click(query.button('Expand Alpha'));
      expect(query.text('Alpha one retry')).toBeInTheDocument();
    });

    it('lets a row without loaded children expand when it is expandable', async () => {
      const onExpandedChange = vi.fn();
      await render(
        <LogsTable
          items={LOGS}
          tree
          rowProps={log => ({ expandable: log.id === 'b' })}
          onExpandedChange={onExpandedChange}
        />,
      );

      expect(row('Bravo')).toHaveAttribute('aria-expanded', 'false');
      expect(row('Charlie')).not.toHaveAttribute('aria-expanded');
      await click(query.button('Expand Bravo'));

      expect(onExpandedChange).toHaveBeenCalledWith(['b']);
      expect(row('Bravo')).toHaveAttribute('aria-expanded', 'true');
    });

    it('moves focus from a child row to its parent when the parent collapses', async () => {
      await render(
        <LogsTable
          items={LOGS}
          tree
          defaultExpanded={['a']}
        />,
      );

      await tabIntoTable();
      await press.ArrowDown();
      await press.ArrowDown();
      expect(row('Alpha two')).toHaveFocus();
      await click(query.button('Expand Alpha'));

      expect(row('Alpha')).toHaveFocus();
    });
  });

  describe('reordering', () => {
    const handle = (name: string) => query.button(`Move ${name}`);
    const names = () => query.rowheader.all().map(cell => cell.textContent);

    it('uses the current body callback and messages and returns to a plain table when reordering is removed', async () => {
      const initial = vi.fn();
      const current = vi.fn();
      const { rerender } = await render(<LogsTable onReorder={initial} />);
      await rerender(
        <LogsTable
          onReorder={current}
          dragMessages={{ instructions: 'Move a log' }}
        />,
      );

      expect(query.grid()).toBeInTheDocument();
      expect(handle('Alpha')).toHaveAccessibleDescription('Move a log');
      await click(handle('Alpha'));
      await press.End();
      await press.Enter();
      expect(current).toHaveBeenCalledOnce();
      expect(initial).not.toHaveBeenCalled();

      await rerender(<LogsTable />);
      expect(query.table()).toBeInTheDocument();
      expect(query.status.maybe()).toBeNull();
    });

    it('announces a keyboard move and resumes grid navigation from the moved handle', async () => {
      function Controlled() {
        const [items, setItems] = useState(FLAT_LOGS);
        return (
          <LogsTable
            items={items}
            onReorder={({ items }) => setItems(items)}
          />
        );
      }
      await render(<Controlled />);
      const status = query.status();

      await tabIntoTable();
      await press.ArrowLeft();
      expect(handle('Alpha')).toHaveFocus();
      expect(handle('Alpha')).toHaveAccessibleDescription(/arrow/i);
      await press.Enter();
      expect(status).toHaveTextContent(/arrow/i);
      await press.ArrowDown();
      expect(status).toHaveTextContent(/Bravo/);
      expect(row('Bravo')).toHaveAttribute('data-drop-position', 'after');
      expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
      await press.Space();
      expect(names()).toEqual(['Bravo', 'Alpha', 'Charlie']);
      expect(status).toHaveTextContent('Dropped after Bravo. Position 2 of 3.');
      expect(handle('Alpha')).toHaveFocus();
      await press.ArrowUp();
      expect(handle('Bravo')).toHaveFocus();
    });

    it('announces cancellation when the caller leaves the proposed order unapplied', async () => {
      const onReorder = vi.fn();
      await render(<LogsTable onReorder={onReorder} />);
      await click(handle('Alpha'));
      await press.End();
      await press.Enter();
      expect(onReorder).toHaveBeenCalledOnce();
      expect(query.status()).toHaveTextContent('Move canceled.');
      expect(names()).toEqual(['Alpha', 'Bravo', 'Charlie']);
      expect(handle('Alpha')).toHaveFocus();
    });

    it('distinguishes identical names and refreshes the current destination when its label changes', async () => {
      const onReorder = vi.fn();
      const items = FLAT_LOGS.map(log => (log.id === 'c' ? { ...log, message: 'Bravo' } : log));
      const { rerender } = await render(
        <LogsTable
          items={items}
          onReorder={onReorder}
        />,
      );
      await click(handle('Alpha'));
      const status = query.status();
      expect(status).toHaveTextContent('Position 1 of 3.');
      await press.ArrowDown();
      expect(status).toHaveTextContent('Drop after Bravo. Position 2 of 3.');
      await press.ArrowDown();
      expect(status).toHaveTextContent('Drop after Bravo. Position 3 of 3.');
      await rerender(
        <LogsTable
          items={FLAT_LOGS}
          onReorder={onReorder}
        />,
      );
      expect(status).toHaveTextContent('Drop after Charlie. Position 3 of 3.');
      expect(query.button('Drop after Charlie')).toBeInTheDocument();
      await press.Home();
      expect(status).toHaveTextContent(/^Position 1 of 3[.]$/);
    });

    it('updates the active destination when only its aria-label changes', async () => {
      const onReorder = vi.fn();
      const table = (label: string) => (
        <LogsTable
          onReorder={onReorder}
          rowProps={item => (item.id === 'b' ? { 'aria-label': label, 'aria-labelledby': '' } : {})}
        />
      );
      const { rerender } = await render(table('Old name'));
      await click(handle('Alpha'));
      await press.ArrowDown();
      expect(query.status()).toHaveTextContent('Drop after Old name');
      await rerender(table('New name'));
      expect(query.status()).toHaveTextContent('Drop after New name');
      expect(query.button('Drop after New name')).toBeInTheDocument();
    });

    it('reports the grabbed item’s position within the moving group', async () => {
      const moved = vi.fn(() => 'Moving');
      await render(
        <LogsTable
          onReorder={vi.fn()}
          selectionMode='multiple'
          defaultSelection={['b', 'c']}
          dragMessages={{ moved }}
        />,
      );
      await click(handle('Charlie'));
      await press.Home();
      expect(moved).toHaveBeenLastCalledWith('Drop before Alpha', { position: 2, count: 2, total: 3 });
    });

    it.each(['ctrlKey', 'metaKey'])('reserves select-all during a move with %s', async modifier => {
      await render(
        <LogsTable
          selectionMode='multiple'
          defaultSelection={['a']}
          onReorder={vi.fn()}
        />,
      );
      await click(handle('Alpha'));
      await press('a', { [modifier]: true });
      expect(checkbox('Alpha')).toBeChecked();
      expect(checkbox('Bravo')).not.toBeChecked();
      expect(checkbox('Charlie')).not.toBeChecked();
      await press.Escape();
      await press('a', { [modifier]: true });
      expect(checkbox('Bravo')).toBeChecked();
    });

    it('leaves Control+Option shortcuts available during a move', async () => {
      await render(
        <LogsTable
          selectionMode='multiple'
          onReorder={vi.fn()}
        />,
      );
      await click(handle('Alpha'));
      await press('a', { ctrlKey: true, altKey: true });
      await press('ArrowDown', { ctrlKey: true, altKey: true });
      expect(checkbox('Bravo')).not.toBeChecked();
      expect(query.status()).toHaveTextContent('Position 1 of 3.');
      expect(row('Bravo')).not.toHaveAttribute('data-drop-position');
    });

    it('cancels with Escape before clearing the selection', async () => {
      const onReorder = vi.fn();
      await render(
        <LogsTable
          selectionMode='multiple'
          defaultSelection={['c']}
          onReorder={onReorder}
        />,
      );

      await tabIntoTable();
      await press.End();
      await press.ArrowLeft();
      await press.Space();
      await press.Home();
      expect(row('Alpha')).toHaveAttribute('data-drop-position', 'before');
      await press.Escape();
      expect(query.status()).toHaveTextContent(/cancel/i);
      expect(handle('Charlie')).toHaveFocus();
      expect(checkbox('Charlie')).toBeChecked();
      expect(onReorder).not.toHaveBeenCalled();
      await press.Escape();
      expect(checkbox('Charlie')).not.toBeChecked();
    });

    it('moves the enabled selection together in display order', async () => {
      const onReorder = vi.fn();
      const delta = { id: 'd', message: 'Delta' };
      await render(
        <LogsTable
          items={[...FLAT_LOGS, delta]}
          rowProps={log => ({ disabled: log.id === 'b' })}
          selectionMode='multiple'
          defaultSelection={['c', 'b', 'a']}
          onReorder={onReorder}
        />,
      );

      expect(handle('Bravo')).toBeDisabled();
      await tabIntoTable();
      await press.ArrowLeft();
      await press.Space();
      await press.End();
      await press.Enter();
      expect(onReorder).toHaveBeenCalledExactlyOnceWith({
        keys: ['a', 'c'],
        target: { key: 'd', dropPosition: 'after' },
        order: ['b', 'd', 'a', 'c'],
        items: [FLAT_LOGS[1], delta, FLAT_LOGS[0], FLAT_LOGS[2]],
      });
    });

    it.each(['ArrowUp', 'ArrowDown'])('gathers a split selection at the grabbed row on the first %s', async key => {
      const onReorder = vi.fn();
      await render(
        <LogsTable
          items={[...FLAT_LOGS, { id: 'd', message: 'Delta' }]}
          selectionMode='multiple'
          defaultSelection={['a', 'c']}
          onReorder={onReorder}
        />,
      );

      await focus(handle('Charlie'));
      await press.Enter();
      await press(key);
      expect(query.status()).toHaveTextContent('Drop after Bravo');
      await press.Enter();
      expect(onReorder).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ keys: ['a', 'c'], order: ['b', 'a', 'c', 'd'] }),
      );
    });

    it('returns the current records by reference when their contents change during a move', async () => {
      const onReorder = vi.fn<(event: TableReorderEvent<Log>) => void>();
      const { rerender } = await render(<LogsTable onReorder={onReorder} />);
      await click(handle('Alpha'));
      const updated = FLAT_LOGS.map(log => ({ ...log, message: log.message.toUpperCase() }));
      await rerender(
        <LogsTable
          items={updated}
          onReorder={onReorder}
        />,
      );
      await press.End();
      await press.Enter();

      const reordered = onReorder.mock.calls[0]?.[0].items;
      expect(reordered?.[0]).toBe(updated[1]);
      expect(reordered?.[1]).toBe(updated[2]);
      expect(reordered?.[2]).toBe(updated[0]);
    });

    it('lets two clicks move an unselected row and leaves the order up to the caller', async () => {
      const onReorder = vi.fn();
      await render(
        <LogsTable
          selectionMode='multiple'
          defaultSelection={['b']}
          onReorder={onReorder}
        />,
      );

      await click(handle('Charlie'));
      await click(query.button(/before Alpha/i));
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
      const onReorder = vi.fn();
      await render(
        <LogsTable
          rowProps={log => ({ disabled: log.id === 'b' })}
          onReorder={onReorder}
        />,
      );
      await click(handle('Alpha'));
      await press.ArrowDown();
      await press.Enter();

      expect(onReorder).toHaveBeenCalledExactlyOnceWith({
        keys: ['a'],
        target: { key: 'c', dropPosition: 'before' },
        order: ['b', 'a', 'c'],
        items: [FLAT_LOGS[1], FLAT_LOGS[0], FLAT_LOGS[2]],
      });
    });

    it('keeps the outer gaps reachable when both end rows are disabled', async () => {
      const onReorder = vi.fn();
      await render(
        <LogsTable
          rowProps={log => ({ disabled: log.id !== 'b' })}
          onReorder={onReorder}
        />,
      );

      await focus(handle('Bravo'));
      await press.Enter();
      await press.Home();
      expect(handle('Alpha')).toBeDisabled();
      expect(query.status()).toHaveTextContent('Drop before Alpha');
      await press.Enter();
      expect(onReorder).toHaveBeenCalledWith(expect.objectContaining({ order: ['b', 'a', 'c'] }));

      await press.Enter();
      await press.End();
      expect(handle('Charlie')).toBeDisabled();
      expect(query.status()).toHaveTextContent('Drop after Charlie');
      await press.Enter();
      expect(onReorder).toHaveBeenLastCalledWith(expect.objectContaining({ order: ['a', 'c', 'b'] }));
    });

    it('allows a keyboard move after the pressed row disappears before dragging', async () => {
      const onReorder = vi.fn();
      const { rerender } = await render(<LogsTable onReorder={onReorder} />);

      await mouseDown(handle('Alpha'));
      await rerender(
        <LogsTable
          items={FLAT_LOGS.slice(1)}
          onReorder={onReorder}
        />,
      );
      await mouseUp(document.body);

      await focus(handle('Bravo'));
      await press.Enter();
      await press.ArrowDown();
      await press.Enter();
      expect(onReorder).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ order: ['c', 'b'] }));
      expect(handle('Bravo')).toHaveFocus();
    });

    it('cancels an active move when the available rows change', async () => {
      const onReorder = vi.fn();
      const { rerender } = await render(<LogsTable onReorder={onReorder} />);
      await click(handle('Alpha'));
      await press.End();
      await rerender(
        <LogsTable
          items={FLAT_LOGS.slice(0, 2)}
          onReorder={onReorder}
        />,
      );

      expect(query.status()).toHaveTextContent(/cancel/i);
      expect(handle('Alpha')).toHaveFocus();
      expect(onReorder).not.toHaveBeenCalled();
    });

    it('ignores a drop in the original position without running the row action', async () => {
      const onReorder = vi.fn();
      const onClick = vi.fn();
      await render(
        <LogsTable
          rowProps={() => ({ onClick })}
          onReorder={onReorder}
        />,
      );

      await click(handle('Alpha'));
      await press.Enter();
      expect(onReorder).not.toHaveBeenCalled();
      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe('sorting', () => {
    const header = (name: string) => screen.getByRole('columnheader', { name });

    it('sorts ascending, then flips the direction on each click', async () => {
      const onSortChange = vi.fn();
      await render(
        <LogsTable
          sortable
          onSortChange={onSortChange}
        />,
      );

      expect(query.grid('Logs')).toBeInTheDocument();
      expect(header('Message')).toHaveAttribute('aria-sort', 'none');
      expect(header('Actions')).not.toHaveAttribute('aria-sort');

      await click(header('Message'));
      expect(onSortChange).toHaveBeenLastCalledWith({ column: 'message', direction: 'ascending' });
      expect(header('Message')).toHaveAttribute('aria-sort', 'ascending');
      expect(header('Message')).toHaveAttribute('data-sort-direction', 'ascending');

      await click(header('Message'));
      expect(onSortChange).toHaveBeenLastCalledWith({ column: 'message', direction: 'descending' });
      expect(header('Message')).toHaveAttribute('aria-sort', 'descending');

      await click(header('Actions'));
      expect(onSortChange).toHaveBeenCalledTimes(2);
    });

    it('does not sort when a control inside the header is clicked', async () => {
      const onSortChange = vi.fn();
      await render(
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

      await click(query.button('Filter'));

      expect(onSortChange).not.toHaveBeenCalled();
    });

    it('starts ascending when another column was sorted', async () => {
      const onSortChange = vi.fn();
      await render(
        <LogsTable
          sortable
          defaultSort={{ column: 'status', direction: 'descending' }}
          onSortChange={onSortChange}
        />,
      );

      await click(header('Message'));

      expect(onSortChange).toHaveBeenCalledWith({ column: 'message', direction: 'ascending' });
    });

    it('sorts with Enter and Space on the focused column header', async () => {
      await render(<LogsTable sortable />);

      await tabIntoTable();
      await press.ArrowUp();
      expect(header('Message')).toHaveFocus();
      await press.Enter();
      expect(header('Message')).toHaveAttribute('aria-sort', 'ascending');
      await press.Space();
      expect(header('Message')).toHaveAttribute('aria-sort', 'descending');
    });

    it('works with a controlled sort', async () => {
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
      await render(<Controlled />);

      expect(header('Message')).toHaveAttribute('aria-sort', 'descending');
      await click(header('Message'));

      expect(header('Message')).toHaveAttribute('aria-sort', 'ascending');
    });
  });

  describe('empty state', () => {
    it('renders the empty content in one cell that spans every column', async () => {
      await render(
        <LogsTable
          items={[]}
          selectionMode='multiple'
          renderEmptyState={() => 'No logs'}
        />,
      );

      const cell = query.text('No logs');
      expect(cell.tagName).toBe('TD');
      expect(cell).toHaveAttribute('colspan', '3');
      expect(query.checkbox('Select all')).toBeDisabled();
    });

    it('moves focus to the column headers when tabbing into an empty grid', async () => {
      await render(
        <LogsTable
          items={[]}
          selectionMode='multiple'
          renderEmptyState={() => 'No logs'}
        />,
      );

      await tabIntoTable();

      expect(query.checkbox('Select all')).not.toHaveFocus();
      expect(focused()).toBe(query.columnheader.all()[0]);
    });
  });

  describe('keyboard navigation', () => {
    it('has a single tab stop that starts on the first body row', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      expect(row('Alpha')).toHaveFocus();
      await press.Tab();
      expect(query.button('After')).toHaveFocus();
    });

    it('moves between rows and cells with the arrow keys', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await press.ArrowDown();
      expect(row('Bravo')).toHaveFocus();
      await press.ArrowRight();
      expect(checkbox('Bravo')).toHaveFocus();
      await press.ArrowRight();
      expect(query.rowheader('Bravo')).toHaveFocus();
      await press.ArrowRight();
      expect(query.button('Copy Bravo')).toHaveFocus();
      await press.ArrowRight();
      expect(row('Bravo')).toHaveFocus();
      await press.ArrowLeft();
      expect(query.button('Copy Bravo')).toHaveFocus();
      await press.ArrowUp();
      await press.ArrowUp();
      expect(focused()).toHaveTextContent('Actions');
    });

    it('moves from the first row to the first column header', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await press.ArrowUp();

      expect(query.checkbox('Select all')).toHaveFocus();
    });

    it('jumps with Home and End, and to the corners with Ctrl', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await press.End();
      expect(row('Charlie')).toHaveFocus();
      await press.Home();
      expect(row('Alpha')).toHaveFocus();
      await press.ArrowRight();
      await press.End();
      expect(query.button('Copy Alpha')).toHaveFocus();
      await press.Home();
      expect(checkbox('Alpha')).toHaveFocus();
      await press.End({ ctrlKey: true });
      expect(query.button('Copy Charlie')).toHaveFocus();
      await press.Home({ ctrlKey: true });
      expect(query.checkbox('Select all')).toHaveFocus();
    });

    it('jumps to the last enabled row with Ctrl+End', async () => {
      await render(
        <LogsTable
          selectionMode='multiple'
          rowProps={log => ({ disabled: log.message === 'Charlie' })}
        />,
      );

      await tabIntoTable();
      await press.ArrowRight();
      await press.End({ ctrlKey: true });

      expect(query.button('Copy Bravo')).toHaveFocus();
    });

    it('returns to the last focused item when tabbed back into', async () => {
      await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await press.ArrowDown();
      await press.ArrowRight();
      await press.ArrowRight();
      await press.ArrowRight();
      await press.Tab();
      expect(query.button('After')).toHaveFocus();
      await press.ShiftTab();

      expect(query.button('Copy Bravo')).toHaveFocus();
    });

    it('enters a cell of several controls with Enter and leaves it with Escape', async () => {
      await render(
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

      await press.Tab();
      await press.ArrowRight();
      const cell = focused();
      expect(cell).toContainElement(query.button('Edit Alpha'));
      await press.Enter();
      expect(query.button('Edit Alpha')).toHaveFocus();
      await press.Tab();
      expect(query.button('Remove Alpha')).toHaveFocus();
      await press.ArrowDown();
      expect(query.button('Remove Alpha')).toHaveFocus();
      await press.Escape();
      expect(cell).toHaveFocus();

      await press.ArrowRight();
      await press('F2');
      const input = query.textbox('Alpha note');
      expect(input).toHaveFocus();
      await type('hi');
      await press.ArrowLeft();
      await press.ArrowDown();
      expect(input).toHaveFocus();
      expect(input).toHaveValue('hi');
    });

    it('opens a cell menu with Enter and leaves its arrow keys alone', async () => {
      await render(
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

      await press.Tab();
      await press.ArrowRight();
      expect(query.button('Alpha actions')).toHaveFocus();
      await press.Enter();
      const item = await query.menuitem.wait('Archive');
      await waitFor(() => expect(item).toHaveFocus());
      await press.ArrowDown();

      expect(query.menuitem('Archive')).toBeInTheDocument();
    });

    it('lets a menu in a cell close on Escape before leaving the cell', async () => {
      await render(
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

      await press.Tab();
      await press.ArrowRight();
      await press.Enter();
      expect(query.button('Alpha actions')).toHaveFocus();
      await press.Enter();
      await waitFor(() => expect(query.menuitem('Archive')).toHaveFocus());
      await press.Escape();

      await waitFor(() => expect(query.menuitem.maybe('Archive')).toBeNull());
      expect(query.button('Alpha actions')).toHaveFocus();
      await press.Escape();
      expect(focused()).toBe(query.button('Alpha actions').closest('td'));
    });

    it('moves focus to the nearest row when the focused row is removed', async () => {
      const { rerender } = await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await press.End();
      expect(row('Charlie')).toHaveFocus();
      await rerender(
        <LogsTable
          selectionMode='multiple'
          items={FLAT_LOGS.slice(0, 2)}
        />,
      );

      await waitFor(() => expect(row('Bravo')).toHaveFocus());
      await press.ArrowUp();
      expect(row('Alpha')).toHaveFocus();
    });

    it('leaves focus outside the table when a row is removed', async () => {
      const { rerender } = await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await press.End();
      await click(query.button('After'));
      await rerender(
        <LogsTable
          selectionMode='multiple'
          items={FLAT_LOGS.slice(0, 2)}
        />,
      );

      await new Promise(resolve => setTimeout(resolve, 0));
      expect(query.button('After')).toHaveFocus();
    });

    it('leaves focus alone when navigation comes back after focus left', async () => {
      const { rerender } = await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await rerender(<LogsTable selectionMode='none' />);
      await focus(query.button('After'));
      await rerender(<LogsTable selectionMode='multiple' />);

      await new Promise(resolve => setTimeout(resolve, 0));
      expect(query.button('After')).toHaveFocus();
    });

    it('keeps the tab stop on the same row when navigation comes back', async () => {
      const { rerender } = await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await press.End();
      await rerender(<LogsTable selectionMode='none' />);
      await rerender(<LogsTable selectionMode='multiple' />);

      expect(row('Charlie')).toHaveAttribute('tabindex', '0');
    });

    it('leaves focus outside the table when rows return after the table emptied', async () => {
      const { rerender } = await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await rerender(
        <LogsTable
          selectionMode='multiple'
          items={[]}
        />,
      );
      await new Promise(resolve => setTimeout(resolve, 0));
      await focus(query.button('After'));
      await rerender(<LogsTable selectionMode='multiple' />);

      await new Promise(resolve => setTimeout(resolve, 0));
      expect(query.button('After')).toHaveFocus();
    });

    it('keeps a tab stop when the focused row becomes disabled', async () => {
      const { rerender } = await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      expect(row('Alpha')).toHaveFocus();
      await rerender(
        <LogsTable
          selectionMode='multiple'
          rowProps={log => ({ disabled: log.message === 'Alpha' })}
        />,
      );
      await tabIntoTable();

      expect(row('Bravo')).toHaveFocus();
    });

    it('restores the tab order when navigation turns off', async () => {
      const { rerender } = await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await rerender(<LogsTable selectionMode='none' />);

      expect(row('Alpha')).not.toHaveAttribute('tabindex');
      expect(row('Alpha').cells[0]).not.toHaveAttribute('tabindex');
      expect(query.button('Copy Alpha')).not.toHaveAttribute('tabindex');
      expect(query.button('Copy Bravo')).not.toHaveAttribute('tabindex');
    });

    it('keeps a tab stop when the focused row is removed', async () => {
      const { rerender } = await render(<LogsTable selectionMode='multiple' />);

      await tabIntoTable();
      await press.End();
      await rerender(
        <LogsTable
          selectionMode='multiple'
          items={FLAT_LOGS.slice(0, 2)}
        />,
      );
      await tabIntoTable();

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
      const { container } = await render(<LogsTable {...props} />);

      await expectAccessible(container);
    });
  });

  it('throws when a part is rendered outside Table.Root', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      render(
        <table>
          <tbody>
            <tr>
              <Table.Cell />
            </tr>
          </tbody>
        </table>,
      ),
    ).rejects.toThrow('Must be rendered inside <Table.Root>.');
  });
});
