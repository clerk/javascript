import { getRedirectDisplay } from '@clerk/shared/internal/clerk-js/oauthConsent';
import { useClerk, useOAuthConsent, useUser } from '@clerk/shared/react';
import { useEffect, useState } from 'react';

import { useEnvironment, useOAuthConsentContext } from '@/ui/contexts';
import {
  Box,
  Button,
  Col,
  descriptors,
  Flow,
  Grid,
  localizationKeys,
  Text,
  useLocalizations,
} from '@/ui/customizables';
import { ApplicationLogo } from '@/ui/elements/ApplicationLogo';
import { Card } from '@/ui/elements/Card';
import { useCardState, withCardStateProvider } from '@/ui/elements/contexts';
import { Header } from '@/ui/elements/Header';
import { LoadingCardContainer } from '@/ui/elements/LoadingCard';
import { Modal } from '@/ui/elements/Modal';
import { Alert, Textarea } from '@/ui/primitives';
import { Route, Switch } from '@/ui/router';

import { AccountSwitcher } from './AccountSwitcher';
import { getClientIdentityNotice } from './clientIdentity';
import { InlineAction } from './InlineAction';
import { getKnownOAuthClient } from './knownClients';
import { ListGroup, ListGroupCheckboxItem, ListGroupContent, ListGroupHeader, ListGroupHeaderTitle } from './ListGroup';
import { LogoGroup, LogoGroupIcon, LogoGroupItem, LogoGroupItemContainer, LogoGroupSeparator } from './LogoGroup';
import { OrgSelect } from './OrgSelect';
import { getAccountIdentifier, getForwardedParams, getOAuthConsentFromSearch, getRedirectUriFromSearch } from './utils';

const OFFLINE_ACCESS_SCOPE = 'offline_access';
const PRIVATE_METADATA_SCOPE = 'private_metadata';
const USER_ORG_READ_SCOPE = 'user:org:read';

function useLastDefined<T>(value: T | undefined): T | undefined {
  const [lastDefined, setLastDefined] = useState(value);
  if (value !== undefined && value !== lastDefined) {
    setLastDefined(value);
  }
  return value ?? lastDefined;
}

