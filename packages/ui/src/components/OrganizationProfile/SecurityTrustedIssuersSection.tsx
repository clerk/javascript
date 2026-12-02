import { isClerkAPIResponseError } from '@clerk/shared/error';
import { __internal_useOrganizationOAuthTrustedIssuers } from '@clerk/shared/react';
import type { OAuthTrustedIssuerResource, OAuthTrustedIssuerState } from '@clerk/shared/types';

import { Alert } from '@/ui/elements/Alert';
import { ProfileSection } from '@/ui/elements/Section';
import { ThreeDotsMenu } from '@/ui/elements/ThreeDotsMenu';
import { timeAgo } from '@/ui/utils/timeAgo';

import { RemoveResourceForm } from '../../common';
import type { LocalizationKey } from '../../customizables';
import { Badge, Col, descriptors, Flex, localizationKeys, Spinner, Text, useLocalizations } from '../../customizables';
import { Action } from '../../elements/Action';
import { useActionContext } from '../../elements/Action/ActionRoot';
import type { TrustedIssuerMutations } from './TrustedIssuerForm';
import { TrustedIssuerForm } from './TrustedIssuerForm';

const isFeatureNotEnabledError = (error: Error | null): boolean =>
  error !== null && isClerkAPIResponseError(error) && error.errors.some(e => e.code === 'feature_not_enabled');

const STATUS_BADGES: Record<
  OAuthTrustedIssuerState,
  { colorScheme: 'primary' | 'success' | 'danger'; label: LocalizationKey }
> = {
  never_used: {
    colorScheme: 'primary',
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.badge__neverUsed'),
  },
  working: {
    colorScheme: 'success',
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.badge__working'),
  },
  failing: {
    colorScheme: 'danger',
    label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.badge__failing'),
  },
};

export const SecurityTrustedIssuersSection = (): JSX.Element | null => {
  const { data, isLoading, error, createIssuer, updateIssuer, deleteIssuer } =
    __internal_useOrganizationOAuthTrustedIssuers();

  if (isFeatureNotEnabledError(error)) {
    return null;
  }

  const mutations: TrustedIssuerMutations = { createIssuer, updateIssuer };
  const issuers = data ?? [];

  return (
    <ProfileSection.Root
      title={localizationKeys('organizationProfile.securityPage.trustedIssuersSection.title')}
      id='trustedIssuers'
      centered={false}
    >
      <Action.Root>
        <Col
          gap={4}
          sx={{ width: '100%' }}
        >
          {isLoading ? (
            <Spinner
              size='xs'
              colorScheme='neutral'
              elementDescriptor={descriptors.spinner}
            />
          ) : error ? (
            <Alert
              variant='danger'
              title={localizationKeys('organizationProfile.securityPage.trustedIssuersSection.error__load')}
              subtitle={error.message}
            />
          ) : (
            issuers.length > 0 && (
              <ProfileSection.ItemList id='trustedIssuers'>
                {issuers.map(issuer => (
                  <TrustedIssuerRow
                    key={issuer.id}
                    issuer={issuer}
                    mutations={mutations}
                    deleteIssuer={deleteIssuer}
                  />
                ))}
              </ProfileSection.ItemList>
            )
          )}

          <Col sx={{ width: '100%' }}>
            <Action.Trigger value='add'>
              <ProfileSection.ArrowButton
                id='trustedIssuers'
                localizationKey={localizationKeys(
                  'organizationProfile.securityPage.trustedIssuersSection.primaryButton',
                )}
              />
            </Action.Trigger>
            <Text
              as='p'
              elementDescriptor={descriptors.organizationProfileSecurityTrustedIssuersDescription}
              colorScheme='secondary'
              sx={t => ({ paddingInlineStart: t.space.$8x5 })}
              localizationKey={localizationKeys('organizationProfile.securityPage.trustedIssuersSection.description')}
            />
          </Col>

          <Action.Open value='add'>
            <Action.Card>
              <AddTrustedIssuerScreen mutations={mutations} />
            </Action.Card>
          </Action.Open>
        </Col>
      </Action.Root>
    </ProfileSection.Root>
  );
};

const AddTrustedIssuerScreen = ({ mutations }: { mutations: TrustedIssuerMutations }): JSX.Element => {
  const { close } = useActionContext();
  return (
    <TrustedIssuerForm
      mutations={mutations}
      onSuccess={close}
      onReset={close}
    />
  );
};

type TrustedIssuerRowProps = {
  issuer: OAuthTrustedIssuerResource;
  mutations: TrustedIssuerMutations;
  deleteIssuer: (issuerId: string) => Promise<unknown>;
};

