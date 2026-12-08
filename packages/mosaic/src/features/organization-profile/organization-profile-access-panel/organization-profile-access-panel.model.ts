import { ClerkRuntimeError, isClerkAPIResponseError } from '@clerk/shared/error';
import {
  __experimental_useOrganizationAccessPolicies,
  __internal_createCacheKeys,
  __internal_useClerkQuery,
  __internal_useOrganizationDomains,
  __internal_useOrganizationEnterpriseConnections,
  getClerkQueryClient,
  useOrganization,
  useSession,
} from '@clerk/shared/react';
import type {
  DirectorySyncResource,
  EnterpriseConnectionDirectorySummary,
  EnterpriseConnectionResource,
  OrganizationAccessDomainOwnership,
  OrganizationAccessPolicyResource,
  OrganizationDomainResource,
  OrganizationEnterpriseConnectionProvider,
  OrganizationResource,
} from '@clerk/shared/types';
import { useMemo } from 'react';

import { useMosaicEnvironment } from '../../../hooks/use-mosaic-environment';
import { useOrganizationRolesQuery } from '../../../queries/use-organization-roles-query';
import { save } from '../../../utils/errors';
import { ORGANIZATION_PERMISSIONS } from '../../../utils/permissions';
import {
  buildSsoUpdateParams,
  isOidcProvider,
  toDirectoryTestRun,
  toSsoTestRun,
} from './access-connection-setup.utils';
import { buildPolicyParams } from './access-policy-form.utils';
import type {
  AccessConnection,
  AccessPanelModel,
  AccessPolicy,
  AccessPolicyListPage,
  DirectoryCreatedConnection,
  DirectoryManageModel,
  DirectoryRoleOption,
  DirectorySetupModel,
  EmailPolicyEnrollmentMode,
  PolicyManageModel,
  SsoCreatedConnection,
  SsoManageConnection,
  SsoManageModel,
  SsoSetupModel,
} from './organization-profile-access-panel.types';

const DEFAULT_PAGE_SIZE = 10;
const ORGANIZATION_DIRECTORIES_KEY = 'mosaic-organization-directories';

function toDirectorySummary(directory: DirectorySyncResource): EnterpriseConnectionDirectorySummary {
  return {
    id: directory.id,
    name: directory.name,
    provider: directory.provider,
    enabled: directory.enabled,
    paused: false,
  };
}

function useOrganizationDirectoriesQuery({
  organization,
  connectionResources,
  enabled,
}: {
  organization: OrganizationResource | null | undefined;
  connectionResources: EnterpriseConnectionResource[];
  enabled: boolean;
}) {
  const organizationId = organization?.id;
  const missingIds = useMemo(
    () => connectionResources.filter(connection => !connection.directory).map(connection => connection.id),
    [connectionResources],
  );
  const missingKey = missingIds.join(',');

  const { queryKey, invalidationKey } = useMemo(
    () =>
      __internal_createCacheKeys({
        stablePrefix: ORGANIZATION_DIRECTORIES_KEY,
        authenticated: true,
        tracked: { organizationId, missingKey },
        untracked: { args: {} },
      }),
    [organizationId, missingKey],
  );

  const query = __internal_useClerkQuery({
    queryKey,
    queryFn: async () => {
      const byConnectionId: Record<string, EnterpriseConnectionDirectorySummary> = {};
      if (!organization) {
        return byConnectionId;
      }
      const entries = await Promise.all(
        missingIds.map(async connectionId => {
          try {
            const directory = await organization.getDirectorySync(connectionId);
            return [connectionId, toDirectorySummary(directory)] as const;
          } catch (error) {
            if (isClerkAPIResponseError(error) && error.status === 404) {
              return null;
            }
            return null;
          }
        }),
      );
      for (const entry of entries) {
        if (entry) {
          byConnectionId[entry[0]] = entry[1];
        }
      }
      return byConnectionId;
    },
    retry: false,
    enabled:
      enabled && Boolean(organization) && typeof organization?.getDirectorySync === 'function' && missingIds.length > 0,
  });

  const revalidate = async () => {
    await getClerkQueryClient()?.invalidateQueries({ queryKey: invalidationKey });
  };

  return { data: query.data, revalidate };
}

