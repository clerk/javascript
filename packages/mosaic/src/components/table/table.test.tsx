import * as stylex from '@stylexjs/stylex';
import { screen, within } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, press, query, render, type } from '../../__tests__/testing';
import { Table } from '.';
import { stickySides, styles } from './table.styles';

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

interface Key {
  id: string;
  name: string;
  created: string;
  children?: Key[];
}

const keys: Key[] = [
  { id: 'alpha', name: 'Alpha', created: 'Today' },
  { id: 'beta', name: 'Beta', created: 'Yesterday' },
];

async function renderTable(props: Partial<React.ComponentProps<typeof Table.Root>> = {}) {
  return render(
    <Table.Root
      aria-label='Keys'
      {...props}
    >
      <Table.Header>
        <Table.Column>Name</Table.Column>
        <Table.Column>Created</Table.Column>
      </Table.Header>
      <Table.Body
        items={keys}
        itemToStringValue={key => key.id}
      >
        {key => (
          <Table.Row>
            <Table.Cell>{key.name}</Table.Cell>
            <Table.Cell>{key.created}</Table.Cell>
          </Table.Row>
        )}
      </Table.Body>
    </Table.Root>,
  );
}

async function renderSelectableTable() {
  return render(
    <Table.Root
      aria-label='Keys'
      selectionMode='multiple'
    >
      <Table.Header>
        <Table.SelectionColumn aria-label='Select all keys' />
        <Table.Column rowHeader>Name</Table.Column>
      </Table.Header>
      <Table.Body
        items={keys}
        itemToStringValue={key => key.id}
      >
        {key => (
          <Table.Row>
            <Table.SelectionCell aria-label='Select' />
            <Table.Cell>{key.name}</Table.Cell>
          </Table.Row>
        )}
      </Table.Body>
    </Table.Root>,
  );
}

