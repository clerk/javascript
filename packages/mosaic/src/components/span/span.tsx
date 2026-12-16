'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useRender } from '../../primitives/utils';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { reset } from '../../styles/reset.styles';
import type { TypographyColor } from '../../styles/typography.styles';
import { colors } from '../../styles/typography.styles';

export interface SpanProps extends MosaicComponentProps<'span'> {
  color?: TypographyColor;
}

export const Span = React.forwardRef<HTMLSpanElement, SpanProps>(function MosaicSpan(
  { color, render, xstyle, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: mergeStyleProps(
      themeProps('span', { color }),
      stylex.props(reset.base, color && colors[color], xstyle),
      rest,
    ),
  });
});
