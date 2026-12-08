'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { X } from '../../icons/glyphs/x';
import { useRender } from '../../primitives/utils';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { reset } from '../../styles/reset.styles';
import { styles as buttonStyles } from '../button/button.styles';
import { Icon } from '../icon';
import { styles } from './chip.styles';

export type ChipRootProps = MosaicComponentProps<'div'>;

const Root = React.forwardRef<HTMLDivElement, ChipRootProps>(function MosaicChipRoot(
  { render, xstyle, ...otherProps },
  ref,
) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeStyleProps(
      themeProps('chip'),
      stylex.props(reset.base, focusOutline.visible, styles.root, xstyle),
      otherProps,
    ),
  });
});

export type ChipMediaProps = MosaicComponentProps<'span'>;

const Media = React.forwardRef<HTMLSpanElement, ChipMediaProps>(function MosaicChipMedia(
  { render, xstyle, ...otherProps },
  ref,
) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeStyleProps(themeProps('chip-media'), stylex.props(reset.base, styles.media, xstyle), {
      'aria-hidden': true,
      ...otherProps,
    }),
  });
});

export type ChipLabelProps = MosaicComponentProps<'span'>;

const Label = React.forwardRef<HTMLSpanElement, ChipLabelProps>(function MosaicChipLabel(
  { render, xstyle, ...otherProps },
  ref,
) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeStyleProps(themeProps('chip-label'), stylex.props(reset.base, styles.label, xstyle), otherProps),
  });
});

export type ChipRemoveProps = MosaicComponentProps<'button'>;

const Remove = React.forwardRef<HTMLButtonElement, ChipRemoveProps>(function MosaicChipRemove(
  { render, xstyle, children, ...otherProps },
  ref,
) {
  return useRender({
    defaultTagName: 'button',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('chip-remove'),
        stylex.props(reset.base, styles.remove, buttonStyles.touchTarget, buttonStyles.touchTargetIcon, xstyle),
        otherProps,
      ),
      children: children ?? <Icon glyph={X} />,
    },
  });
});

export { Root as ChipRoot, Media as ChipMedia, Label as ChipLabel, Remove as ChipRemove };
