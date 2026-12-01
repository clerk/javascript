import * as stylex from '@stylexjs/stylex';
import * as React from 'react';

import { Card } from '../../components/card';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { reset } from '../../styles/reset.styles';
import { styles } from './application-logo.styles';

export type ApplicationLogoProps = {
  src: string;
  alt: string;
  href?: string;
};

export function ApplicationLogo({ src, alt, href }: ApplicationLogoProps): React.ReactNode {
  const [failedSrc, setFailedSrc] = React.useState<string>();
  if (failedSrc === src) {
    return null;
  }

  const image = (
    <img
      src={src}
      alt={alt}
      onError={() => setFailedSrc(src)}
      ref={node => {
        if (node?.complete) {
          node.decode().catch(() => setFailedSrc(src));
        }
      }}
      {...mergeStyleProps(themeProps('application-logo'), stylex.props(styles.image))}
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
