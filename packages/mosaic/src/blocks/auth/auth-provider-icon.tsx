import * as stylex from '@stylexjs/stylex';

import { styles } from './auth.styles';
import type { AuthProvider } from './auth.types';

/** A provider's icon for a `ProviderButton`. A monochrome icon takes the button's text color, so it shows in light and dark themes. */
export function AuthProviderIcon({ provider }: { provider: AuthProvider }) {
  if (provider.monochromeIcon) {
    return (
      <span
        aria-hidden
        {...stylex.props(styles.providerIcon, styles.providerIconMasked, styles.providerIconMask(provider.iconUrl))}
      />
    );
  }
  return (
    <img
      src={provider.iconUrl}
      alt=''
      {...stylex.props(styles.providerIcon)}
    />
  );
}
