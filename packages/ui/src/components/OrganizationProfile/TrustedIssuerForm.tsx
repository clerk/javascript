import { isClerkAPIResponseError } from '@clerk/shared/error';
import { __internal_useOrganizationEnterpriseConnections } from '@clerk/shared/react';
import type {
  CreateOAuthTrustedIssuerParams,
  EnterpriseConnectionResource,
  OAuthTrustedIssuerResource,
  SelectId,
  UpdateOAuthTrustedIssuerParams,
} from '@clerk/shared/types';
import type { FormEvent } from 'react';
import { useRef, useState } from 'react';

import { useCardState, withCardStateProvider } from '@/ui/elements/contexts';
import { Form } from '@/ui/elements/Form';
import { FormButtons } from '@/ui/elements/FormButtons';
import type { FormProps } from '@/ui/elements/FormContainer';
import { FormContainer } from '@/ui/elements/FormContainer';
import { Select, SelectButton, SelectOptionList } from '@/ui/elements/Select';
import { ChevronUpDown } from '@/ui/icons';
import { handleError } from '@/ui/utils/errorHandler';
import { useFormControl } from '@/ui/utils/useFormControl';

import type { LocalizationKey } from '../../customizables';
import { Col, FormLabel, localizationKeys, Text, useLocalizations } from '../../customizables';

export type TrustedIssuerMutations = {
  createIssuer: (params: CreateOAuthTrustedIssuerParams) => Promise<unknown>;
  updateIssuer: (issuerId: string, params: UpdateOAuthTrustedIssuerParams) => Promise<unknown>;
};

type TrustedIssuerFormProps = FormProps & {
  issuer?: OAuthTrustedIssuerResource;
  mutations: TrustedIssuerMutations;
};

type SelectOption = { value: string; label: string };

const NO_CONNECTION = '';
const SELECT_PARAMS = ['enterprise_connection_id', 'access_token_ttl'];
const NO_TOKEN_LIFETIME = '';

const TOKEN_LIFETIME_PRESETS: { seconds: number; label: LocalizationKey }[] = [
  {
    seconds: 5 * 60,
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.tokenLifetimeOption__5m'),
  },
  {
    seconds: 15 * 60,
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.tokenLifetimeOption__15m'),
  },
  {
    seconds: 60 * 60,
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.tokenLifetimeOption__1h'),
  },
  {
    seconds: 8 * 60 * 60,
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.tokenLifetimeOption__8h'),
  },
  {
    seconds: 24 * 60 * 60,
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.tokenLifetimeOption__1d'),
  },
  {
    seconds: 7 * 24 * 60 * 60,
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.tokenLifetimeOption__7d'),
  },
];

const parseClientIds = (value: string): string[] => [...new Set(value.split(/[\s,]+/).filter(Boolean))];

const sameClientIds = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every(clientId => b.includes(clientId));

const toConnectionChange = (selectedId: string, currentId: string | null): string | null | undefined => {
  if (selectedId === (currentId ?? NO_CONNECTION)) {
    return undefined;
  }
  if (selectedId === NO_CONNECTION) {
    return null;
  }
  return selectedId;
};

const toTokenLifetimeValue = (seconds: number | null | undefined): string =>
  seconds ? String(seconds) : NO_TOKEN_LIFETIME;

const toTokenLifetimeChange = (selected: string, current: number | null): number | null | undefined => {
  if (selected === toTokenLifetimeValue(current)) {
    return undefined;
  }
  if (selected === NO_TOKEN_LIFETIME) {
    return null;
  }
  return Number(selected);
};

const canInferIssuer = (connection: EnterpriseConnectionResource | undefined): boolean =>
  Boolean(connection?.oauthConfig?.discoveryUrl);

const CLAUDE_ISSUER_HOST = 'identity.anthropic.com';
const CLAUDE_ISSUER_PATH = /^\/issuers\/[^/]+$/;

const isClaudeIssuer = (value: string): boolean => {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  return (
    url.protocol === 'https:' &&
    url.host === CLAUDE_ISSUER_HOST &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash &&
    CLAUDE_ISSUER_PATH.test(url.pathname)
  );
};