const TrustedIssuerRow = ({ issuer, mutations, deleteIssuer }: TrustedIssuerRowProps): JSX.Element => {
  const badge = STATUS_BADGES[issuer.status.state] ?? STATUS_BADGES.never_used;

  return (
    <Action.Root>
      <Col
        elementDescriptor={descriptors.organizationProfileSecurityTrustedIssuerRow}
        gap={2}
        sx={{ width: '100%' }}
      >
        <ProfileSection.Item id='trustedIssuers'>
          <Col sx={{ minWidth: 0, flex: 1 }}>
            <Text
              as='span'
              sx={{ overflowWrap: 'anywhere' }}
            >
              {issuer.issuer}
            </Text>
            {issuer.tenant && (
              <Text
                as='span'
                colorScheme='secondary'
                variant='caption'
                sx={{ overflowWrap: 'anywhere' }}
                localizationKey={localizationKeys('organizationProfile.securityPage.trustedIssuersSection.tenant', {
                  tenant: issuer.tenant,
                })}
              />
            )}
            <TrustedIssuerActivity issuer={issuer} />
          </Col>

          <Flex
            align='center'
            sx={t => ({ gap: t.space.$2 })}
          >
            <Badge
              elementDescriptor={descriptors.organizationProfileSecurityTrustedIssuerBadge}
              elementId={descriptors.organizationProfileSecurityTrustedIssuerBadge.setId(issuer.status.state)}
              colorScheme={badge.colorScheme}
              localizationKey={badge.label}
            />
            <TrustedIssuerMenu />
          </Flex>
        </ProfileSection.Item>

        {issuer.status.state === 'failing' && <TrustedIssuerFailure issuer={issuer} />}
      </Col>

      <Action.Open value='edit'>
        <Action.Card>
          <EditTrustedIssuerScreen
            issuer={issuer}
            mutations={mutations}
          />
        </Action.Card>
      </Action.Open>

      <Action.Open value='remove'>
        <Action.Card variant='destructive'>
          <RemoveTrustedIssuerScreen
            issuer={issuer}
            deleteIssuer={deleteIssuer}
          />
        </Action.Card>
      </Action.Open>
    </Action.Root>
  );
};

const TrustedIssuerMenu = (): JSX.Element => {
  const { open } = useActionContext();
  return (
    <ThreeDotsMenu
      elementId='trustedIssuers'
      actions={[
        {
          label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.menuAction__edit'),
          onClick: () => open('edit'),
        },
        {
          label: localizationKeys('organizationProfile.securityPage.trustedIssuersSection.menuAction__remove'),
          isDestructive: true,
          onClick: () => open('remove'),
        },
      ]}
    />
  );
};

const TrustedIssuerActivity = ({ issuer }: { issuer: OAuthTrustedIssuerResource }): JSX.Element | null => {
  const { t } = useLocalizations();
  const { lastUsedAt, lastFailedAt, state } = issuer.status;
  const showFailure = Boolean(lastFailedAt) && (state === 'failing' || !lastUsedAt);
  const date = showFailure ? lastFailedAt : lastUsedAt;

  if (!date) {
    return null;
  }

  return (
    <Text
      as='span'
      colorScheme='secondary'
      variant='caption'
      localizationKey={
        showFailure
          ? localizationKeys('organizationProfile.securityPage.trustedIssuersSection.lastFailed', {
              timeAgo: t(timeAgo(date)),
            })
          : localizationKeys('organizationProfile.securityPage.trustedIssuersSection.lastUsed', {
              timeAgo: t(timeAgo(date)),
            })
      }
    />
  );
};

const TrustedIssuerFailure = ({ issuer }: { issuer: OAuthTrustedIssuerResource }): JSX.Element => {
  const reason = issuer.status.lastFailureReason ?? '';
  const detail = issuer.status.lastFailureDetail;

  return (
    <Alert
      variant='danger'
      elementDescriptor={descriptors.organizationProfileSecurityTrustedIssuerFailure}
      title={
        detail
          ? localizationKeys('organizationProfile.securityPage.trustedIssuersSection.failure__titleWithDetail', {
              reason,
              detail,
            })
          : localizationKeys('organizationProfile.securityPage.trustedIssuersSection.failure__title', { reason })
      }
      subtitle={localizationKeys('organizationProfile.securityPage.trustedIssuersSection.failure__hint')}
    />
  );
};

const EditTrustedIssuerScreen = ({
  issuer,
  mutations,
}: {
  issuer: OAuthTrustedIssuerResource;
  mutations: TrustedIssuerMutations;
}): JSX.Element => {
  const { close } = useActionContext();
  return (
    <TrustedIssuerForm
      issuer={issuer}
      mutations={mutations}
      onSuccess={close}
      onReset={close}
    />
  );
};

const RemoveTrustedIssuerScreen = ({
  issuer,
  deleteIssuer,
}: {
  issuer: OAuthTrustedIssuerResource;
  deleteIssuer: (issuerId: string) => Promise<unknown>;
}): JSX.Element => {
  const { close } = useActionContext();
  return (
    <RemoveResourceForm
      title={localizationKeys('organizationProfile.securityPage.trustedIssuersSection.removeForm.title')}
      messageLine1={localizationKeys('organizationProfile.securityPage.trustedIssuersSection.removeForm.messageLine1', {
        issuer: issuer.issuer,
      })}
      messageLine2={localizationKeys('organizationProfile.securityPage.trustedIssuersSection.removeForm.messageLine2')}
      deleteResource={() => deleteIssuer(issuer.id)}
      onSuccess={close}
      onReset={close}
    />
  );
};
