'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useRequiredContext } from '../utils/context';
import { ChartContext, SelectionContext } from './chart-context';

export type ChartCursorProps = ComponentProps<'div'>;

export const ChartCursor = React.forwardRef<HTMLDivElement, ChartCursorProps>(function ChartCursor(props, ref) {
  const { render, ...otherProps } = props;
  useRequiredContext(SelectionContext, 'Chart.Selection');
  const { chart } = useRequiredContext(ChartContext, 'Chart.Root');
  const { plot, currentCategory } = chart;

  const ownProps = {
    'aria-hidden': 'true',
    style: currentCategory
      ? {
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: currentCategory.x - plot.x,
          width: currentCategory.width,
          pointerEvents: 'none',
        }
      : undefined,
  } satisfies DefaultProps<'div'>;

  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    enabled: !!currentCategory,
    props: mergeProps<'div'>(ownProps, otherProps),
  });
});
