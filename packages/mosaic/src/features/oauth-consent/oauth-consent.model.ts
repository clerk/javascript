import { getRedirectDisplay } from '@clerk/shared/internal/clerk-js/oauthConsent';
import { buildTaskUrl } from '@clerk/shared/internal/clerk-js/sessionTasks';
import { getFullName, getIdentifier } from '@clerk/shared/internal/clerk-js/user';
import { useClerk, useOAuthConsent, useSession } from '@clerk/shared/react';
import type { OAuthClientRegistration, UserResource } from '@clerk/shared/types';

import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { toLocalizableError } from '../../utils/errors';
import { getKnownOAuthClient } from './known-clients';
import type {
  OAuthConsentAccount,
  OAuthConsentClientIdentity,
  OAuthConsentModel,
  OAuthConsentProps,
} from './oauth-consent.types';
import { OFFLINE_ACCESS_SCOPE, USER_ORG_READ_SCOPE } from './oauth-consent.utils';

const POSTED_BY_FORM = ['scope', 'organization_id', 'consented'];

export type OAuthConsentModelOptions = Pick<OAuthConsentProps, 'oauthClientId' | 'scope' | 'redirectUrl'>;

function readSearchParams(): URLSearchParams {
  return typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
}

function accountIdentifier(user: UserResource): string {
  return user.primaryEmailAddress?.emailAddress || user.primaryPhoneNumber?.phoneNumber || '';
}

function toAccount(sessionId: string, user: UserResource): OAuthConsentAccount {
  const identifier = accountIdentifier(user) || getIdentifier(user);
  return {
    sessionId,
    name: getFullName(user) || identifier,
    identifier,
    imageUrl: user.imageUrl,
  };
}

export function useOAuthConsentModel(options: OAuthConsentModelOptions): OAuthConsentModel {
  const clerk = useClerk();
  const router = useMosaicRouter();
  const { isLoaded, session } = useSession();
  const environment = useMosaicEnvironment();
  const search = readSearchParams();
  const oauthClientId = options.oauthClientId ?? search.get('client_id') ?? '';
  const scope = options.scope ?? search.get('scope') ?? undefined;
  const redirectUrl = options.redirectUrl ?? search.get('redirect_uri') ?? '';
  const { data, error, isLoading } = useOAuthConsent({
    oauthClientId,
    scope,
    redirectUri: redirectUrl || undefined,
    enabled: redirectUrl !== '',
    keepPreviousData: false,
  });

  if (!isLoaded || !environment) {
    return { status: 'loading' };
  }
  if (!session) {
    return { status: 'hidden' };
  }
  if (!oauthClientId) {
    return { status: 'error', error: { code: 'oauth_consent_missing_client_id' } };
  }
  if (!redirectUrl) {
    return { status: 'error', error: { code: 'oauth_consent_missing_redirect_uri' } };
  }
  if (error) {
    return { status: 'error', error: toLocalizableError(error) };
  }
  if (isLoading || !data) {
    return { status: 'fetching', renderBranding: environment.displayConfig.branded };
  }

  const { user } = session;
  const account = toAccount(session.id, user);
  const { singleSessionMode } = environment.authConfig;
  const signInUrl = clerk.buildSignInUrl();
  const redirectDomain = data.redirectDomain ?? getRedirectDisplay(redirectUrl);
  const requested = data.scopes.map(({ scope: name, description }) => ({ scope: name, description }));
  const organizations =
    environment.organizationSettings.enabled && requested.some(item => item.scope === USER_ORG_READ_SCOPE)
      ? user.organizationMemberships.map(membership => ({
          value: membership.organization.id,
          label: membership.organization.name,
          imageUrl: membership.organization.imageUrl,
        }))
      : [];

  return {
    status: 'ready',
    applicationName: environment.displayConfig.applicationName,
    oauthApplicationName: data.oauthApplicationName,
    clientIdentity: toClientIdentity(data.clientRegistration, data.clientMetadataHost),
    oauthApplicationLogoUrl: data.oauthApplicationLogoUrl || undefined,
    knownClient: data.oauthApplicationLogoUrl ? undefined : getKnownOAuthClient(redirectDomain),
    applicationLogomarkUrl: environment.displayConfig.logomarkImageUrl || undefined,
    applicationLogoUrl: environment.displayConfig.logoImageUrl || undefined,
    identifier: accountIdentifier(user),
    accountName: account.name,
    accountImageUrl: account.imageUrl,
    otherAccounts: singleSessionMode
      ? []
      : (clerk.client?.signedInSessions ?? []).flatMap(other =>
          other.user && other.id !== session.id ? [toAccount(other.id, other.user)] : [],
        ),
    onSwitchAccount: singleSessionMode
      ? undefined
      : sessionId =>
          clerk.setActive({
            session: sessionId,
            navigate: async ({ session: next }) => {
              if (next.currentTask) {
                await router.navigate(buildTaskUrl(next.currentTask, { base: signInUrl }));
              }
            },
          }),
    onAddAccount: singleSessionMode ? undefined : () => void router.navigate(signInUrl),
    redirectUrl,
    redirectDomain,
    actionUrl: clerk.oauthApplication.buildConsentActionUrl({ clientId: oauthClientId }),
    forwardedParams: [...search.entries()].filter(([name]) => !POSTED_BY_FORM.includes(name)),
    renderBranding: environment.displayConfig.branded,
    scopes: requested,
    hasOfflineAccess: requested.some(item => item.scope === OFFLINE_ACCESS_SCOPE),
    organizations,
    defaultOrganizationId:
      (organizations.find(organization => organization.value === session.lastActiveOrganizationId) ?? organizations[0])
        ?.value ?? null,
    maxOrganizations: toOrganizationLimit(data.maxOrganizations),
  };
}

function toOrganizationLimit(reported: number | undefined): number {
  return reported !== undefined && Number.isInteger(reported) && reported >= 1 ? reported : 1;
}

function toClientIdentity(
  registration: OAuthClientRegistration | undefined,
  metadataHost: string | null | undefined,
): OAuthConsentClientIdentity | null {
  if (registration === 'dynamic') {
    return { registration };
  }
  if (registration === 'metadata_document' && metadataHost) {
    return { registration, metadataHost };
  }
  return null;
}
