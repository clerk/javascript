import { __internal_useOrganizationEnterpriseConnections } from '@clerk/shared/react';
import type {
  CreateOAuthTrustedIssuerParams,
  EnterpriseConnectionResource,
  OAuthTrustedIssuerResource,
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

import { Col, FormLabel, localizationKeys, Text, useLocalizations } from '../../customizables';

export type TrustedIssuerMutations = {
  createIssuer: (params: CreateOAuthTrustedIssuerParams) => Promise<unknown>;
  updateIssuer: (issuerId: string, params: UpdateOAuthTrustedIssuerParams) => Promise<unknown>;
};

type TrustedIssuerFormProps = FormProps & {
  issuer?: OAuthTrustedIssuerResource;
  mutations: TrustedIssuerMutations;
};

const NO_CONNECTION = '';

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

export const TrustedIssuerForm = withCardStateProvider((props: TrustedIssuerFormProps) => {
  const { issuer, mutations, onSuccess, onReset } = props;
  const card = useCardState();
  const isEditing = Boolean(issuer);

  const issuerField = useFormControl('issuer', '', {
    type: 'text',
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.issuerLabel'),
    placeholder: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.issuerPlaceholder'),
    isRequired: true,
  });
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
    isRequired: isEditing,
  });
  const allowedClientIdsField = useFormControl('allowedClientIds', issuer?.allowedClientIds.join(', ') ?? '', {
    type: 'text',
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.allowedClientIdsLabel'),
    infoText: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.allowedClientIdsHint'),
  });
  const [connectionId, setConnectionId] = useState(issuer?.enterpriseConnectionId ?? NO_CONNECTION);

  const fields = [issuerField, tenantField, jwksUriField, allowedClientIdsField];

  const canSubmit = isEditing ? jwksUriField.value.trim() !== '' : issuerField.value.trim() !== '';

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    fields.forEach(field => field.clearFeedback());

    const allowedClientIds = parseClientIds(allowedClientIdsField.value);
    const jwksUri = jwksUriField.value.trim();

    try {
      if (issuer) {
        await mutations.updateIssuer(issuer.id, {
          jwksUri: jwksUri !== issuer.jwksUri ? jwksUri : undefined,
          enterpriseConnectionId: toConnectionChange(connectionId, issuer.enterpriseConnectionId),
          allowedClientIds: sameClientIds(allowedClientIds, issuer.allowedClientIds) ? undefined : allowedClientIds,
        });
      } else {
        await mutations.createIssuer({
          issuer: issuerField.value.trim(),
          tenant: tenantField.value.trim() || undefined,
          jwksUri: jwksUri || undefined,
          enterpriseConnectionId: connectionId || undefined,
          allowedClientIds,
        });
      }
      onSuccess();
    } catch (err) {
      handleError(err as Error, fields, card.setError);
    }
  };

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
        {!issuer && (
          <>
            <Form.ControlRow elementId={issuerField.id}>
              <Form.PlainInput
                {...issuerField.props}
                autoFocus
                ignorePasswordManager
              />
            </Form.ControlRow>
            <Form.ControlRow elementId={tenantField.id}>
              <Form.PlainInput
                {...tenantField.props}
                isOptional
                ignorePasswordManager
              />
            </Form.ControlRow>
          </>
        )}
        <Form.ControlRow elementId={jwksUriField.id}>
          <Form.PlainInput
            {...jwksUriField.props}
            isOptional={!isEditing}
            ignorePasswordManager
          />
        </Form.ControlRow>
        <EnterpriseConnectionSelect
          value={connectionId}
          onChange={setConnectionId}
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

type ConnectionOption = { value: string; label: string };

const toConnectionOptions = (
  connections: EnterpriseConnectionResource[],
  currentId: string,
  noneLabel: string,
): ConnectionOption[] => {
  const options = [
    { value: NO_CONNECTION, label: noneLabel },
    ...connections.map(connection => ({
      value: connection.id,
      label: connection.domains.length > 0 ? `${connection.name} (${connection.domains.join(', ')})` : connection.name,
    })),
  ];

  if (currentId !== NO_CONNECTION && !connections.some(connection => connection.id === currentId)) {
    options.push({ value: currentId, label: currentId });
  }

  return options;
};

const EnterpriseConnectionSelect = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}): JSX.Element | null => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { t } = useLocalizations();
  const { data: connections, error } = __internal_useOrganizationEnterpriseConnections();

  if (error || (!connections?.length && value === NO_CONNECTION)) {
    return null;
  }

  const options = toConnectionOptions(
    connections ?? [],
    value,
    t(localizationKeys('organizationProfile.securityPage.trustedIssuersSection.form.connectionOption__none')),
  );

  return (
    <Col gap={2}>
      <FormLabel
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexDirection: 'row' }}
        htmlFor='enterprise-connection-field'
      >
        <Text
          as='span'
          variant='subtitle'
          localizationKey={localizationKeys(
            'organizationProfile.securityPage.trustedIssuersSection.form.connectionLabel',
          )}
        />
        <Text
          variant='caption'
          colorScheme='secondary'
          localizationKey={localizationKeys('formFieldHintText__optional')}
        />
      </FormLabel>
      <Select
        elementId='enterpriseConnection'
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
          id='enterprise-connection-field'
        />
        <SelectOptionList
          sx={t => ({
            paddingBlock: t.space.$1,
            color: t.colors.$colorForeground,
          })}
        />
      </Select>
    </Col>
  );
};
