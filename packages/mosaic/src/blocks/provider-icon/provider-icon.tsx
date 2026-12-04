import * as stylex from '@stylexjs/stylex';

import { mergeStyleProps, themeProps } from '../../props';
import { kebabCase } from '../../utils/kebab-case';
import { providerId } from '../../utils/provider';
import { styles } from './provider-icon.styles';

export interface ProviderIconProps {
  /** The provider, such as `oauth_github` or `okx_wallet`. Sets the `data-provider` styling hook, without an `oauth_` or `saml_` prefix. */
  id?: string;
  /** The provider's name. Its first letter stands in when there is no `iconUrl`. */
  name: string;
  iconUrl?: string;
  /** Draws a one-color logo, such as GitHub's, in the text color so it shows in light and dark themes. Set it with `isMonochromeProvider`. */
  monochromeIcon?: boolean;
}

/** A provider's 16px logo, for a `ProviderButton` or a row's media. Decorative: the button or row names the provider. */
export function ProviderIcon({ id, name, iconUrl, monochromeIcon = false }: ProviderIconProps) {
  const provider = id ? providerId(id) : undefined;
  const url = iconUrl?.trim();
  const slot = themeProps('provider-icon', { provider: provider && kebabCase(provider) });
  const offset = provider === 'apple' && styles.appleOffset;

  if (url && monochromeIcon) {
    return (
      <span
        aria-hidden
        {...mergeStyleProps(slot, stylex.props(styles.masked, styles.mask(url), offset))}
      />
    );
  }
  if (url) {
    return (
      <img
        src={url}
        alt=''
        aria-hidden
        {...mergeStyleProps(slot, stylex.props(styles.icon, offset))}
      />
    );
  }
  return (
    <span
      aria-hidden
      {...mergeStyleProps(slot, stylex.props(styles.fallback))}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
