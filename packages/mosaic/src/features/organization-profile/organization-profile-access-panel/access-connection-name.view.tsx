import { iconImageUrl } from '@clerk/shared/constants';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { ProviderIcon } from '../../../blocks/provider-icon';
import { Icon } from '../../../components/icon';
import { Key } from '../../../icons/glyphs/key';
import { isMonochromeProvider } from '../../../utils/provider';
import { styles } from './organization-profile-access-panel.styles';

function resolveProviderIconId(provider: string): string | null {
  switch (provider) {
    case 'saml_okta':
    case 'okta':
      return 'okta';
    case 'saml_microsoft':
    case 'entra':
      return 'microsoft';
    case 'saml_google':
    case 'google':
      return 'google';
    case 'saml_custom':
    case 'custom':
      return 'saml';
    case 'oidc_github_enterprise':
      return 'github';
    case 'oidc_gitlab':
      return 'gitlab';
    default:
      return null;
  }
}

export function AccessProviderIcon({ provider, logoPublicUrl }: { provider: string; logoPublicUrl?: string | null }) {
  const iconId = resolveProviderIconId(provider);
  const defaultIconUrl = iconId ? iconImageUrl(iconId) : null;
  const iconUrl = logoPublicUrl?.trim() || defaultIconUrl;
  if (!iconUrl) {
    return <Icon glyph={Key} />;
  }
  return (
    <ProviderIcon
      id={iconId ?? provider}
      name={provider}
      iconUrl={iconUrl}
      monochromeIcon={iconUrl === defaultIconUrl && isMonochromeProvider(iconId ?? provider)}
    />
  );
}

export function AccessConnectionName({
  connection,
  prefix,
}: {
  connection: { name: string; provider: string; logoPublicUrl?: string | null };
  prefix?: ReactNode;
}) {
  return (
    <span {...stylex.props(styles.connectionName)}>
      {prefix}
      <span {...stylex.props(styles.connectionIcon)}>
        <AccessProviderIcon
          provider={connection.provider}
          logoPublicUrl={connection.logoPublicUrl}
        />
      </span>
      {connection.name}
    </span>
  );
}
