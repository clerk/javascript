'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import type { IconComponent } from '../../icons/glyph';
import { CheckmarkCircle } from '../../icons/glyphs/checkmark-circle';
import { ExclamationCircle } from '../../icons/glyphs/exclamation-circle';
import { InformationCircle } from '../../icons/glyphs/information-circle';
import { XCircle } from '../../icons/glyphs/x-circle';
import { useRender } from '../../primitives/utils';
import { Provider } from '../../primitives/utils/context';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { iconAlign } from '../../styles/icon-align.styles';
import { reset } from '../../styles/reset.styles';
import { ButtonContext, InternalButtonContext } from '../button/button.context';
import { Icon } from '../icon';
import { bannerActionsScope } from './banner.markers.stylex';
import { iconColors, rootColors, styles } from './banner.styles';

type BannerColor = 'neutral' | 'warning' | 'negative' | 'positive';

const DEFAULT_COLOR: BannerColor = 'neutral';

const ICONS: Record<BannerColor, IconComponent> = {
  neutral: InformationCircle,
  warning: ExclamationCircle,
  negative: XCircle,
  positive: CheckmarkCircle,
};

const ACTION_BUTTON_DEFAULTS = { size: 'xs', variant: 'outline', color: 'neutral' } as const;

const BannerColorContext = React.createContext<BannerColor>(DEFAULT_COLOR);

/** Props for the banner surface, including native `div` props and the Mosaic `render` escape hatch. */
export interface BannerRootProps extends MosaicComponentProps<'div'> {
  /** Semantic colour of the fill, border, icon, and copy. @default 'neutral' */
  color?: BannerColor;
}

const Root = React.forwardRef<HTMLDivElement, BannerRootProps>(function MosaicBannerRoot(
  { color = DEFAULT_COLOR, render, xstyle, children, ...rest },
  ref,
) {
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('banner-root', { color }),
        stylex.props(reset.base, styles.root, rootColors[color], xstyle),
        rest,
      ),
      children: (
        <>
          <Icon
            glyph={ICONS[color]}
            xstyle={[iconAlign.text, styles.icon, iconColors[color]]}
            {...themeProps('banner-icon')}
          />
          <div {...mergeStyleProps(themeProps('banner-body'), stylex.props(reset.base, styles.body))}>{children}</div>
        </>
      ),
    },
  });

  return <BannerColorContext.Provider value={color}>{element}</BannerColorContext.Provider>;
});

/** Props for the box that stacks the banner's label and description. */
export type BannerContentProps = MosaicComponentProps<'div'>;

const Content = React.forwardRef<HTMLDivElement, BannerContentProps>(function MosaicBannerContent(
  { render, xstyle, ...rest },
  ref,
) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(themeProps('banner-content'), stylex.props(reset.base, styles.content, xstyle), rest),
    },
  });
});

/** Props for the banner's headline. */
export type BannerLabelProps = MosaicComponentProps<'p'>;

const Label = React.forwardRef<HTMLSpanElement, BannerLabelProps>(function MosaicBannerLabel(
  { render, xstyle, ...rest },
  ref,
) {
  const color = React.useContext(BannerColorContext);
  return useRender({
    defaultTagName: 'p',
    render,
    ref,
    props: {
      ...mergeStyleProps(themeProps('banner-label', { color }), stylex.props(reset.base, styles.label, xstyle), rest),
    },
  });
});

/** Props for the banner's supporting copy. */
export type BannerDescriptionProps = MosaicComponentProps<'p'>;

const Description = React.forwardRef<HTMLParagraphElement, BannerDescriptionProps>(function MosaicBannerDescription(
  { render, xstyle, ...rest },
  ref,
) {
  const color = React.useContext(BannerColorContext);
  return useRender({
    defaultTagName: 'p',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('banner-description', { color }),
        stylex.props(reset.base, styles.description, xstyle),
        rest,
      ),
    },
  });
});

/** Props for the row of buttons beside the banner's content. */
export type BannerActionsProps = MosaicComponentProps<'div'>;

const Actions = React.forwardRef<HTMLDivElement, BannerActionsProps>(function MosaicBannerActions(
  { render, xstyle, ...rest },
  ref,
) {
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('banner-actions'),
        stylex.props(bannerActionsScope, reset.base, styles.actions, xstyle),
        rest,
      ),
    },
  });

  return (
    <Provider
      values={[
        [ButtonContext, ACTION_BUTTON_DEFAULTS],
        [InternalButtonContext, null],
      ]}
    >
      {element}
    </Provider>
  );
});

export {
  Root as BannerRoot,
  Content as BannerContent,
  Label as BannerLabel,
  Description as BannerDescription,
  Actions as BannerActions,
};
