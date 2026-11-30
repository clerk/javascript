import * as stylex from '@stylexjs/stylex';

import { IconFrame } from '../../../components/icon';
import { Radio } from '../../../components/radio';
import { useMessages } from '../../../localization';
import { mergeStyleProps, themeProps } from '../../../props';
import { styles } from './access.styles';
import type { AccessProvider, ConnectionKind } from './access.types';
import { AccessProviderIcon, StepTitle } from './access-fields.view';

const SAML_PROVIDERS: readonly AccessProvider[] = ['okta', 'entra', 'google', 'saml'];
const OIDC_PROVIDERS: readonly AccessProvider[] = ['oidc'];

export function AccessProviderStep({
  kind,
  value,
  disabled,
  onChange,
}: {
  kind: ConnectionKind;
  value: AccessProvider;
  disabled?: boolean;
  onChange: (provider: AccessProvider) => void;
}) {
  const m = useMessages('organizationProfile').access;

  const renderCard = (provider: AccessProvider) => {
    const label = kind === 'directory' && provider === 'saml' ? m.customDirectory : m.providers[provider];
    return (
      <Radio.Card
        key={provider}
        value={provider}
      >
        <Radio.Media>
          <IconFrame
            filled={value !== provider}
            size='sm'
          >
            <AccessProviderIcon provider={provider} />
          </IconFrame>
        </Radio.Media>
        <Radio.Content>
          <Radio.Label>{label}</Radio.Label>
        </Radio.Content>
      </Radio.Card>
    );
  };

  return (
    <>
      <StepTitle>{m.chooseProvider}</StepTitle>
      <div {...stylex.props(styles.stepContent)}>
        <Radio.Group<AccessProvider>
          aria-label={m.chooseProvider}
          layout={kind === 'directory' ? 'grid' : 'stack'}
          value={value}
          disabled={disabled}
          onValueChange={next => {
            if (next) {
              onChange(next);
            }
          }}
          {...mergeStyleProps(themeProps('access-providers'))}
        >
          {kind === 'sso' ? (
            <>
              <Radio.Section
                layout='grid'
                label={m.saml}
              >
                {SAML_PROVIDERS.map(renderCard)}
              </Radio.Section>
              <Radio.Section
                layout='grid'
                label={m.oidc}
              >
                {OIDC_PROVIDERS.map(renderCard)}
              </Radio.Section>
            </>
          ) : (
            SAML_PROVIDERS.map(renderCard)
          )}
        </Radio.Group>
      </div>
    </>
  );
}
