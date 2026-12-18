'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../../utils';
import type { ChartLineItem } from './types';

export type ChartLineProps = ComponentProps<'path'> & {
  /** An entry from the `Chart.Lines` children function. */
  line: ChartLineItem;
};

/** The curve of one series, broken where a value is missing. Renders nothing when no two neighbours have values. */
export const ChartLine = React.forwardRef<SVGPathElement, ChartLineProps>(function ChartLine(props, ref) {
  const { line, render, ...otherProps } = props;

  const ownProps = {
    d: line.path,
    fill: 'none',
  } satisfies DefaultProps<'path'>;

  return useRender({
    defaultTagName: 'path',
    render,
    ref,
    enabled: line.path !== '',
    state: { series: line.key },
    stateAttributesMapping: { series: (key: string) => ({ 'data-series': key }) },
    props: mergeProps<'path'>(ownProps, otherProps),
  });
});