export const TrustedIssuerForm = withCardStateProvider((props: TrustedIssuerFormProps) => {
  const { issuer, mutations, onSuccess, onReset } = props;
  const card = useCardState();
  const isEditing = Boolean(issuer);

  const { data: connections, error: connectionsError } = __internal_useOrganizationEnterpriseConnections();
  const [connectionId, setConnectionId] = useState(issuer?.enterpriseConnectionId ?? NO_CONNECTION);
  const [tokenLifetime, setTokenLifetime] = useState(toTokenLifetimeValue(issuer?.accessTokenTtl));

  const issuerField = useFormControl('issuer', '', {
    type: 'text',
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.issuerLabel'),
    placeholder: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.issuerPlaceholder'),
  });

  const isClaude = isClaudeIssuer(issuer?.issuer ?? issuerField.value);
  const selectedConnection = isClaude ? undefined : connections?.find(connection => connection.id === connectionId);
  const issuerIsInferred = !isEditing && canInferIssuer(selectedConnection);

  const tenantField = useFormControl('tenant', '', {
    type: 'text',
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.tenantLabel'),
  });
  const jwksUriField = useFormControl('jwksUri', issuer?.jwksUri ?? '', {
    type: 'text',
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.jwksUriLabel'),
    infoText: isEditing
      ? undefined
      : localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.jwksUriHint'),
    isRequired: isEditing && !isClaude,
  });
  const allowedClientIdsField = useFormControl('allowedClientIds', issuer?.allowedClientIds.join(', ') ?? '', {
    type: 'text',
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.allowedClientIdsLabel'),
    infoText: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.allowedClientIdsHint'),
  });

  const fields = [issuerField, tenantField, jwksUriField, allowedClientIdsField];

  const canSubmit = isEditing
    ? isClaude || jwksUriField.value.trim() !== ''
    : issuerField.value.trim() !== '' || issuerIsInferred;

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    fields.forEach(field => field.clearFeedback());

    const allowedClientIds = parseClientIds(allowedClientIdsField.value);
    const jwksUri = jwksUriField.value.trim();

    try {
      if (issuer) {
        await mutations.updateIssuer(issuer.id, {
          jwksUri: isClaude || jwksUri === issuer.jwksUri ? undefined : jwksUri,
          enterpriseConnectionId: isClaude
            ? undefined
            : toConnectionChange(connectionId, issuer.enterpriseConnectionId),
          allowedClientIds: sameClientIds(allowedClientIds, issuer.allowedClientIds) ? undefined : allowedClientIds,
          accessTokenTtl: toTokenLifetimeChange(tokenLifetime, issuer.accessTokenTtl),
        });
      } else {
        await mutations.createIssuer({
          issuer: issuerField.value.trim() || undefined,
          tenant: isClaude ? undefined : tenantField.value.trim() || undefined,
          jwksUri: isClaude ? undefined : jwksUri || undefined,
          enterpriseConnectionId: isClaude ? undefined : connectionId || undefined,
          allowedClientIds,
          accessTokenTtl: tokenLifetime ? Number(tokenLifetime) : undefined,
        });
      }
      onSuccess();
    } catch (err) {
      handleError(err as Error, fields, card.setError);
      const selectError = isClerkAPIResponseError(err)
        ? err.errors.find(error => SELECT_PARAMS.includes(error.meta?.paramName ?? ''))
        : undefined;
      if (selectError) {
        card.setError(selectError);
      }
    }
  };

  const showConnectionSelect =
    !isClaude && !connectionsError && (Boolean(connections?.length) || connectionId !== NO_CONNECTION);

  return (
    <FormContainer
      headerTitle={
        issuer
          ? localizationKeys('organizationProfile.securityPage.trustedIssuersSection.editForm.title')
          : localizationKeys('organizationProfile.securityPage.trustedIssuersSection.createForm.title')
      }
      headerSubtitle={
        issuer
          ? localizationKeys('organizationProfile.securityPage.trustedIssuersSection.editForm.subtitle', {
              issuer: issuer.issuer,
            })
          : localizationKeys('organizationProfile.securityPage.trustedIssuersSection.createForm.subtitle')
      }
    >
      <Form.Root onSubmit={onSubmit}>
        {showConnectionSelect && (
          <EnterpriseConnectionSelect
            connections={connections ?? []}
            value={connectionId}
            onChange={setConnectionId}
          />
        )}
        {!issuer && (
          <>
            <Col gap={2}>
              <Form.ControlRow elementId={issuerField.id}>
                <Form.PlainInput
                  {...issuerField.props}
                  isRequired={!issuerIsInferred}
                  isOptional={issuerIsInferred}
                  ignorePasswordManager
                />
              </Form.ControlRow>
              {isClaude && (
                <Text
                  variant='caption'
                  colorScheme='secondary'
                  localizationKey={localizationKeys(
                    'organizationProfile.securityPage.trustedIssuersSection.form.issuerHint__claude',
                  )}
                />
              )}
              {issuerIsInferred && selectedConnection && (
                <Text
                  variant='caption'
                  colorScheme='secondary'
                  localizationKey={localizationKeys(
                    'organizationProfile.securityPage.trustedIssuersSection.form.issuerHint__fromConnection',
                    { connection: selectedConnection.name },
                  )}
                />
              )}
            </Col>
            {!isClaude && (
              <Form.ControlRow elementId={tenantField.id}>
                <Form.PlainInput
                  {...tenantField.props}
                  isOptional
                  ignorePasswordManager
                />
              </Form.ControlRow>
            )}
          </>
        )}
        {!isClaude && (
          <Form.ControlRow elementId={jwksUriField.id}>
            <Form.PlainInput
              {...jwksUriField.props}
              isOptional={!isEditing}
              ignorePasswordManager
            />
          </Form.ControlRow>
        )}
        <TokenLifetimeSelect
          value={tokenLifetime}
          onChange={setTokenLifetime}
        />
        <Form.ControlRow elementId={allowedClientIdsField.id}>
          <Form.PlainInput
            {...allowedClientIdsField.props}
            isOptional
            ignorePasswordManager
          />
        </Form.ControlRow>
        <FormButtons
          isDisabled={!canSubmit}
          onReset={onReset}
        />
      </Form.Root>
    </FormContainer>
  );
});

