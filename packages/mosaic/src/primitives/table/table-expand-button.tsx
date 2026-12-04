'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { TableRowContext, useRowHeaderLabel, TableContext } from './table-context';
import { useRequiredContext } from '../../utils/context';

export type TableExpandButtonProps = ComponentProps<'button'>;

export const TableExpandButton = React.forwardRef<HTMLButtonElement, TableExpandButtonProps>(
  function TableExpandButton(props, ref) {
    const { render, ...otherProps } = props;
    const { excludeFromNavigation } = useRequiredContext(TableContext, 'Table.Root');
    const row = React.useContext(TableRowContext);
    const expanded = row?.expanded ?? false;
    const labelProps = useRowHeaderLabel(otherProps.id, otherProps['aria-label']);

    const register = React.useCallback(
      (node: HTMLButtonElement | null) => {
        if (node) {
          excludeFromNavigation(node);
        }
      },
      [excludeFromNavigation],
    );

    const ownProps = {
      ...labelProps,
      type: 'button',
      tabIndex: -1,
      'aria-expanded': expanded,
      onMouseDown: (event: React.MouseEvent<HTMLButtonElement>) => event.preventDefault(),
      onClick: () => row?.toggleExpanded(),
    } satisfies DefaultProps<'button'>;

    const state = { expanded };

    return useRender({
      defaultTagName: 'button',
      render,
      enabled: row?.canExpand ?? false,
      ref: [register, ref],
      state,
      stateAttributesMapping: {
        expanded: (v: boolean): Record<string, string> => (v ? { 'data-expanded': '' } : { 'data-collapsed': '' }),
      },
      props: mergeProps<'button'>(ownProps, otherProps),
    });
  },
);
