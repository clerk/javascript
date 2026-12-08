'use client';

import React from 'react';

import { ChipRoot, type ChipRootProps } from '../chip/chip-root';
import { type DefaultProps, mergeProps } from '../utils';
import { useTagInputContext } from './tag-input-context';

export type TagInputTagProps = ChipRootProps;

export const TagInputTag = React.forwardRef<HTMLDivElement, TagInputTagProps>(
  function TagInputTag(props, forwardedRef) {
    const { value: tagValue, ...otherProps } = props;
    const { tags } = useTagInputContext();

    const invalid = tags.find(tag => tag.value === tagValue)?.invalid ?? false;

    const defaultProps = (invalid ? { 'data-invalid': '' } : {}) satisfies DefaultProps<'div'>;

    return (
      <ChipRoot
        ref={forwardedRef}
        value={tagValue}
        {...mergeProps<'div'>(defaultProps, otherProps)}
      />
    );
  },
);
