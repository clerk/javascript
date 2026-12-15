'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useRender } from '../../primitives/utils';
import { useContextProps } from '../../primitives/utils/context';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { reset } from '../../styles/reset.styles';
import { withTruncatableLabel } from '../../utils/truncatable-label';
import { BadgeContext } from './badge.context';
import { colors, styles } from './badge.styles';

export type BadgeProps = MosaicComponentProps<'span'> & {
  color?: 'primary' | 'neutral' | 'warning' | 'negative' | 'positive';
};

/**
 * A small label that annotates adjacent content with a status or category. Renders a
 * `span` by default and forwards its ref; `color` sets the semantic color and `render`
 * swaps the element for polymorphism (e.g. a link).
 *
 * @example
 * // Default (primary)
 * <Badge>New</Badge>
 *
 * @example
 * // Semantic color
 * <Badge color='positive'>Active</Badge>
 * <Badge color='negative'>Failed</Badge>
 *
 * @example
 * // Polymorphic: render as a link
 * <Badge render={<a href='/billing' />}>Upgrade</Badge>
 */
export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(function MosaicBadge(rawProps, ref) {
  const { children, color = 'primary', render, xstyle, ...rest } = useContextProps(rawProps, BadgeContext);
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('badge', { color }),
        stylex.props(reset.base, styles.base, colors[color], focusOutline.visible, xstyle),
        rest,
      ),
      children: withTruncatableLabel(children),
    },
  });
});