interface PolicyPermissions {
  canManageDomains: boolean;
  canConfigureSso: boolean;
}

function connectionUnavailable(): ClerkRuntimeError {
  return new ClerkRuntimeError('This connection is no longer available.', {
    code: 'access_connection_unavailable',
  });
}

function policyUnavailable(): ClerkRuntimeError {
  return new ClerkRuntimeError('This access policy is no longer available.', {
    code: 'access_policy_unavailable',
  });
}

function toPolicy(policy: OrganizationAccessPolicyResource, permissions: PolicyPermissions): AccessPolicy {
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
    pageSize: DEFAULT_PAGE_SIZE,
    totalCount: query.count,
    isFetching: query.isFetching,
    isError: query.isError,
    onPageChange: query.fetchPage,
    onRetry: () => {
      void query.revalidate();
    },
  };
}

function toConnections(
  connections: EnterpriseConnectionResource[],
  {
    canConfigureSso,
    canConfigureDirectorySync,
    directoriesByConnectionId,
  }: {
    canConfigureSso: boolean;
    canConfigureDirectorySync: boolean;
    directoriesByConnectionId?: Record<string, EnterpriseConnectionDirectorySummary>;
  },
): AccessConnection[] {
  const items: AccessConnection[] = [];
  for (const connection of connections) {
    items.push({
      kind: 'sso',
      id: connection.id,
      name: connection.name,
      provider: connection.provider,
      active: connection.active,
      logoPublicUrl: connection.logoPublicUrl,
      canManage: canConfigureSso,
    });
    const directory = connection.directory ?? directoriesByConnectionId?.[connection.id];
    if (directory) {
      items.push({
        kind: 'directory',
        id: directory.id,
        enterpriseConnectionId: connection.id,
        name: directory.name,
        provider: directory.provider,
        enabled: directory.enabled,
        paused: directory.paused,
        canManage: canConfigureDirectorySync,
      });
    }
  }
  return items;
}

function toCreatedSso(connection: EnterpriseConnectionResource): SsoCreatedConnection {
  return {
    id: connection.id,
    // eslint-disable-next-line typescript/consistent-type-assertions -- EnterpriseConnectionResource.provider is typed as string on the shared type.
    provider: connection.provider as OrganizationEnterpriseConnectionProvider,
    name: connection.name,
    domains: connection.domains,
    acsUrl: connection.samlConnection?.acsUrl,
    spEntityId: connection.samlConnection?.spEntityId,
    redirectUri: connection.oauthConfig?.redirectUri,
  };
}

