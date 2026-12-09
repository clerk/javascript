'use client';

import React from 'react';

import { type ComponentProps, mergeProps, useRender } from '../utils';
import { useTagInputContext } from './tag-input-context';

export type TagInputListProps = ComponentProps<'div'>;

export const TagInputList = React.forwardRef<HTMLDivElement, TagInputListProps>(function TagInputList(props, ref) {
  const { render, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledBy, ...otherProps } = props;
  const { value } = useTagInputContext();
  const hasTags = value.length > 0;

  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>(
      {
        role: hasTags ? 'toolbar' : undefined,
        'aria-label': hasTags ? ariaLabel : undefined,
        'aria-labelledby': hasTags ? ariaLabelledBy : undefined,
      },
      otherProps,
    ),
  });
});
