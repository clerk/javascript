import {
  __experimental_useOrganizationAccessPolicies,
  __internal_useOrganizationDomains,
  __internal_useOrganizationEnterpriseConnections,
} from '@clerk/shared/react';

import { save } from '../../../utils/errors';
import { buildSsoUpdateParams, toDirectoryTestRun, toSsoTestRun } from './access-connection-setup.utils';
import {
  connectionUnavailable,
  DEFAULT_ACCESS_PAGE_SIZE,
  getEligibleDomains,
  toCreatedDirectory,
  toCreatedSso,
  useAccessCapabilities,
  useDirectoryRolesData,
} from './organization-profile-access-panel.model';
import type {
  DirectoryCreatedConnection,
  DirectorySetupModel,
  SsoCreatedConnection,
  SsoSetupModel,
} from './organization-profile-access-panel.types';

export function useSsoSetupModel({
  sessionOwnedDomains,
  onCreated,
}: {
  sessionOwnedDomains: string[];
  onCreated?: (connectionId: string) => void;
}): SsoSetupModel | null {
  const { organization, canAccess, canReadPolicies, canConfigureSso } = useAccessCapabilities();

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

  const enterpriseConnections = __internal_useOrganizationEnterpriseConnections({
    enabled: canAccess,
    keepPreviousData: false,
  });

  const domainsQuery = __internal_useOrganizationDomains({
    enabled: canAccess && canConfigureSso && typeof organization?.getDomains === 'function',
    keepPreviousData: false,
    enrollmentMode: 'enterprise_sso',
  });

  if (!organization || !canConfigureSso || typeof organization.createEnterpriseConnection !== 'function') {
    return null;
  }

  const connectionResources = enterpriseConnections.data ?? [];
  const takenConnectionDomains = new Set(
    connectionResources.flatMap(connection => connection.domains.map(domain => domain.toLowerCase())),
  );
  const baseEligibleDomains = getEligibleDomains({
    domains: domainsQuery.data ?? [],
    policies: [...activePolicies.data, ...draftPolicies.data],
    connections: connectionResources,
  });
  const eligibleDomains = Array.from(
    new Set([...baseEligibleDomains, ...sessionOwnedDomains.filter(domain => !takenConnectionDomains.has(domain))]),
  );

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
      onCreated?.(created.id);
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

export function useDirectorySetupModel({
  onCreated,
}: {
  onCreated?: (directory: { id: string; enterpriseConnectionId: string }) => void;
}): DirectorySetupModel | null {
  const { organization, canAccess, canManageRoles, canConfigureDirectorySync } = useAccessCapabilities();
  const enterpriseConnections = __internal_useOrganizationEnterpriseConnections({
    enabled: canAccess,
    keepPreviousData: false,
  });
  const { roles, defaultRoleName } = useDirectoryRolesData({
    enabled: canAccess && canConfigureDirectorySync && canManageRoles,
  });

  if (!organization || !canConfigureDirectorySync || typeof organization.createDirectorySync !== 'function') {
    return null;
  }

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
        await enterpriseConnections.revalidate();
        created = toCreatedDirectory(directory);
      });
      if (!created) {
        throw connectionUnavailable();
      }
      onCreated?.({ id: created.id, enterpriseConnectionId: created.enterpriseConnectionId });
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
        await enterpriseConnections.revalidate();
      });
    },
  };
}
