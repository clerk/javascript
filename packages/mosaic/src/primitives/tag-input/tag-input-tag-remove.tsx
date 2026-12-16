'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../utils';
import { useRequiredContext } from '../utils/context';
import { TagContext, TagInputContext } from './tag-input-context';

export type TagInputTagRemoveProps = ComponentProps<'button'>;

export const TagInputTagRemove = React.forwardRef<HTMLButtonElement, TagInputTagRemoveProps>(
  function TagInputTagRemove(props, forwardedRef) {
    const { render, ...otherProps } = props;
    const { disabled, remove } = useRequiredContext(TagInputContext, 'TagInput.Root');
    const tagValue = useRequiredContext(TagContext, 'TagInput.Tag');

    const defaultProps = {
      type: 'button',
      tabIndex: -1,
      disabled,
      // eslint-disable-next-line mosaic/no-unlocalized-jsx -- Standalone primitives have no localization provider; the styled component supplies localized copy.
      'aria-label': `Remove ${tagValue}`,
      onClick: () => {
        if (!disabled) {
          remove(tagValue, 'input');
        }
      },
    } satisfies DefaultProps<'button'>;

    return useRender({
      defaultTagName: 'button',
      render,
      ref: forwardedRef,
      props: mergeProps<'button'>(defaultProps, otherProps),
    });
  },
);