function toManageSso(connection: EnterpriseConnectionResource): SsoManageConnection {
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

function toCreatedDirectory(directory: DirectorySyncResource): DirectoryCreatedConnection {
  return {
    id: directory.id,
    enterpriseConnectionId: directory.enterpriseConnectionId,
    provider: directory.provider,
    name: directory.name,
    endpointUrl: directory.endpointUrl,
    apiKey: directory.apiKey,
  };
}

function getOwnedDomains({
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

function getEnabledEmailEnrollmentModes(enrollmentModes: readonly string[] | undefined): EmailPolicyEnrollmentMode[] {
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

function buildPolicyManageModel({
  organization,
  activePolicies,
  draftPolicies,
  domainsQuery,
  enterpriseConnections,
  ownedDomains,
  enabledEmailEnrollmentModes,
  canManageDomains,
  canConfigureSso,
  canConfigureDirectorySync,
}: {
  organization: OrganizationResource;
  activePolicies: ReturnType<typeof __experimental_useOrganizationAccessPolicies>;
  draftPolicies: ReturnType<typeof __experimental_useOrganizationAccessPolicies>;
  domainsQuery: ReturnType<typeof __internal_useOrganizationDomains>;
  enterpriseConnections: ReturnType<typeof __internal_useOrganizationEnterpriseConnections>;
  ownedDomains: string[];
  enabledEmailEnrollmentModes: EmailPolicyEnrollmentMode[];
  canManageDomains: boolean;
  canConfigureSso: boolean;
  canConfigureDirectorySync: boolean;
}): PolicyManageModel {
  const policyPermissions: PolicyPermissions = { canManageDomains, canConfigureSso };

  const revalidatePolicies = async () => {
    await Promise.all([
      activePolicies.revalidate(),
      draftPolicies.revalidate(),
      domainsQuery.revalidate(),
      enterpriseConnections.revalidate(),
    ]);
  };

  const findPolicyResource = async (policyId: string): Promise<OrganizationAccessPolicyResource> => {
    const cached = [...activePolicies.data, ...draftPolicies.data].find(item => item.id === policyId);
    if (cached) {
      return cached;
    }
    return organization.getAccessPolicy({ policyId });
  };

  return {
    canManageDomains,
    canConfigureSso,
    canConfigureDirectorySync,
    enabledEmailEnrollmentModes,
    ownedDomains,
    onCreate: async (values, status) => {
      let created: AccessPolicy | undefined;
      await save(async () => {
        const resource = await organization.createAccessPolicy(buildPolicyParams(values, status));
        await revalidatePolicies();
        created = toPolicy(resource, policyPermissions);
      });
      if (!created) {
        throw policyUnavailable();
      }
      return created;
    },
    onUpdate: async (policyId, values, status) => {
      let updated: AccessPolicy | undefined;
      await save(async () => {
        const resource = await findPolicyResource(policyId);
        const result = await resource.update(buildPolicyParams(values, status));
        await revalidatePolicies();
        updated = toPolicy(result, policyPermissions);
      });
      if (!updated) {
        throw policyUnavailable();
      }
      return updated;
    },
    onPrepareOwnershipVerification: async domain => {
      let result: OrganizationAccessDomainOwnership | undefined;
      await save(async () => {
        const page = await organization.prepareAccessPolicyOwnershipVerification({ domains: [domain] });
        result = page.data[0];
        if (result?.ownershipVerified) {
          await revalidatePolicies();
        }
      });
      if (!result) {
        throw policyUnavailable();
      }
      return result;
    },
    onAttemptOwnershipVerification: async domain => {
      let result: OrganizationAccessDomainOwnership | undefined;
      await save(async () => {
        const page = await organization.attemptAccessPolicyOwnershipVerification({ domains: [domain] });
        result = page.data[0];
        if (result?.ownershipVerified) {
          await revalidatePolicies();
        }
      });
      if (!result) {
        throw policyUnavailable();
      }
      return result;
    },
    onPrepareAffiliationVerification: async (policyId, domain, affiliationEmailAddress) => {
      let updated: AccessPolicy | undefined;
      await save(async () => {
        const resource = await findPolicyResource(policyId);
        const result = await resource.prepareAffiliationVerification({ domain, affiliationEmailAddress });
        updated = toPolicy(result, policyPermissions);
      });
      if (!updated) {
        throw policyUnavailable();
      }
      return updated;
    },
    onAttemptAffiliationVerification: async (policyId, domain, code) => {
      let updated: AccessPolicy | undefined;
      await save(async () => {
        const resource = await findPolicyResource(policyId);
        const result = await resource.attemptAffiliationVerification({ domain, code });
        await revalidatePolicies();
        updated = toPolicy(result, policyPermissions);
      });
      if (!updated) {
        throw policyUnavailable();
      }
      return updated;
    },
  };
}

function getEligibleDomains({
  domains,
  policies,
  connections,
}: {
  domains: OrganizationDomainResource[];
  policies: OrganizationAccessPolicyResource[];
  connections: EnterpriseConnectionResource[];
}): string[] {
  const taken = new Set(connections.flatMap(connection => connection.domains.map(domain => domain.toLowerCase())));
  const candidates = [
    ...domains.filter(domain => domain.ownershipVerification?.status === 'verified').map(domain => domain.name),
    ...policies.flatMap(policy => policy.domains.filter(domain => domain.ownershipVerified).map(domain => domain.name)),
  ];
  const seen = new Set<string>();
  const eligible: string[] = [];

  for (const candidate of candidates) {
    const normalized = candidate.trim().toLowerCase();
    if (!normalized || seen.has(normalized) || taken.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    eligible.push(normalized);
  }

  return eligible;
}

function buildSsoSetupModel({
  organization,
  enterpriseConnections,
  eligibleDomains,
}: {
  organization: OrganizationResource;
  enterpriseConnections: ReturnType<typeof __internal_useOrganizationEnterpriseConnections>;
  eligibleDomains: string[];
}): SsoSetupModel {
  return {
    eligibleDomains,
    onCreate: async ({ provider, name, domain }) => {
      let created: SsoCreatedConnection | undefined;
      await save(async () => {
        const resource = await enterpriseConnections.createEnterpriseConnection({
          provider,
          name,
          domains: [domain],
        });
        if (!resource) {
          throw connectionUnavailable();
        }
        created = toCreatedSso(resource);
      });
      if (!created) {
        throw connectionUnavailable();
      }
      return created;
    },
    onSaveMetadata: async (id, values) => {
      let updated: SsoCreatedConnection | undefined;
      await save(async () => {
        const params = await buildSsoUpdateParams(values);
        const resource = await enterpriseConnections.updateEnterpriseConnection(id, params);
        if (!resource) {
          throw connectionUnavailable();
        }
        updated = toCreatedSso(resource);
      });
      if (!updated) {
        throw connectionUnavailable();
      }
      return updated;
    },
    onStartTest: async id => {
      const init = await organization.createEnterpriseConnectionTestRun(id);
      return init.url;
    },
    onGetTestRuns: async id => {
      const page = await organization.getEnterpriseConnectionTestRuns(id, { pageSize: 10 });
      return page.data.map(toSsoTestRun);
    },
    onEnable: async id => {
      await save(async () => {
        const resource = await enterpriseConnections.updateEnterpriseConnection(id, { active: true });
        if (!resource) {
          throw connectionUnavailable();
        }
      });
    },
  };
}

function buildSsoManageModel({
  organization,
  enterpriseConnections,
  connectionResources,
  revalidateDirectories,
}: {
  organization: OrganizationResource;
  enterpriseConnections: ReturnType<typeof __internal_useOrganizationEnterpriseConnections>;
  connectionResources: EnterpriseConnectionResource[];
  revalidateDirectories: () => Promise<void>;
}): SsoManageModel {
  return {
    connections: connectionResources.map(toManageSso),
    onSave: async (id, values) => {
      await save(async () => {
        const params = values.includeSettings
          ? { ...(await buildSsoUpdateParams(values)), active: values.active }
          : { name: values.name.trim(), active: values.active };
        const resource = await enterpriseConnections.updateEnterpriseConnection(id, params);
        if (!resource) {
          throw connectionUnavailable();
        }
      });
    },
    onStartTest: async id => {
      const init = await organization.createEnterpriseConnectionTestRun(id);
      return init.url;
    },
    onGetTestRuns: async id => {
      const page = await organization.getEnterpriseConnectionTestRuns(id, { pageSize: 10 });
      return page.data.map(toSsoTestRun);
    },
    onDelete: async id => {
      await save(async () => {
        await organization.deleteEnterpriseConnection(id);
        await Promise.all([enterpriseConnections.revalidate(), revalidateDirectories()]);
      });
    },
  };
}

function buildDirectorySetupModel({
  organization,
  enterpriseConnections,
  revalidateDirectories,
  roles,
  defaultRoleName,
  canManageRoles,
}: {
  organization: OrganizationResource;
  enterpriseConnections: ReturnType<typeof __internal_useOrganizationEnterpriseConnections>;
  revalidateDirectories: () => Promise<void>;
  roles: DirectoryRoleOption[];
  defaultRoleName?: string;
  canManageRoles: boolean;
}): DirectorySetupModel {
  return {
    roles,
    defaultRoleName,
    canManageRoles,
    onConfigure: async values => {
      let created: DirectoryCreatedConnection | undefined;
      await save(async () => {
        let directory = await organization.createDirectorySync(values.enterpriseConnectionId, {
          name: values.name.trim(),
        });
        if (values.provider === 'google' && values.serviceAccountFile) {
          directory = await directory.setCredentials({
            serviceAccountJson: await values.serviceAccountFile.text(),
            subjectEmail: values.subjectEmail.trim(),
          });
        }
        await Promise.all([enterpriseConnections.revalidate(), revalidateDirectories()]);
        created = toCreatedDirectory(directory);
      });
      if (!created) {
        throw connectionUnavailable();
      }
      return created;
    },
    onRotateToken: async enterpriseConnectionId => {
      let token = '';
      await save(async () => {
        const directory = await organization.getDirectorySync(enterpriseConnectionId);
        const rotated = await directory.rotateToken();
        token = rotated.apiKey ?? '';
      });
      return token;
    },
    onTest: async enterpriseConnectionId => {
      const directory = await organization.getDirectorySync(enterpriseConnectionId);
      const isPull = directory.provider === 'google' || directory.credentialsConfigured !== null;
      let status = isPull ? await directory.getSyncStatus() : null;
      if (isPull && status?.lastSyncStatus === null && directory.credentialsConfigured !== false) {
        await directory.sync();
        status = await directory.getSyncStatus();
      }
      const [groupsPage, usersPage, mappings] = await Promise.all([
        directory.getGroups({ limit: 100 }),
        directory.getUsers({ pageSize: 1 }),
        canManageRoles ? directory.getGroupRoleMappings() : Promise.resolve(null),
      ]);
      return toDirectoryTestRun({
        directory,
        groups: groupsPage.data,
        mappings: mappings?.data,
        status,
        users: usersPage.data,
      });
    },
    onSave: async (enterpriseConnectionId, values) => {
      await save(async () => {
        const directory = await organization.getDirectorySync(enterpriseConnectionId);
        if (canManageRoles) {
          const mappings = values.roleMappings.map(({ groupId, roleKey }) => ({
            directoryGroupId: groupId,
            role: roleKey,
          }));
          await directory.replaceGroupRoleMappings({ mappings });
        }
        await directory.update({
          enabled: true,
          ...(canManageRoles ? { groupRoleMappingEnabled: values.syncGroups } : null),
        });
        await Promise.all([enterpriseConnections.revalidate(), revalidateDirectories()]);
      });
    },
  };
}

function buildDirectoryManageModel({
  organization,
  enterpriseConnections,
  revalidateDirectories,
  roles,
  defaultRoleName,
  canManageRoles,
}: {
  organization: OrganizationResource;
  enterpriseConnections: ReturnType<typeof __internal_useOrganizationEnterpriseConnections>;
  revalidateDirectories: () => Promise<void>;
  roles: DirectoryRoleOption[];
  defaultRoleName?: string;
  canManageRoles: boolean;
}): DirectoryManageModel {
  return {
    roles,
    defaultRoleName,
    canManageRoles,
    onLoad: async enterpriseConnectionId => {
      const directory = await organization.getDirectorySync(enterpriseConnectionId);
      const isPull = directory.provider === 'google' || directory.credentialsConfigured !== null;
      const [groupsPage, usersPage, mappingsResult, status] = await Promise.all([
        directory.getGroups({ limit: 100 }),
        directory.getUsers({ pageSize: 1 }),
        canManageRoles ? directory.getGroupRoleMappings() : Promise.resolve(null),
        isPull ? directory.getSyncStatus() : Promise.resolve(null),
      ]);
      const testRun = toDirectoryTestRun({
        directory,
        groups: groupsPage.data,
        mappings: mappingsResult?.data,
        status,
        users: usersPage.data,
      });
      return {
        directory: toCreatedDirectory(directory),
        enabled: directory.enabled,
        syncGroups: directory.groupRoleMappingEnabled,
        credentialsConfigured: directory.credentialsConfigured,
        groups: testRun.groups ?? [],
        roleMappings: testRun.roleMappings ?? [],
        testRun,
        defaultRoleName: mappingsResult?.defaultRole?.name ?? defaultRoleName,
      };
    },
    onRotateToken: async enterpriseConnectionId => {
      let token = '';
      await save(async () => {
        const directory = await organization.getDirectorySync(enterpriseConnectionId);
        const rotated = await directory.rotateToken();
        token = rotated.apiKey ?? '';
      });
      return token;
    },
    onSetCredentials: async (enterpriseConnectionId, { subjectEmail, serviceAccountFile }) => {
      if (!serviceAccountFile) {
        return;
      }
      await save(async () => {
        const directory = await organization.getDirectorySync(enterpriseConnectionId);
        await directory.setCredentials({
          serviceAccountJson: await serviceAccountFile.text(),
          subjectEmail: subjectEmail.trim(),
        });
        await Promise.all([enterpriseConnections.revalidate(), revalidateDirectories()]);
      });
    },
    onTest: async enterpriseConnectionId => {
      const directory = await organization.getDirectorySync(enterpriseConnectionId);
      const isPull = directory.provider === 'google' || directory.credentialsConfigured !== null;
      let status = isPull ? await directory.getSyncStatus() : null;
      if (isPull && status?.lastSyncStatus === null && directory.credentialsConfigured !== false) {
        await directory.sync();
        status = await directory.getSyncStatus();
      }
      const [groupsPage, usersPage, mappings] = await Promise.all([
        directory.getGroups({ limit: 100 }),
        directory.getUsers({ pageSize: 1 }),
        canManageRoles ? directory.getGroupRoleMappings() : Promise.resolve(null),
      ]);
      return toDirectoryTestRun({
        directory,
        groups: groupsPage.data,
        mappings: mappings?.data,
        status,
        users: usersPage.data,
      });
    },
    onSave: async (enterpriseConnectionId, values) => {
      await save(async () => {
        const directory = await organization.getDirectorySync(enterpriseConnectionId);
        if (canManageRoles) {
          const mappings = values.roleMappings.map(({ groupId, roleKey }) => ({
            directoryGroupId: groupId,
            role: roleKey,
          }));
          await directory.replaceGroupRoleMappings({ mappings });
        }
        await directory.update({
          enabled: values.enabled,
          ...(canManageRoles ? { groupRoleMappingEnabled: values.syncGroups } : null),
        });
        await Promise.all([enterpriseConnections.revalidate(), revalidateDirectories()]);
      });
    },
    onDelete: async enterpriseConnectionId => {
      await save(async () => {
        const directory = await organization.getDirectorySync(enterpriseConnectionId);
        await directory.delete();
        await Promise.all([enterpriseConnections.revalidate(), revalidateDirectories()]);
      });
    },
  };
}

function useAccessCapabilities() {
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

function buildConnectionActions({
  organization,
  enterpriseConnections,
  revalidateDirectories,
  connectionResources,
  eligibleDomains,
  roles,
  defaultRoleName,
  canConfigureSso,
  canConfigureDirectorySync,
  canManageRoles,
}: {
  organization: OrganizationResource;
  enterpriseConnections: ReturnType<typeof __internal_useOrganizationEnterpriseConnections>;
  revalidateDirectories: () => Promise<void>;
  connectionResources: EnterpriseConnectionResource[];
  eligibleDomains: string[];
  roles: DirectoryRoleOption[];
  defaultRoleName?: string;
  canConfigureSso: boolean;
  canConfigureDirectorySync: boolean;
  canManageRoles: boolean;
}) {
  return {
    ssoSetup:
      canConfigureSso && typeof organization.createEnterpriseConnection === 'function'
        ? buildSsoSetupModel({ organization, enterpriseConnections, eligibleDomains })
        : undefined,
    ssoManage:
      canConfigureSso && typeof organization.updateEnterpriseConnection === 'function'
        ? buildSsoManageModel({ organization, enterpriseConnections, connectionResources, revalidateDirectories })
        : undefined,
    directorySetup:
      canConfigureDirectorySync && typeof organization.createDirectorySync === 'function'
        ? buildDirectorySetupModel({
            organization,
            enterpriseConnections,
            revalidateDirectories,
            roles,
            defaultRoleName,
            canManageRoles,
          })
        : undefined,
    directoryManage:
      canConfigureDirectorySync && typeof organization.getDirectorySync === 'function'
        ? buildDirectoryManageModel({
            organization,
            enterpriseConnections,
            revalidateDirectories,
            roles,
            defaultRoleName,
            canManageRoles,
          })
        : undefined,
  };
}

export function useOrganizationProfileAccessPanelModel(): AccessPanelModel {
  const {
    isLoaded,
    organization,
    environment,
    canAccess,
    canReadPolicies,
    canManageDomains,
    canManageRoles,
    canConfigureSso,
    canConfigureDirectorySync,
  } = useAccessCapabilities();

  const activePolicies = __experimental_useOrganizationAccessPolicies({
    status: 'active',
    pageSize: DEFAULT_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canReadPolicies,
  });

  const draftPolicies = __experimental_useOrganizationAccessPolicies({
    status: 'draft',
    pageSize: DEFAULT_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canReadPolicies,
  });

  const enterpriseConnections = __internal_useOrganizationEnterpriseConnections({
    enabled: canAccess,
    keepPreviousData: false,
  });

  const domainsQuery = __internal_useOrganizationDomains({
    enabled: canAccess && canConfigureSso && typeof organization?.getDomains === 'function',
    keepPreviousData: false,
    enrollmentMode: 'enterprise_sso',
  });

  const rolesQuery = useOrganizationRolesQuery({
    enabled: canAccess && canConfigureDirectorySync && canManageRoles,
  });

  const connectionResources = enterpriseConnections.data ?? [];
  const directoriesQuery = useOrganizationDirectoriesQuery({
    organization,
    connectionResources,
    enabled: canAccess && canConfigureDirectorySync,
  });

  if (!isLoaded || (canAccess && canReadPolicies && activePolicies.isLoading)) {
    return { status: 'loading' };
  }

  if (!canAccess || !organization) {
    return { status: 'hidden' };
  }

  const revalidateDirectories = directoriesQuery.revalidate;
  const policyPermissions = { canManageDomains, canConfigureSso };
  const allPolicyResources = [...activePolicies.data, ...draftPolicies.data];
  const eligibleDomains = getEligibleDomains({
    domains: domainsQuery.data ?? [],
    policies: allPolicyResources,
    connections: connectionResources,
  });
  const ownedDomains = getOwnedDomains({
    domains: domainsQuery.data ?? [],
    policies: allPolicyResources,
  });
  const enabledEmailEnrollmentModes = getEnabledEmailEnrollmentModes(
    environment?.organizationSettings?.domains?.enrollmentModes,
  );
  const policyManage =
    (canManageDomains || canConfigureSso) && typeof organization.createAccessPolicy === 'function'
      ? buildPolicyManageModel({
          organization,
          activePolicies,
          draftPolicies,
          domainsQuery,
          enterpriseConnections,
          ownedDomains,
          enabledEmailEnrollmentModes,
          canManageDomains,
          canConfigureSso,
          canConfigureDirectorySync,
        })
      : undefined;
  const roles = (rolesQuery.data?.data ?? []).map(role => ({
    key: role.key,
    name: role.name,
    description: role.description,
  }));
  const defaultRoleKey = environment?.organizationSettings?.domains?.defaultRole;
  const defaultRoleName = roles.find(role => role.key === defaultRoleKey)?.name;

  return {
    status: 'ready',
    data: {
      canReadPolicies,
      activePolicies: toPolicyPage(activePolicies, policyPermissions),
      draftPolicies: toPolicyPage(draftPolicies, policyPermissions),
      connections: {
        items: toConnections(connectionResources, {
          canConfigureSso,
          canConfigureDirectorySync,
          directoriesByConnectionId: directoriesQuery.data,
        }),
        isLoading: enterpriseConnections.isLoading,
        isError: Boolean(enterpriseConnections.error) && !enterpriseConnections.data,
        onRetry: () => {
          void enterpriseConnections.revalidate();
          void directoriesQuery.revalidate();
        },
      },
      policyManage,
      ...buildConnectionActions({
        organization,
        enterpriseConnections,
        revalidateDirectories,
        connectionResources,
        eligibleDomains,
        roles,
        defaultRoleName,
        canConfigureSso,
        canConfigureDirectorySync,
        canManageRoles,
      }),
    },
  };
}
