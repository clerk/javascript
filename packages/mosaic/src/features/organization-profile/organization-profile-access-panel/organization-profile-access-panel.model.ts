import { ClerkRuntimeError } from '@clerk/shared/error';
import {
  __experimental_useOrganizationAccessPolicies,
  __internal_useOrganizationDirectories,
  __internal_useOrganizationDomains,
  __internal_useOrganizationSSOConnections,
  useOrganization,
  useSession,
} from '@clerk/shared/react';
import type {
  DirectorySyncResource,
  EnterpriseConnectionResource,
  OrganizationAccessPolicyResource,
  OrganizationDomainResource,
  OrganizationEnterpriseConnectionProvider,
} from '@clerk/shared/types';

import { useMosaicEnvironment } from '../../../hooks/use-mosaic-environment';
import { useOrganizationRolesQuery } from '../../../queries/use-organization-roles-query';
import { ORGANIZATION_PERMISSIONS } from '../../../utils/permissions';
import { isOidcProvider } from './access-connection-setup.utils';
import type {
  AccessDirectoryConnection,
  AccessDirectoryConnectionListPage,
  AccessPanelModel,
  AccessPolicy,
  AccessPolicyListPage,
  AccessSsoConnection,
  AccessSsoConnectionListPage,
  DirectoryCreatedConnection,
  DirectoryRoleOption,
  EmailPolicyEnrollmentMode,
  SsoCreatedConnection,
  SsoManageConnection,
} from './organization-profile-access-panel.types';

export const DEFAULT_ACCESS_PAGE_SIZE = 10;

export interface PolicyPermissions {
  canManageDomains: boolean;
  canConfigureSso: boolean;
}

export function connectionUnavailable(): ClerkRuntimeError {
  return new ClerkRuntimeError('This connection is no longer available.', {
    code: 'access_connection_unavailable',
  });
}

export function policyUnavailable(): ClerkRuntimeError {
  return new ClerkRuntimeError('This access policy is no longer available.', {
    code: 'access_policy_unavailable',
  });
}

export function toPolicy(policy: OrganizationAccessPolicyResource, permissions: PolicyPermissions): AccessPolicy {
  return {
    id: policy.id,
    isDefault: policy.isDefault,
    domains: policy.domains,
    enrollmentMode: policy.enrollmentMode,
    status: policy.status,
    authentication: policy.authentication,
    canEdit:
      !policy.isDefault &&
      (policy.enrollmentMode === 'sso' ? permissions.canConfigureSso : permissions.canManageDomains),
  };
}

function toPolicyPage(
  query: ReturnType<typeof __experimental_useOrganizationAccessPolicies>,
  permissions: PolicyPermissions,
): AccessPolicyListPage {
  return {
    items: query.data.map(policy => toPolicy(policy, permissions)),
    page: query.page,
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    totalCount: query.count,
    isFetching: query.isFetching,
    isError: query.isError,
    onPageChange: query.fetchPage,
    onRetry: () => {
      void query.revalidate();
    },
  };
}

function toSsoConnection(connection: EnterpriseConnectionResource, canManage: boolean): AccessSsoConnection {
  return {
    kind: 'sso',
    id: connection.id,
    name: connection.name,
    provider: connection.provider,
    active: connection.active,
    logoPublicUrl: connection.logoPublicUrl,
    canManage,
  };
}

function toSsoConnectionPage(
  query: ReturnType<typeof __internal_useOrganizationSSOConnections>,
  canManage: boolean,
): AccessSsoConnectionListPage {
  return {
    items: query.data.map(connection => toSsoConnection(connection, canManage)),
    page: query.page,
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    totalCount: query.count,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    onPageChange: query.fetchPage,
    onRetry: () => {
      void query.revalidate();
    },
  };
}

function toDirectoryConnection(directory: DirectorySyncResource, canManage: boolean): AccessDirectoryConnection {
  return {
    kind: 'directory',
    id: directory.id,
    name: directory.name,
    provider: directory.provider,
    enabled: directory.enabled,
    paused: directory.paused,
    canManage,
  };
}

