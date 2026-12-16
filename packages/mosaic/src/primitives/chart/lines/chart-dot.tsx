'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../../utils';
import type { ChartDotItem } from './types';

export type ChartDotProps = ComponentProps<'circle'> & {
  /** An entry from a line's `dots`. */
  dot: ChartDotItem;
};

/** A dot at a value. Size it with the `r` attribute or CSS property. */
export const ChartDot = React.forwardRef<SVGCircleElement, ChartDotProps>(function ChartDot(props, ref) {
  const { dot, render, ...otherProps } = props;

  const ownProps = {
    cx: dot.x,
    cy: dot.y,
  } satisfies DefaultProps<'circle'>;

  return useRender({
    defaultTagName: 'circle',
    render,
    ref,
    state: { active: dot.active },
    stateAttributesMapping: { active: (active: boolean) => (active ? { 'data-active': '' } : null) },
    props: mergeProps<'circle'>(ownProps, otherProps),
  });
});
