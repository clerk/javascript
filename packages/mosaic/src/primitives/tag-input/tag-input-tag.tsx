'use client';

import { inertProps } from '@clerk/shared/inert';
import React, { useCallback, useEffect, useRef } from 'react';

import { useTransition } from '../hooks/use-transition';
import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { TagContext, TagInputContext } from './tag-input-context';
import { useRequiredContext } from '../../utils/context';

export interface TagInputTagProps extends ComponentProps<'div'> {
  value: string;
}

export const TagInputTag = React.forwardRef<HTMLDivElement, TagInputTagProps>(
  function TagInputTag(props, forwardedRef) {
    const { render, value: tagValue, ...otherProps } = props;
    const { value, tags, disabled, remove, registerTag, onTagExited, navigateFromTag } = useRequiredContext(
      TagInputContext,
      'TagInput.Root',
    );

    const present = value.includes(tagValue);
    const invalid = tags.find(tag => tag.value === tagValue)?.invalid ?? false;

    const elementRef = useRef<HTMLDivElement | null>(null);
    const { mounted, transitionProps } = useTransition({ open: present, ref: elementRef, animateOnMount: true });

    useEffect(() => {
      if (!mounted) {
        onTagExited(tagValue);
      }
    }, [mounted, onTagExited, tagValue]);

    useEffect(() => () => onTagExited(tagValue), [onTagExited, tagValue]);

    const registerRef = useCallback(
      (element: HTMLDivElement | null) => {
        elementRef.current = element;
        registerTag(tagValue, element);
      },
      [registerTag, tagValue],
    );

    const state = { invalid, disabled };

    const defaultProps = {
      ...transitionProps,
      ...inertProps(!present),
      role: 'listitem',
      tabIndex: -1,
      'data-value': tagValue,
      'aria-hidden': present ? undefined : true,
      onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (event.target !== event.currentTarget) {
          return;
        }
        if (event.key === 'Backspace' || event.key === 'Delete') {
          event.preventDefault();
          if (!disabled) {
            remove(tagValue, event.key === 'Backspace' ? 'previous' : 'next');
          }
          return;
        }
        navigateFromTag(event);
      },
    } satisfies DefaultProps<'div'>;

    const element = useRender({
      defaultTagName: 'div',
      render,
      ref: [registerRef, forwardedRef],
      state,
      stateAttributesMapping: {
        invalid: (v: boolean) => (v ? { 'data-invalid': '' } : null),
        disabled: (v: boolean) => (v ? { 'data-disabled': '' } : null),
      },
      props: mergeProps<'div'>(defaultProps, otherProps),
    });

    if (!mounted) {
      return null;
    }

    return <TagContext.Provider value={tagValue}>{element}</TagContext.Provider>;
  },
);
