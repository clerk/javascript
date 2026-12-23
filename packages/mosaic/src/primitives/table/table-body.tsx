'use client';

import React from 'react';

import { CompositeItemsContext } from '../hooks/use-composite';
import { type DragAndDropMessages, type ReorderEvent, useDragAndDrop } from '../hooks/use-drag-and-drop';
import { Portal } from '../portal';
import { type ComponentProps, mergeProps, useRender } from '../utils';
import { Provider, useRequiredContext } from '../utils/context';
import { TableContext, TableDragContext, type TableItem, TableItemContext } from './table-context';

export interface TableReorderEvent<Item = unknown> extends ReorderEvent {
  items: Item[];
}

export interface TableBodyProps<Item> extends Omit<ComponentProps<'tbody'>, 'children'> {
  /** The records to render, one row each. */
  items: readonly Item[];
  /** Returns the value that identifies an item's row in the selection and expanded state. */
  itemToStringValue: (item: Item) => string;
  /** Enables reordering in a flat table and reports the proposed order. Update `items` synchronously to apply it. */
  onReorder?: (event: TableReorderEvent<Item>) => void;
  /** Overrides the English drag handle instructions, action labels and live announcements. */
  dragMessages?: Partial<DragAndDropMessages>;
  /** Returns an item's child items. Passing it makes the table a tree grid. */
  itemToChildren?: (item: Item) => readonly Item[] | undefined;
  /** Renders the row for an item. */
  children: (item: Item) => React.ReactNode;
  /** Renders the content of a single cell that spans every column when there are no items. */
  renderEmptyState?: () => React.ReactNode;
}

interface VisibleRow<Item> extends TableItem {
  item: Item;
}

type TableBodyComponent = <Item>(
  props: TableBodyProps<Item> & React.RefAttributes<HTMLTableSectionElement>,
) => React.ReactElement;

// eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- forwardRef drops the Item type parameter; React 18 support rules out a generic ref prop.
export const TableBody = React.forwardRef(TableBodyImpl) as TableBodyComponent;

function TableBodyImpl<Item>(props: TableBodyProps<Item>, ref: React.ForwardedRef<HTMLTableSectionElement>) {
  const {
    render,
    items,
    itemToStringValue,
    itemToChildren,
    onReorder,
    dragMessages,
    children,
    renderEmptyState,
    ...otherProps
  } = props;
  const table = useRequiredContext(TableContext, 'Table.Root');
  const { expanded, registerInteractive, syncBodyRows, columnCount, excludeFromNavigation } = table;
  const tree = itemToChildren !== undefined;

  const rows = React.useMemo(
    () => visibleRows(items, { itemToStringValue, itemToChildren, expanded }),
    [items, itemToStringValue, itemToChildren, expanded],
  );

  const values = React.useMemo(() => rows.map(row => row.value), [rows]);
  const handleReorder = React.useCallback(
    (event: ReorderEvent) => {
      const byValue = new Map(rows.map(row => [row.value, row]));
      const nextItems: Item[] = [];
      for (const key of event.order) {
        const row = byValue.get(key);
        if (!row) {
          return;
        }
        nextItems.push(row.item);
      }
      onReorder?.({ ...event, items: nextItems });
    },
    [rows, onReorder],
  );
  const {
    items: dragItems,
    dragAndDrop,
    feedback,
  } = useDragAndDrop({
    values,
    boundary: table.element,
    selection: table.selectionMode === 'multiple' ? table.selection : undefined,
    disabledValues: table.disabledValues,
    onReorder: !tree && onReorder ? handleReorder : undefined,
    messages: dragMessages,
  });
  const reorderable = !!dragAndDrop;

  React.useLayoutEffect(() => (reorderable ? registerInteractive() : undefined), [reorderable, registerInteractive]);
  React.useLayoutEffect(() => {
    syncBodyRows({ values, tree });
  }, [values, tree, syncBodyRows]);

  const excludeEmptyRow = React.useCallback(
    (node: HTMLTableRowElement | null) => {
      if (node) {
        excludeFromNavigation(node);
      }
    },
    [excludeFromNavigation],
  );

  const content = React.useMemo(
    () =>
      rows.length === 0 && renderEmptyState ? (
        <tr ref={excludeEmptyRow}>
          <td colSpan={columnCount || undefined}>{renderEmptyState()}</td>
        </tr>
      ) : (
        rows.map(({ item, ...tableItem }) => (
          <TableItemContext.Provider
            key={tableItem.value}
            value={tableItem}
          >
            {children(item)}
          </TableItemContext.Provider>
        ))
      ),
    [rows, renderEmptyState, excludeEmptyRow, columnCount, children],
  );

  return (
    <Provider
      values={[
        [CompositeItemsContext, dragItems],
        [TableDragContext, dragAndDrop],
      ]}
    >
      {useRender({
        defaultTagName: 'tbody',
        render,
        ref,
        props: mergeProps<'tbody'>({ children: content }, otherProps),
      })}
      {reorderable && table.element?.parentElement ? (
        <Portal root={table.element.parentElement}>{feedback}</Portal>
      ) : null}
    </Provider>
  );
}

function visibleRows<Item>(
  items: readonly Item[],
  options: Pick<TableBodyProps<Item>, 'itemToStringValue' | 'itemToChildren'> & { expanded: string[] },
  depth = 0,
): VisibleRow<Item>[] {
  return items.flatMap((item, index) => {
    const value = options.itemToStringValue(item);
    const childItems = options.itemToChildren?.(item) ?? [];
    const row: VisibleRow<Item> = {
      item,
      value,
      depth,
      index,
      setSize: items.length,
      hasChildren: childItems.length > 0,
    };
    return options.expanded.includes(value) ? [row, ...visibleRows(childItems, options, depth + 1)] : [row];
  });
}
