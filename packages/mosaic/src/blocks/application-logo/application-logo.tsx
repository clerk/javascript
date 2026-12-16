import * as stylex from '@stylexjs/stylex';
import type * as React from 'react';

import { Card } from '../../components/card';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { reset } from '../../styles/reset.styles';
import { styles } from './application-logo.styles';

export type ApplicationLogoProps = {
  src: string;
  alt: string;
  href?: string;
  width?: number | null;
  height?: number | null;
};

export function ApplicationLogo({ src, alt, href, width, height }: ApplicationLogoProps): React.ReactNode {
  const image = (
    <img
      src={src}
      alt={alt}
      {...mergeStyleProps(
        themeProps('application-logo'),
        stylex.props(styles.image, width && height ? styles.sized(width, height) : null),
      )}
    />
  );

  return (
    <Card.Media>
      {href ? (
        <a
          href={href}
          {...mergeStyleProps(
            themeProps('application-logo-link'),
            stylex.props(reset.base, focusOutline.visible, styles.link),
          )}
        >
          {image}
        </a>
      ) : (
        image
      )}
    </Card.Media>
  );
}
