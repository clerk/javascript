'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useRequiredContext } from '../utils/context';
import { TableDragContext, TableItemContext, TableRowContext, useRowHeaderLabel } from './table-context';

export interface TableDragHandleProps extends Omit<ComponentProps<'button'>, 'disabled'> {
  'aria-label': string;
}

export const TableDragHandle = React.forwardRef<HTMLButtonElement, TableDragHandleProps>(function TableDragHandle(
  { render, 'aria-label': label, ...otherProps },
  ref,
) {
  const { value } = useRequiredContext(TableItemContext, 'Table.Body');
  const { disabled } = useRequiredContext(TableRowContext, 'Table.Row');
  const drag = React.useContext(TableDragContext);
  const handle = drag?.getHandleProps(value);
  const name = handle?.['aria-label'] ?? label;
  const ownProps = {
    ...handle,
    ...useRowHeaderLabel(otherProps.id, name),
    'aria-label': name,
    disabled,
  } satisfies DefaultProps<'button'>;

  return useRender({
    defaultTagName: 'button',
    enabled: !!drag,
    render,
    ref,
    state: { disabled },
    stateAttributesMapping: { disabled: v => (v ? { 'data-disabled': '' } : null) },
    props: mergeProps<'button'>(ownProps, otherProps),
  });
});