function toDirectoryPage(
  query: ReturnType<typeof __internal_useOrganizationDirectories>,
  canManage: boolean,
): AccessDirectoryConnectionListPage {
  return {
    items: query.data.map(directory => toDirectoryConnection(directory, canManage)),
    page: query.page,
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    totalCount: query.count,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    onPageChange: query.fetchPage,
    onRetry: () => {
      void query.revalidate();
    },
  };
}

export function toCreatedSso(connection: EnterpriseConnectionResource): SsoCreatedConnection {
  return {
    id: connection.id,
    // eslint-disable-next-line typescript/consistent-type-assertions -- EnterpriseConnectionResource.provider is typed as string on the shared type.
    provider: connection.provider as OrganizationEnterpriseConnectionProvider,
    name: connection.name,
    acsUrl: connection.samlConnection?.acsUrl,
    spEntityId: connection.samlConnection?.spEntityId,
    redirectUri: connection.oauthConfig?.redirectUri,
  };
}

export function toManageSso(connection: EnterpriseConnectionResource): SsoManageConnection {
  const isOidc = isOidcProvider(connection.provider);
  const saml = connection.samlConnection;
  const oauth = connection.oauthConfig;
  const mode = isOidc
    ? oauth?.discoveryUrl || !(oauth?.authUrl || oauth?.tokenUrl || oauth?.userInfoUrl)
      ? 'metadata'
      : 'manual'
    : saml?.idpMetadataUrl || !(saml?.idpSsoUrl || saml?.idpEntityId)
      ? 'metadata'
      : 'manual';

  return {
    ...toCreatedSso(connection),
    active: connection.active,
    mode,
    metadataUrl: isOidc ? (oauth?.discoveryUrl ?? '') : (saml?.idpMetadataUrl ?? ''),
    signOnUrl: isOidc ? (oauth?.authUrl ?? '') : (saml?.idpSsoUrl ?? ''),
    tokenUrl: oauth?.tokenUrl ?? '',
    userInfoUrl: oauth?.userInfoUrl ?? '',
    issuer: saml?.idpEntityId ?? '',
    hasCertificate: Boolean(saml?.idpCertificate || saml?.idpCertificates?.length),
    clientId: oauth?.clientId ?? '',
  };
}

export function toCreatedDirectory(directory: DirectorySyncResource): DirectoryCreatedConnection {
  return {
    id: directory.id,
    provider: directory.provider,
    name: directory.name,
    endpointUrl: directory.endpointUrl,
    apiKey: directory.apiKey,
  };
}

export function getOwnedDomains({
  domains,
  policies,
}: {
  domains: OrganizationDomainResource[];
  policies: OrganizationAccessPolicyResource[];
}): string[] {
  const candidates = [
    ...domains.filter(domain => domain.ownershipVerification?.status === 'verified').map(domain => domain.name),
    ...policies.flatMap(policy => policy.domains.filter(domain => domain.ownershipVerified).map(domain => domain.name)),
  ];
  const seen = new Set<string>();
  const owned: string[] = [];

  for (const candidate of candidates) {
    const normalized = candidate.trim().toLowerCase();
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    owned.push(normalized);
  }

  return owned;
}

export function getEnabledEmailEnrollmentModes(
  enrollmentModes: readonly string[] | undefined,
): EmailPolicyEnrollmentMode[] {
  const modes: EmailPolicyEnrollmentMode[] = [];
  if (!enrollmentModes || enrollmentModes.length === 0 || enrollmentModes.includes('manual_invitation')) {
    modes.push('invitation_only');
  }
  if (enrollmentModes?.includes('automatic_invitation')) {
    modes.push('invite_automatically');
  }
  if (enrollmentModes?.includes('automatic_suggestion')) {
    modes.push('request_access');
  }
  return modes.length > 0 ? modes : ['invitation_only'];
}

