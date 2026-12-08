'use client';

import * as stylex from '@stylexjs/stylex';
import type { ReactElement, ReactNode } from 'react';

import { mergeStyleProps, themeProps } from '../../props';
import { reset } from '../../styles/reset.styles';
import { truncationStyles } from '../../styles/typography.styles';
import { useSlot } from './switcher.context';
import { styles } from './switcher-header.styles';

export interface SwitcherHeaderProps {
  avatar: ReactNode;
  title: string;
  titleBadge?: ReactNode;
  description?: ReactNode;
}

export function SwitcherHeader({ avatar, title, titleBadge, description }: SwitcherHeaderProps): ReactElement {
  const slot = useSlot();
  const heading = (
    <div
      {...mergeStyleProps(
        themeProps(slot('header-title')),
        stylex.props(reset.base, styles.title, titleBadge ? styles.titleBadged : null, truncationStyles.singleLine),
      )}
    >
      {title}
    </div>
  );
  return (
    <div {...mergeStyleProps(themeProps(slot('header')), stylex.props(reset.base, styles.root))}>
      {avatar}
      <div {...mergeStyleProps(themeProps(slot('header-content')), stylex.props(reset.base, styles.content))}>
        {titleBadge ? (
          <div {...stylex.props(reset.base, styles.titleRow)}>
            {heading}
            <span
              {...mergeStyleProps(themeProps(slot('header-title-badge')), stylex.props(reset.base, styles.titleBadge))}
            >
              {titleBadge}
            </span>
          </div>
        ) : (
          heading
        )}
        {description ? (
          <div
            {...mergeStyleProps(
              themeProps(slot('header-description')),
              stylex.props(reset.base, styles.description, truncationStyles.singleLine),
            )}
          >
            {description}
          </div>
        ) : null}
      </div>
    </div>
  );
}