function _OAuthConsent() {
  const ctx = useOAuthConsentContext();
  const clerk = useClerk();
  const card = useCardState();
  const user = useLastDefined(useUser().user);
  const {
    authConfig: { singleSessionMode },
    displayConfig: { applicationName, logoImageUrl },
    organizationSettings,
  } = useEnvironment();
  const [isUriModalOpen, setIsUriModalOpen] = useState(false);

  const [selectedOrgs, setSelectedOrgs] = useState<string[] | null>(null);
  const [uncheckedScopes, setUncheckedScopes] = useState<string[]>([]);

  // onAllow and onDeny are always provided as a pair by the accounts portal.
  const hasContextCallbacks = Boolean(ctx.onAllow || ctx.onDeny);

  // Resolve oauthClientId and scope once: context overrides URL fallback.
  const fromUrl = getOAuthConsentFromSearch();
  const oauthClientId = ctx.oauthClientId ?? fromUrl.oauthClientId;
  const scope = ctx.scope ?? fromUrl.scope;

  useEffect(() => {
    setUncheckedScopes([]);
    setSelectedOrgs(null);
  }, [oauthClientId, scope, user?.id]);

  // Public path: fetch via hook. Disabled on the accounts portal path
  // (which already has all data via context) to avoid a wasted FAPI request.
  const redirectUri = ctx.redirectUrl ?? getRedirectUriFromSearch();
  const consent = useOAuthConsent({
    oauthClientId,
    scope,
    redirectUri: redirectUri || undefined,
    // TODO: Remove this once account portal is refactored to use this component
    enabled: !hasContextCallbacks,
  });
  const { isLoading, error } = consent;
  const data = useLastDefined(consent.data);
  const [loadedForUserId, setLoadedForUserId] = useState(user?.id);
  if (!consent.isFetching && loadedForUserId !== user?.id) {
    setLoadedForUserId(user?.id);
  }
  const isSwitchingAccount = card.isLoading || (!hasContextCallbacks && loadedForUserId !== user?.id);

  // Hook returns camelCase `requiresConsent`; the render logic uses snake_case.
  const mappedHookScopes = data?.scopes?.map(s => ({
    scope: s.scope,
    description: s.description,
    requires_consent: s.requiresConsent,
  }));

  // Context (accounts portal path) wins over hook data (public path).
  const scopes = ctx.scopes ?? mappedHookScopes ?? [];
  const selectedScopes = scopes.filter(item => !uncheckedScopes.includes(item.scope));
  const selectedScope = selectedScopes.map(item => item.scope).join(' ') || OFFLINE_ACCESS_SCOPE;
  const oauthApplicationName = ctx.oauthApplicationName ?? data?.oauthApplicationName ?? '';
  const oauthApplicationLogoUrl = ctx.oauthApplicationLogoUrl ?? data?.oauthApplicationLogoUrl;
  const oauthApplicationUrl = ctx.oauthApplicationUrl ?? data?.oauthApplicationUrl;
  const redirectUrl = ctx.redirectUrl ?? redirectUri;

  const hasOrgReadScope = selectedScopes.some(s => s.scope === USER_ORG_READ_SCOPE);
  const orgSelectionEnabled = !!(hasOrgReadScope && organizationSettings.enabled);
  const orgOptions = orgSelectionEnabled
    ? (user?.organizationMemberships ?? []).map(m => ({
        value: m.organization.id,
        label: m.organization.name,
        logoUrl: m.organization.imageUrl,
      }))
    : [];
  const lastActiveOrgId = clerk.session?.lastActiveOrganizationId;
  const defaultOrg = orgOptions.find(o => o.value === lastActiveOrgId)?.value ?? orgOptions[0]?.value ?? null;
  const reportedMaxOrganizations = hasContextCallbacks ? undefined : data?.maxOrganizations;
  const maxOrganizations =
    reportedMaxOrganizations !== undefined &&
    Number.isInteger(reportedMaxOrganizations) &&
    reportedMaxOrganizations >= 1
      ? reportedMaxOrganizations
      : 1;
  const defaultOrgs = defaultOrg ? [defaultOrg] : [];
  const availableSelectedOrgs = selectedOrgs?.filter(id => orgOptions.some(o => o.value === id)) ?? null;
  const chosenOrgs =
    maxOrganizations > 1 || availableSelectedOrgs?.length ? (availableSelectedOrgs ?? defaultOrgs) : defaultOrgs;
  const effectiveOrgs = orgOptions
    .map(o => o.value)
    .filter(id => chosenOrgs.includes(id))
    .sort((a, b) => Number(b === defaultOrg) - Number(a === defaultOrg))
    .slice(0, maxOrganizations);
  const isMissingOrgSelection =
    !hasContextCallbacks && orgSelectionEnabled && orgOptions.length > 0 && effectiveOrgs.length === 0;

  const { t } = useLocalizations();
  const domainAction = data?.redirectDomain ?? getRedirectDisplay(redirectUrl);
  const viewFullUrlText = t(localizationKeys('oauthConsent.viewFullUrl'));

  // When the OAuth app has no uploaded logo, fall back to a recognized client's
  // brand mark (Claude, ChatGPT, ...). Keyed on the trusted redirect domain, not
  // the app-owner-set name, so a look-alike name cannot borrow the branding.
  const knownClient = oauthApplicationLogoUrl ? undefined : getKnownOAuthClient(domainAction);
  const clientIdentityNotice = getClientIdentityNotice(
    data?.clientRegistration,
    data?.clientMetadataHost,
    oauthApplicationName || applicationName,
  );

  if (!user) {
    return null;
  }

  // Error states only apply to the public flow.
  if (!hasContextCallbacks) {
    const errorMessage = !oauthClientId
      ? 'The client ID is missing.'
      : !redirectUrl
        ? 'The redirect URI is missing.'
        : error
          ? (error.message ?? 'Failed to load consent information.')
          : undefined;

    if (errorMessage) {
      return (
        <Card.Root>
          <Card.Content>
            <Card.Alert>{errorMessage}</Card.Alert>
          </Card.Content>
          <Card.Footer />
        </Card.Root>
      );
    }

    if (isLoading && !data) {
      return (
        <Card.Root>
          <Card.Content>
            <LoadingCardContainer />
          </Card.Content>
          <Card.Footer />
        </Card.Root>
      );
    }
  }

  const actionUrl = clerk.oauthApplication.buildConsentActionUrl({ clientId: oauthClientId });
  const forwardedParams = getForwardedParams().filter(
    ([key]) => !['scope', 'organization_id', 'consented'].includes(key),
  );

  // Accounts portal path delegates to context callbacks; public path lets the form submit natively.
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (!hasContextCallbacks) {
      return;
    }
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.value === 'true') {
      ctx.onAllow?.();
    } else {
      ctx.onDeny?.();
    }
  };

  const canSwitchAccount = !singleSessionMode && !hasContextCallbacks;

  const displayedScopes = scopes.map(item => ({
    ...item,
    description:
      item.scope === PRIVATE_METADATA_SCOPE
        ? t(localizationKeys('oauthConsent.scopeList.privateMetadata', { applicationName }))
        : item.description,
  }));
  const hasOfflineAccess = scopes.some(item => item.scope === OFFLINE_ACCESS_SCOPE);

  return (
    <>
      <form
        method='POST'
        action={actionUrl}
        onSubmit={handleSubmit}
      >
        <Card.Root>
          <Card.Content>
            <Card.Alert>{card.error}</Card.Alert>
            <Header.Root>
              {/* both have avatars */}
              {oauthApplicationLogoUrl && logoImageUrl && (
                <LogoGroup>
                  <LogoGroupItem justify='end'>
                    <LogoGroupItemContainer>
                      <ApplicationLogo
                        src={oauthApplicationLogoUrl}
                        alt={oauthApplicationName}
                        href={oauthApplicationUrl}
                        isExternal
                      />
                    </LogoGroupItemContainer>
                  </LogoGroupItem>
                  <LogoGroupSeparator />
                  <LogoGroupItem justify='start'>
                    <LogoGroupItemContainer>
                      <ApplicationLogo />
                    </LogoGroupItemContainer>
                  </LogoGroupItem>
                </LogoGroup>
              )}
              {/* only OAuth app has an avatar */}
              {oauthApplicationLogoUrl && !logoImageUrl && (
                <LogoGroup>
                  <Box sx={{ position: 'relative' }}>
                    <LogoGroupItemContainer>
                      <ApplicationLogo
                        src={oauthApplicationLogoUrl}
                        alt={oauthApplicationName}
                        href={oauthApplicationUrl}
                        isExternal
                      />
                    </LogoGroupItemContainer>
                    <LogoGroupItemContainer
                      size='sm'
                      sx={t => ({
                        position: 'absolute',
                        bottom: `calc(${t.space.$2x5} * -1)`,
                        insetInlineEnd: `calc(${t.space.$2x5} * -1)`,
                      })}
                    >
                      <LogoGroupIcon />
                    </LogoGroupItemContainer>
                  </Box>
                </LogoGroup>
              )}
              {/* only Clerk application has an avatar */}
              {!oauthApplicationLogoUrl && logoImageUrl && (
                <LogoGroup>
                  <LogoGroupItem justify='end'>
                    <LogoGroupItemContainer>
                      <LogoGroupIcon
                        icon={knownClient?.icon}
                        iconSx={knownClient?.iconSx}
                        label={knownClient?.name}
                      />
                    </LogoGroupItemContainer>
                  </LogoGroupItem>
                  <LogoGroupSeparator />
                  <LogoGroupItem justify='start'>
                    <LogoGroupItemContainer>
                      <ApplicationLogo />
                    </LogoGroupItemContainer>
                  </LogoGroupItem>
                </LogoGroup>
              )}
              {/* no avatars */}
              {!oauthApplicationLogoUrl && !logoImageUrl && (
                <LogoGroup>
                  <LogoGroupItemContainer>
                    <LogoGroupIcon
                      icon={knownClient?.icon}
                      iconSx={knownClient?.iconSx}
                      label={knownClient?.name}
                    />
                  </LogoGroupItemContainer>
                </LogoGroup>
              )}
              <Header.Title localizationKey={oauthApplicationName} />
              <Header.Subtitle
                localizationKey={
                  canSwitchAccount
                    ? localizationKeys('oauthConsent.accountSwitcher.subtitle', { applicationName })
                    : localizationKeys('oauthConsent.subtitle', {
                        applicationName,
                        identifier: getAccountIdentifier(user),
                      })
                }
              />
            </Header.Root>
            {orgSelectionEnabled && orgOptions.length > 0 && maxOrganizations > 1 && (
              <Col gap={1}>
                <OrgSelect
                  multiple
                  options={orgOptions.map(option => ({
                    ...option,
                    disabled: effectiveOrgs.length >= maxOrganizations && !effectiveOrgs.includes(option.value),
                  }))}
                  value={effectiveOrgs}
                  onChange={setSelectedOrgs}
                />
                {orgOptions.length > maxOrganizations && (
                  <Text
                    colorScheme='secondary'
                    variant='caption'
                    sx={{ textAlign: 'start' }}
                    localizationKey={localizationKeys('oauthConsent.organizationSelect.limit', {
                      limit: maxOrganizations,
                    })}
                  />
                )}
              </Col>
            )}
            {orgSelectionEnabled && effectiveOrgs[0] && maxOrganizations <= 1 && (
              <OrgSelect
                options={orgOptions}
                value={effectiveOrgs[0]}
                onChange={org => setSelectedOrgs([org])}
              />
            )}
            {displayedScopes.length > 0 && (
              <ListGroup>
                <ListGroupHeader>
                  <ListGroupHeaderTitle
                    localizationKey={localizationKeys('oauthConsent.scopeList.title', {
                      applicationName: oauthApplicationName,
                    })}
                  />
                </ListGroupHeader>
                <ListGroupContent>
                  {displayedScopes.map(item => (
                    <ListGroupCheckboxItem
                      key={item.scope}
                      value={item.scope}
                      checked={!uncheckedScopes.includes(item.scope)}
                      isDisabled={hasContextCallbacks || item.scope === OFFLINE_ACCESS_SCOPE}
                      onChange={e => {
                        const checked = e.target.checked;
                        setUncheckedScopes(previous =>
                          checked ? previous.filter(scope => scope !== item.scope) : [...previous, item.scope],
                        );
                      }}
                    >
                      {item.description || item.scope || ''}
                    </ListGroupCheckboxItem>
                  ))}
                </ListGroupContent>
              </ListGroup>
            )}
            <Alert colorScheme='warning'>
              <Text
                colorScheme='warning'
                variant='caption'
              >
                {clientIdentityNotice && (
                  <>
                    <Text
                      elementDescriptor={descriptors.oauthConsentClientIdentity}
                      as='span'
                      colorScheme='warning'
                      variant='caption'
                      sx={t => ({ fontWeight: t.fontWeights.$semibold })}
                      localizationKey={clientIdentityNotice}
                    />{' '}
                  </>
                )}
                <InlineAction
                  text={t(
                    localizationKeys('oauthConsent.warning', {
                      applicationName: oauthApplicationName || applicationName,
                      domainAction,
                    }),
                  )}
                  actionText={domainAction}
                  onClick={() => setIsUriModalOpen(true)}
                  tooltipText={viewFullUrlText}
                />
              </Text>
            </Alert>
            <Grid
              columns={2}
              gap={3}
            >
              <Button
                type='submit'
                name='consented'
                value='false'
                colorScheme='secondary'
                variant='outline'
                isDisabled={isSwitchingAccount}
                localizationKey={localizationKeys('oauthConsent.action__deny')}
              />
              <Button
                type='submit'
                name='consented'
                value='true'
                isDisabled={isMissingOrgSelection || isSwitchingAccount}
                localizationKey={localizationKeys('oauthConsent.action__allow')}
              />
              <Text
                sx={{ gridColumn: 'span 2' }}
                colorScheme='secondary'
                variant='caption'
              >
                <InlineAction
                  text={t(localizationKeys('oauthConsent.redirectNotice', { domainAction }))}
                  actionText={domainAction}
                  onClick={() => setIsUriModalOpen(true)}
                  tooltipText={viewFullUrlText}
                />
                {hasOfflineAccess && t(localizationKeys('oauthConsent.offlineAccessNotice'))}
              </Text>
            </Grid>
          </Card.Content>
          <Card.Footer>{canSwitchAccount && <AccountSwitcher user={user} />}</Card.Footer>
        </Card.Root>
        {!hasContextCallbacks &&
          forwardedParams.map(([key, value]) => (
            <input
              key={key}
              type='hidden'
              name={key}
              value={value}
            />
          ))}
        {!hasContextCallbacks && (
          <input
            type='hidden'
            name='scope'
            value={selectedScope}
          />
        )}
        {!hasContextCallbacks && orgSelectionEnabled && effectiveOrgs.length > 0 && (
          <input
            type='hidden'
            name='organization_id'
            value={effectiveOrgs.join(' ')}
          />
        )}
      </form>
      <RedirectUriModal
        isOpen={isUriModalOpen}
        onOpen={() => setIsUriModalOpen(true)}
        onClose={() => setIsUriModalOpen(false)}
        redirectUri={redirectUrl}
        oauthApplicationName={oauthApplicationName}
      />
    </>
  );
}