export function useAccessCapabilities() {
  const { isLoaded, organization } = useOrganization();
  const { isLoaded: isSessionLoaded, session } = useSession();
  const environment = useMosaicEnvironment();

  const has = (permission: string) => session?.checkAuthorization({ permission }) ?? false;
  const canReadPolicies = has(ORGANIZATION_PERMISSIONS.domainsRead);
  const canManageDomains = has(ORGANIZATION_PERMISSIONS.domainsManage);
  const canManageRoles = has(ORGANIZATION_PERMISSIONS.membershipsManage);
  const enterpriseSSO = environment?.userSettings.enterpriseSSO;
  const selfServeSso = Boolean(enterpriseSSO?.self_serve_sso && organization?.selfServeSSOEnabled);
  const selfServeDirectorySync = Boolean(
    enterpriseSSO?.self_serve_sso &&
    enterpriseSSO?.self_serve_directory_sync &&
    organization?.selfServeDirectorySyncEnabled,
  );
  const canManageConnections = has(ORGANIZATION_PERMISSIONS.enterpriseConnectionsManage);
  const canConfigureSso = selfServeSso && canManageConnections;
  const canConfigureDirectorySync = selfServeDirectorySync && canManageConnections;
  const canAccess =
    Boolean(organization && session) && (canReadPolicies || canConfigureSso || canConfigureDirectorySync);

  return {
    isLoaded: isLoaded && isSessionLoaded && Boolean(environment),
    organization,
    environment,
    canAccess,
    canReadPolicies,
    canManageDomains,
    canManageRoles,
    canConfigureSso,
    canConfigureDirectorySync,
  };
}

export function useDirectoryRolesData({ enabled }: { enabled: boolean }): {
  roles: DirectoryRoleOption[];
  defaultRoleName?: string;
} {
  const environment = useMosaicEnvironment();
  const rolesQuery = useOrganizationRolesQuery({ enabled });
  const roles = (rolesQuery.data?.data ?? []).map(role => ({
    key: role.key,
    name: role.name,
    description: role.description,
  }));
  const defaultRoleKey = environment?.organizationSettings?.domains?.defaultRole;
  const defaultRoleName = roles.find(role => role.key === defaultRoleKey)?.name;
  return { roles, defaultRoleName };
}

export function useOrganizationProfileAccessPanelModel(): AccessPanelModel {
  const {
    isLoaded,
    organization,
    canAccess,
    canReadPolicies,
    canManageDomains,
    canManageRoles,
    canConfigureSso,
    canConfigureDirectorySync,
  } = useAccessCapabilities();

  const activePolicies = __experimental_useOrganizationAccessPolicies({
    status: 'active',
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canReadPolicies,
  });

  const draftPolicies = __experimental_useOrganizationAccessPolicies({
    status: 'draft',
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canReadPolicies,
  });

  const ssoConnections = __internal_useOrganizationSSOConnections({
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canConfigureSso,
  });

  const directories = __internal_useOrganizationDirectories({
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canConfigureDirectorySync,
  });

  __internal_useOrganizationDomains({
    enabled: canAccess && canConfigureSso && typeof organization?.getDomains === 'function',
    keepPreviousData: false,
    enrollmentMode: 'enterprise_sso',
  });

  useOrganizationRolesQuery({
    enabled: canAccess && canConfigureDirectorySync && canManageRoles,
  });

  if (!isLoaded || (canAccess && canReadPolicies && activePolicies.isLoading)) {
    return { status: 'loading' };
  }

  if (!canAccess || !organization) {
    return { status: 'hidden' };
  }

  const policyPermissions = { canManageDomains, canConfigureSso };

  return {
    status: 'ready',
    data: {
      canReadPolicies,
      activePolicies: toPolicyPage(activePolicies, policyPermissions),
      draftPolicies: toPolicyPage(draftPolicies, policyPermissions),
      ssoConnections: toSsoConnectionPage(ssoConnections, canConfigureSso),
      directories: toDirectoryPage(directories, canConfigureDirectorySync),
    },
    capabilities: {
      canManagePolicy: (canManageDomains || canConfigureSso) && typeof organization.createAccessPolicy === 'function',
      canSetupSso: canConfigureSso && typeof organization.createSSOConnection === 'function',
      canManageSso: canConfigureSso && typeof organization.updateSSOConnection === 'function',
      canSetupDirectory: canConfigureDirectorySync && typeof organization.createDirectory === 'function',
      canManageDirectory: canConfigureDirectorySync && typeof organization.getDirectory === 'function',
    },
    ssoManageConnections: ssoConnections.data.map(toManageSso),
  };
}
