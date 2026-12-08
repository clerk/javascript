'use client';

import { inertProps } from '@clerk/shared/inert';
import { useMergeRefs } from '@floating-ui/react';
import React, { useEffect, useRef } from 'react';

import { ChipRoot, type ChipRootProps } from '../chip/chip-root';
import { useTransition } from '../hooks/use-transition';
import { type DefaultProps, mergeProps } from '../utils';
import { useTagInputContext } from './tag-input-context';

export type TagInputTagProps = ChipRootProps;

export const TagInputTag = React.forwardRef<HTMLDivElement, TagInputTagProps>(
  function TagInputTag(props, forwardedRef) {
    const { value: tagValue, ...otherProps } = props;
    const { value, tags, onTagExited } = useTagInputContext();

    const present = value.includes(tagValue);
    const invalid = tags.find(tag => tag.value === tagValue)?.invalid ?? false;

    const elementRef = useRef<HTMLDivElement | null>(null);
    const ref = useMergeRefs([elementRef, forwardedRef]);
    const { mounted, transitionProps } = useTransition({ open: present, ref: elementRef, animateOnMount: true });

    useEffect(() => {
      if (!mounted) {
        onTagExited(tagValue);
      }
    }, [mounted, onTagExited, tagValue]);

    useEffect(() => () => onTagExited(tagValue), [onTagExited, tagValue]);

    if (!mounted) {
      return null;
    }

    const defaultProps = {
      ...transitionProps,
      ...inertProps(!present),
      ...(invalid ? { 'data-invalid': '' } : {}),
      'aria-hidden': present ? undefined : true,
    } satisfies DefaultProps<'div'>;

    return (
      <ChipRoot
        ref={ref}
        value={tagValue}
        {...mergeProps<'div'>(defaultProps, otherProps)}
      />
    );
  },
);
