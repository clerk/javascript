'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { TableHeaderContext, TableContext } from './table-context';
import { useRequiredContext } from '../../utils/context';

export type TableHeaderProps = ComponentProps<'thead'>;

export const TableHeader = React.forwardRef<HTMLTableSectionElement, TableHeaderProps>(
  function TableHeader(props, ref) {
    const { render, children, ...otherProps } = props;
    useRequiredContext(TableContext, 'Table.Root');

    const defaultProps = {
      children: <tr>{children}</tr>,
    } satisfies DefaultProps<'thead'>;

    return (
      <TableHeaderContext.Provider value>
        {useRender({
          defaultTagName: 'thead',
          render,
          ref,
          props: mergeProps<'thead'>(defaultProps, otherProps),
        })}
      </TableHeaderContext.Provider>
    );
  },
);