const EnterpriseConnectionSelect = ({
  connections,
  value,
  onChange,
}: {
  connections: EnterpriseConnectionResource[];
  value: string;
  onChange: (value: string) => void;
}): JSX.Element => {
  const { t } = useLocalizations();

  const options: SelectOption[] = [
    {
      value: NO_CONNECTION,
      label: t(localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.connectionOption__none')),
    },
    ...connections.map(connection => ({
      value: connection.id,
      label: connection.domains.length > 0 ? `${connection.name} (${connection.domains.join(', ')})` : connection.name,
    })),
  ];

  if (value !== NO_CONNECTION && !connections.some(connection => connection.id === value)) {
    options.push({ value, label: value });
  }

  return (
    <LabeledSelect
      id='enterprise-connection-field'
      elementId='enterpriseConnection'
      label={localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.connectionLabel')}
      options={options}
      value={value}
      onChange={onChange}
    />
  );
};

const TokenLifetimeSelect = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}): JSX.Element => {
  const { t } = useLocalizations();

  const options: SelectOption[] = [
    {
      value: NO_TOKEN_LIFETIME,
      label: t(
        localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.tokenLifetimeOption__none'),
      ),
    },
    ...TOKEN_LIFETIME_PRESETS.map(preset => ({ value: String(preset.seconds), label: t(preset.label) })),
  ];

  if (!options.some(option => option.value === value)) {
    options.push({
      value,
      label: t(
        localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.tokenLifetimeOption__seconds', {
          seconds: value,
        }),
      ),
    });
  }

  return (
    <LabeledSelect
      id='token-lifetime-field'
      elementId='tokenLifetime'
      label={localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.tokenLifetimeLabel')}
      hint={localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.tokenLifetimeHint')}
      options={options}
      value={value}
      onChange={onChange}
    />
  );
};

type LabeledSelectProps = {
  id: string;
  elementId: SelectId;
  label: LocalizationKey;
  hint?: LocalizationKey;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
};

const LabeledSelect = ({ id, elementId, label, hint, options, value, onChange }: LabeledSelectProps): JSX.Element => {
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <Col gap={2}>
      <FormLabel
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexDirection: 'row' }}
        htmlFor={id}
      >
        <Text
          as='span'
          variant='subtitle'
          localizationKey={label}
        />
        <Text
          variant='caption'
          colorScheme='secondary'
          localizationKey={localizationKeys('formFieldHintText__optional')}
        />
      </FormLabel>
      <Select
        elementId={elementId}
        options={options}
        value={value}
        onChange={option => onChange(option.value)}
        referenceElement={buttonRef}
      >
        <SelectButton
          ref={buttonRef}
          icon={ChevronUpDown}
          sx={t => ({
            justifyContent: 'space-between',
            backgroundColor: t.colors.$colorBackground,
          })}
          id={id}
        />
        <SelectOptionList
          sx={t => ({
            paddingBlock: t.space.$1,
            color: t.colors.$colorForeground,
          })}
        />
      </Select>
      {hint && (
        <Text
          variant='caption'
          colorScheme='secondary'
          localizationKey={hint}
        />
      )}
    </Col>
  );
};
