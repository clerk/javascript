import * as stylex from '@stylexjs/stylex';

import type { IconFrameProps } from '../../../components/icon';
import { IconFrame } from '../../../components/icon';
import { mergeStyleProps, themeProps } from '../../../props';
import { styles } from './organization-profile-access-panel.styles';

export interface AccessConnectionLogoProps {
  name: string;
  logoPublicUrl: string | null;
  size?: IconFrameProps['size'];
}

export function AccessConnectionLogo({ name, logoPublicUrl, size = 'md' }: AccessConnectionLogoProps) {
  const url = logoPublicUrl?.trim();
  return (
    <IconFrame
      filled
      bordered={false}
      size={size}
    >
      {url ? (
        <img
          src={url}
          alt=''
          aria-hidden
          {...mergeStyleProps(themeProps('access-connection-logo'), stylex.props(styles.logo))}
        />
      ) : (
        <span
          aria-hidden
          {...mergeStyleProps(themeProps('access-connection-logo'), stylex.props(styles.logoFallback))}
        >
          {name.trim().charAt(0).toUpperCase()}
        </span>
      )}
    </IconFrame>
  );
}
