'use client';

import React, { type CSSProperties } from 'react';

import { DirectionContext, readingDirectionKeys } from '../direction-provider';
import { useCompositeItem } from '../hooks/use-composite';
import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useRequiredContext } from '../utils/context';
import {
  TableContext,
  TableDragContext,
  TableItemContext,
  TableRowContext,
  type TableRowContextValue,
} from './table-context';
import { focusIsInChildRows, isOwnClick, openLink, type TableLink } from './table-dom';

export interface TableRowProps extends ComponentProps<'tr'>, Partial<TableLink> {
  /** Removes the row from keyboard navigation, selection and its action. @default false */
  disabled?: boolean;
  /** Lets the row expand before its children are loaded. @default false */
  expandable?: boolean;
}

export const TableRow = React.forwardRef<HTMLTableRowElement, TableRowProps>(function TableRow(props, ref) {
  const { render, disabled = false, expandable = false, href, target, rel, download, onClick, ...otherProps } = props;
  const direction = React.useContext(DirectionContext);
  const table = useRequiredContext(TableContext, 'Table.Root');
  const item = useRequiredContext(TableItemContext, 'Table.Body');
  const { value } = item;
  const drag = React.useContext(TableDragContext);
  const registerItem = useCompositeItem(value);
  const { registerDisabled, registerInteractive } = table;
  const elementRef = React.useRef<HTMLTableRowElement | null>(null);

  const actionable = !disabled && (onClick !== undefined || href !== undefined);
  const canSelect = !disabled && table.selectionMode !== 'none';
  const canExpand = table.tree && (item.hasChildren || expandable);
  const expanded = canExpand && table.expanded.includes(value);
  const hasSelection = table.selection.length > 0;
  const [rowHeaders, setRowHeaders] = React.useState<string[]>([]);

  const registerRowHeader = React.useCallback((id: string) => {
    setRowHeaders(ids => [...ids, id]);
    return () => setRowHeaders(ids => ids.filter(other => other !== id));
  }, []);

  React.useLayoutEffect(() => (actionable ? registerInteractive() : undefined), [actionable, registerInteractive]);
  React.useLayoutEffect(() => (disabled ? registerDisabled(value) : undefined), [disabled, value, registerDisabled]);

  const toggleSelected = React.useCallback(
    (options?: { range?: boolean }) => {
      if (canSelect) {
        table.toggleSelected(value, options);
      }
    },
    [canSelect, table, value],
  );

  const toggleExpanded = React.useCallback(() => {
    if (!canExpand) {
      return;
    }
    const element = elementRef.current;
    if (expanded && element && focusIsInChildRows(element)) {
      element.focus();
    }
    table.toggleExpanded(value);
  }, [canExpand, expanded, table, value]);

  const runAction = (event: React.MouseEvent<HTMLTableRowElement>) => {
    onClick?.(event);
    if (href !== undefined && !event.defaultPrevented) {
      openLink(event.currentTarget, { href, target, rel, download }, event);
    }
  };

  const style: CSSProperties & Record<`--${string}`, number> = { '--table-row-depth': item.depth };

  const rowContext = React.useMemo<TableRowContextValue>(
    () => ({
      disabled,
      canSelect,
      selected: table.selection.includes(value),
      canExpand,
      expanded,
      toggleSelected,
      toggleExpanded,
      rowHeaderIds: rowHeaders.length > 0 ? rowHeaders.join(' ') : undefined,
      registerRowHeader,
    }),
    [
      disabled,
      canSelect,
      table.selection,
      value,
      canExpand,
      expanded,
      toggleSelected,
      toggleExpanded,
      rowHeaders,
      registerRowHeader,
    ],
  );
  const { selected, rowHeaderIds } = rowContext;

  const defaultProps = {
    'aria-labelledby': rowHeaderIds,
    'aria-selected': canSelect ? selected : undefined,
    'aria-disabled': disabled || undefined,
    ...(table.tree
      ? {
          'aria-level': item.depth + 1,
          'aria-posinset': item.index + 1,
          'aria-setsize': item.setSize,
          'aria-expanded': canExpand ? expanded : undefined,
        }
      : {}),
    style,
    onMouseDown: (event: React.MouseEvent<HTMLTableRowElement>) => {
      if (drag?.keys && isOwnClick(event)) {
        event.preventDefault();
      }
    },
    onClick: (event: React.MouseEvent<HTMLTableRowElement>) => {
      if (disabled || !isOwnClick(event)) {
        return;
      }
      const pointer = event.detail !== 0;
      if (drag?.keys && pointer) {
        drag.dropOnItem(event);
      } else if (canSelect && pointer && (hasSelection || !actionable)) {
        toggleSelected({ range: event.shiftKey });
      } else if (actionable) {
        runAction(event);
      }
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLTableRowElement>) => {
      const element = event.currentTarget;
      const onRow = event.target === element;
      const onCell = event.target instanceof HTMLTableCellElement && event.target.parentElement === element;
      if (event.defaultPrevented || disabled || !(onRow || onCell)) {
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        if (actionable) {
          element.click();
        } else {
          toggleSelected();
        }
      } else if (event.key === ' ' && canSelect) {
        event.preventDefault();
        toggleSelected({ range: event.shiftKey });
      } else if (onRow && canExpand) {
        const { nextKey: expandKey, previousKey: collapseKey } = readingDirectionKeys(direction);
        if ((event.key === expandKey && !expanded) || (event.key === collapseKey && expanded)) {
          event.preventDefault();
          toggleExpanded();
        }
      }
    },
  } satisfies DefaultProps<'tr'>;

  const dragging = drag?.keys?.has(value);
  const dropPosition = drag?.target?.key === value ? drag.target.dropPosition : undefined;
  const state = { selected, disabled, expanded, actionable, dragging, dropPosition };

  return (
    <TableRowContext.Provider value={rowContext}>
      {useRender({
        defaultTagName: 'tr',
        render,
        ref: [elementRef, drag ? registerItem : undefined, ref],
        state,
        stateAttributesMapping: {
          selected: (v: boolean) => (v ? { 'data-selected': '' } : null),
          disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
          expanded: (v: boolean) => (v ? { 'data-expanded': '' } : null),
          actionable: (v: boolean) => (v ? { 'data-actionable': '' } : null),
          dragging: v => (v ? { 'data-dragging': '' } : null),
          dropPosition: v => (v ? { 'data-drop-position': v } : null),
        },
        props: mergeProps<'tr'>(defaultProps, otherProps),
      })}
    </TableRowContext.Provider>
  );
});
