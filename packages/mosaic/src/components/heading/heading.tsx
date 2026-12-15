'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useRender } from '../../primitives/utils';
import { useContextProps } from '../../primitives/utils/context';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { reset } from '../../styles/reset.styles';
import type { TypographyColor, TypographySize } from '../../styles/typography.styles';
import { colors, sizes, styles as typographyStyles } from '../../styles/typography.styles';
import { styles as headingStyles } from './heading.styles';
import type { HeadingLevel } from './heading-level';

export interface HeadingProps extends MosaicComponentProps<'h2'> {
  size?: TypographySize;
  color?: TypographyColor;
  level?: HeadingLevel;
}

export const HeadingContext = React.createContext<Partial<HeadingProps> | null>(null);

/**
 * Themeable heading. Renders an `<h2>` by default, forwards refs, and supports
 * `size` and `color` variants. Pass `level` for a different heading level.
 */
export const Heading = React.forwardRef<HTMLHeadingElement, HeadingProps>(function MosaicHeading(rawProps, ref) {
  const {
    size = 'base',
    color = 'foreground',
    level = 2,
    render,
    xstyle,
    ...rest
  } = useContextProps(rawProps, HeadingContext);

  const Tag = `h${level}` as const;
  const props = mergeStyleProps(
    themeProps('heading', { size, color }),
    stylex.props(
      reset.base,
      focusOutline.programmatic,
      typographyStyles.base,
      headingStyles.base,
      sizes[size],
      colors[color],
      xstyle,
    ),
    rest,
  );

  // useRender only runs for `render` (function or element); Emotion processes `css`
  // inside the consumer's own JSX there. The no-render fallback must stay JSX —
  // React.createElement bypasses Emotion's factory, leaking css to the DOM.
  const element = useRender({
    defaultTagName: Tag,
    render,
    ref,
    enabled: Boolean(render),
    props,
  });
  if (element) {
    return element;
  }
  return (
    <Tag
      ref={ref}
      {...props}
    />
  );
});