describe('Mosaic Table', () => {
  it('reports search changes and returns focus to the input when cleared', async () => {
    const ref = React.createRef<HTMLInputElement>();
    const onValueChange = vi.fn();
    function Example() {
      const [value, setValue] = React.useState('');
      return (
        <Table.Toolbar>
          <Table.Search
            ref={ref}
            label='Search members'
            clearLabel='Clear member search'
            value={value}
            onValueChange={next => {
              onValueChange(next);
              setValue(next);
            }}
          />
        </Table.Toolbar>
      );
    }
    await render(<Example />);
    const input = query.searchbox('Search members');
    expect(ref.current).toBe(input);
    expect(query.button.maybe('Clear member search')).toBeNull();
    await type('Ada', input);
    expect(onValueChange).toHaveBeenLastCalledWith('Ada');
    await click(query.button('Clear member search'));
    expect(onValueChange).toHaveBeenLastCalledWith('');
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    expect(query.button.maybe('Clear member search')).toBeNull();
  });

  it('renders a table inside a scrolling shell', async () => {
    await renderTable();
    const table = query.table();
    expect(table).toHaveClass('cl-table');
    expect(table.parentElement).toHaveClass('cl-table-viewport');
    expect(table.parentElement?.parentElement).toHaveClass('cl-table-shell');
  });

  it('opts cells into no-wrap styling without changing neighboring cells', async () => {
    await render(
      <Table.Root>
        <Table.Body
          items={keys.slice(0, 1)}
          itemToStringValue={key => key.id}
        >
          {() => (
            <Table.Row>
              <Table.Cell noWrap>September 23, 2026</Table.Cell>
              <Table.Cell>A longer description can wrap</Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>,
    );
    const date = query.cell('September 23, 2026');
    const description = query.cell('A longer description can wrap');
    expect(date).toHaveAttribute('data-no-wrap', '');
    expect(date).toHaveClass(stylex.props(styles.noWrap).className ?? '');
    expect(description).not.toHaveAttribute('data-no-wrap');
    expect(description).not.toHaveClass(stylex.props(styles.noWrap).className ?? '');
  });

  it.each(['start', 'end'] as const)('pins columns and cells to the %s edge', async side => {
    await render(
      <Table.Root>
        <Table.Header>
          <Table.Column>Name</Table.Column>
          <Table.Column sticky={side}>Actions</Table.Column>
        </Table.Header>
        <Table.Body
          items={keys.slice(0, 1)}
          itemToStringValue={key => key.id}
        >
          {() => (
            <Table.Row>
              <Table.Cell>Alpha</Table.Cell>
              <Table.Cell sticky={side}>Edit</Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>,
    );
    const stickyClass = stylex.props(styles.sticky, stickySides[side]).className ?? '';
    for (const cell of [query.columnheader('Actions'), query.cell('Edit')]) {
      expect(cell).toHaveAttribute('data-sticky', side);
      expect(cell).toHaveClass(...stickyClass.split(' '));
    }
    for (const cell of [query.columnheader('Name'), query.cell('Alpha')]) {
      expect(cell).not.toHaveAttribute('data-sticky');
      expect(cell).not.toHaveClass(stylex.props(styles.sticky).className ?? '');
    }
  });

  it('lets the keyboard reach the scrolling viewport', async () => {
    await renderTable();
    expect(query.table().parentElement).toHaveAttribute('tabindex', '0');
  });

  it('stops the viewport from rubber banding past its edges', async () => {
    await renderTable();
    expect(query.table().parentElement).toHaveClass(stylex.props(styles.viewport).className ?? '');
  });

  it('applies slot classes to every part', async () => {
    await renderTable();
    const [header, body] = query.rowgroup.all();
    expect(header).toHaveClass('cl-table-header');
    expect(body).toHaveClass('cl-table-body');
    expect(query.row(/Alpha/)).toHaveClass('cl-table-row');
    expect(query.columnheader('Name')).toHaveClass('cl-table-column');
    expect(query.cell('Alpha')).toHaveClass('cl-table-cell');
  });

  it('merges xstyle atoms on the table and forwards the ref', async () => {
    const ref = React.createRef<HTMLTableElement>();
    await renderTable({ ref, xstyle: atoms.spaced });
    expect(ref.current).toBe(query.table());
    expect(ref.current).toHaveClass('cl-table', stylex.props(atoms.spaced).className ?? '');
  });

  it('forwards the body ref to the rendered tbody', async () => {
    const ref = React.createRef<HTMLTableSectionElement>();
    const { container } = await render(
      <Table.Root aria-label='Keys'>
        <Table.Header>
          <Table.Column>Name</Table.Column>
        </Table.Header>
        <Table.Body
          ref={ref}
          items={keys}
          itemToStringValue={key => key.id}
        >
          {key => (
            <Table.Row>
              <Table.Cell>{key.name}</Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>,
    );
    expect(ref.current).toBe(container.querySelector('tbody'));
  });

  it('renders row header cells with cell styling', async () => {
    await render(
      <Table.Root>
        <Table.Header>
          <Table.Column rowHeader>Name</Table.Column>
        </Table.Header>
        <Table.Body
          items={keys.slice(0, 1)}
          itemToStringValue={key => key.id}
        >
          {key => (
            <Table.Row>
              <Table.Cell>{key.name}</Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>,
    );
    const cell = query.rowheader('Alpha');
    expect(cell).toHaveClass('cl-table-cell', ...(stylex.props(styles.cell).className ?? '').split(' '));
  });

  it('uses translated destination names for both the drag handles and keyboard announcements', async () => {
    function Controlled() {
      const [items, setItems] = React.useState(['Alpha', 'Beta', 'Gamma']);
      return (
        <Table.Root aria-label='Keys'>
          <Table.Header>
            <Table.Column>Move</Table.Column>
            <Table.Column rowHeader>Name</Table.Column>
          </Table.Header>
          <Table.Body
            items={items}
            itemToStringValue={name => name}
            onReorder={({ items }) => setItems(items)}
            dragMessages={{
              before: name => `${name}の前に移動`,
              after: name => `${name}の後に移動`,
              moved: (destination, { position, total }) => `${total}件中${position}番目、${destination}`,
              dropped: (name, side, { position }) =>
                `${name}の${side === 'after' ? '後' : '前'}に移動しました。${position}番目`,
            }}
          >
            {name => (
              <Table.Row>
                <Table.Cell>
                  <Table.DragHandle aria-label='Move' />
                </Table.Cell>
                <Table.Cell>{name}</Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>
      );
    }
    await render(<Controlled />);
    await click(query.button('Move Beta'));
    const status = query.status();
    expect(query.button('Alphaの前に移動')).toBeInTheDocument();
    expect(query.button('Gammaの後に移動')).toBeInTheDocument();
    await press.ArrowUp();
    expect(status).toHaveTextContent(/^3件中1番目、Alphaの前に移動$/);
    await press.End();
    expect(status).toHaveTextContent(/^3件中3番目、Gammaの後に移動$/);
    await press.Enter();
    expect(status).toHaveTextContent('Gammaの後に移動しました。3番目');
  });

  describe('sorting', () => {
    it('leaves a column without sortable as plain text', async () => {
      await renderTable();
      const column = query.columnheader('Name');
      expect(column).not.toHaveAttribute('aria-sort');
      expect(column).not.toHaveAttribute('data-sortable');
    });

    it('reports the sort and reflects its direction', async () => {
      const onSortChange = vi.fn();
      function Example({ direction }: { direction: 'ascending' | 'descending' | null }) {
        return (
          <Table.Root
            sort={direction ? { column: 'name', direction } : null}
            onSortChange={onSortChange}
          >
            <Table.Header>
              <Table.Column
                value='name'
                sortable
              >
                Name
              </Table.Column>
              <Table.Column
                value='created'
                sortable
              >
                Created
              </Table.Column>
            </Table.Header>
          </Table.Root>
        );
      }
      const { rerender } = await render(<Example direction={null} />);
      const name = query.columnheader('Name');
      expect(name).toHaveAttribute('aria-sort', 'none');
      expect(name).toHaveAttribute('data-sortable', '');

      await click(name);
      expect(onSortChange).toHaveBeenLastCalledWith({ column: 'name', direction: 'ascending' });

      await rerender(<Example direction='ascending' />);
      expect(name).toHaveAttribute('aria-sort', 'ascending');
      expect(name).toHaveAttribute('data-sort-direction', 'ascending');
      expect(query.columnheader('Created')).toHaveAttribute('aria-sort', 'none');

      await click(name);
      expect(onSortChange).toHaveBeenLastCalledWith({ column: 'name', direction: 'descending' });
    });
  });

  describe('selection', () => {
    it('renders Mosaic checkboxes named by their labels and the row header', async () => {
      await renderSelectableTable();
      const selectAll = query.checkbox('Select all keys');
      expect(selectAll).toHaveClass('cl-checkbox-input');
      expect(selectAll.closest('th')).toHaveClass('cl-table-select-cell');
      const selectRow = query.checkbox('Select Alpha');
      expect(selectRow).toHaveClass('cl-checkbox-input');
      expect(selectRow.closest('td')).toHaveClass('cl-table-select-cell');
    });

    it('selects rows and reflects partial and full selection on the header checkbox', async () => {
      await renderSelectableTable();
      const selectAll = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Select all keys' });

      await click(query.checkbox('Select Alpha'));
      expect(query.row('Alpha')).toHaveAttribute('aria-selected', 'true');
      expect(query.row('Alpha')).toHaveAttribute('data-selected', '');
      expect(selectAll.indeterminate).toBe(true);

      await click(selectAll);
      expect(query.checkbox('Select Beta')).toBeChecked();
      expect(selectAll).toBeChecked();
      expect(selectAll.indeterminate).toBe(false);
    });
  });

  it('marks rows with an action as actionable', async () => {
    const onClick = vi.fn();
    await render(
      <Table.Root>
        <Table.Header>
          <Table.Column rowHeader>Name</Table.Column>
        </Table.Header>
        <Table.Body
          items={keys}
          itemToStringValue={key => key.id}
        >
          {key => (
            <Table.Row onClick={key.id === 'alpha' ? onClick : undefined}>
              <Table.Cell>{key.name}</Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>,
    );
    expect(query.row('Alpha')).toHaveAttribute('data-actionable', '');
    expect(query.row('Beta')).not.toHaveAttribute('data-actionable');
    await click(query.text('Alpha'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders the empty state across every column', async () => {
    await render(
      <Table.Root>
        <Table.Header>
          <Table.Column>Name</Table.Column>
          <Table.Column>Created</Table.Column>
        </Table.Header>
        <Table.Body
          items={[]}
          itemToStringValue={(key: Key) => key.id}
          renderEmptyState={() => 'No results'}
        >
          {key => (
            <Table.Row>
              <Table.Cell>{key.name}</Table.Cell>
              <Table.Cell>{key.created}</Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>,
    );
    const cell = query.cell();
    expect(cell).toHaveAttribute('colspan', '2');
    expect(within(cell).getByText('No results')).toHaveClass('cl-table-empty');
  });

  it('expands tree rows from a button named by its label and the row header', async () => {
    await render(
      <Table.Root aria-label='Keys'>
        <Table.Header>
          <Table.Column rowHeader>Name</Table.Column>
        </Table.Header>
        <Table.Body
          items={[{ ...keys[0], children: [keys[1]] }]}
          itemToStringValue={key => key.id}
          itemToChildren={key => key.children}
        >
          {key => (
            <Table.Row>
              <Table.Cell>
                <Table.ExpandButton aria-label='Expand' />
                {key.name}
              </Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>,
    );
    const expand = query.button('Expand Alpha');
    expect(expand).toHaveClass('cl-table-expand-button');
    expect(query.row.maybe('Beta')).toBeNull();
    await click(expand);
    expect(expand).toHaveAttribute('aria-expanded', 'true');
    expect(query.row('Beta')).toBeInTheDocument();
  });
});