type RedirectUriModalProps = {
  onOpen: () => void;
  onClose: () => void;
  isOpen: boolean;
  redirectUri: string;
  oauthApplicationName: string;
};

function RedirectUriModal({ onOpen, onClose, isOpen, redirectUri, oauthApplicationName }: RedirectUriModalProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <Modal
      handleOpen={onOpen}
      handleClose={onClose}
    >
      <Card.Root>
        <Card.Content>
          <Header.Root>
            <Header.Title localizationKey={localizationKeys('oauthConsent.redirectUriModal.title')} />
            <Header.Subtitle
              localizationKey={localizationKeys('oauthConsent.redirectUriModal.subtitle', {
                applicationName: oauthApplicationName,
              })}
            />
          </Header.Root>
          <Textarea
            style={{ maxHeight: 'none' }}
            cols={50}
            rows={6}
            defaultValue={redirectUri}
            readOnly
          />
        </Card.Content>
      </Card.Root>
    </Modal>
  );
}

const AuthenticatedRoutes = withCardStateProvider(_OAuthConsent);

const OAuthConsentInternal = () => {
  return (
    <Flow.Root flow='oauthConsent'>
      <Flow.Part>
        <Switch>
          <Route>
            <AuthenticatedRoutes />
          </Route>
        </Switch>
      </Flow.Part>
    </Flow.Root>
  );
};

export const OAuthConsent = OAuthConsentInternal;
