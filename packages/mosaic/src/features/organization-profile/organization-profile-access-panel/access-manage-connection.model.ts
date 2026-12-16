import {
  __internal_useOrganizationEnterpriseConnections,
  __internal_useOrganizationEnterpriseConnectionTestRuns,
} from '@clerk/shared/react';

import { useOrganizationDirectorySyncQuery } from '../../../queries/use-organization-directory-sync-query';
import { save } from '../../../utils/errors';
import { buildSsoUpdateParams, toDirectoryTestRun, toSsoTestRun } from './access-connection-setup.utils';
import {
  connectionUnavailable,
  toCreatedDirectory,
  toManageSso,
  useAccessCapabilities,
  useDirectoryRolesData,
} from './organization-profile-access-panel.model';
import type { DirectoryManageScreenModel, SsoManageScreenModel } from './organization-profile-access-panel.types';

export function useManageSsoModel({ connectionId }: { connectionId: string }): SsoManageScreenModel | null {
  const { organization, canAccess, canConfigureSso } = useAccessCapabilities();
  const enterpriseConnections = __internal_useOrganizationEnterpriseConnections({
    enabled: canAccess,
    keepPreviousData: false,
  });
  const canManage = Boolean(
    organization && canConfigureSso && typeof organization.updateEnterpriseConnection === 'function',
  );
  const runsQuery = __internal_useOrganizationEnterpriseConnectionTestRuns({
    enterpriseConnectionId: connectionId,
    enabled: canManage,
    keepPreviousData: true,
  });

  if (!organization || !canManage) {
    return null;
  }

  const resource = (enterpriseConnections.data ?? []).find(item => item.id === connectionId);
  if (!resource) {
    return null;
  }

  return {
    connection: toManageSso(resource),
    runs: (runsQuery.data ?? []).map(toSsoTestRun),
    onSave: async values => {
      await save(async () => {
        const params = values.includeSettings
          ? { ...(await buildSsoUpdateParams(values)), active: values.active }
          : { name: values.name.trim(), active: values.active };
        const updated = await enterpriseConnections.updateEnterpriseConnection(connectionId, params);
        if (!updated) {
          throw connectionUnavailable();
        }
      });
    },
    onStartTest: async () => {
      const init = await organization.createEnterpriseConnectionTestRun(connectionId);
      return init.url;
    },
    onRefreshTest: async () => {
      await runsQuery.revalidate({ armPolling: false, exact: true });
    },
    onDelete: async () => {
      await save(async () => {
        await organization.deleteEnterpriseConnection(connectionId);
        await enterpriseConnections.revalidate();
      });
    },
  };
}

export function useManageDirectoryModel({
  enterpriseConnectionId,
}: {
  enterpriseConnectionId: string;
}): DirectoryManageScreenModel {
  const { organization, canAccess, canManageRoles, canConfigureDirectorySync } = useAccessCapabilities();
  const enterpriseConnections = __internal_useOrganizationEnterpriseConnections({
    enabled: canAccess,
    keepPreviousData: false,
  });
  const canManage = Boolean(
    organization && canConfigureDirectorySync && typeof organization.getDirectorySync === 'function',
  );
  const { roles, defaultRoleName } = useDirectoryRolesData({
    enabled: canAccess && canConfigureDirectorySync && canManageRoles,
  });
  const directoryQuery = useOrganizationDirectorySyncQuery({
    enterpriseConnectionId,
    canManageRoles,
    enabled: canManage,
  });

  if (!organization || !canManage) {
    return { status: 'error', onRetry: () => undefined };
  }

  if (directoryQuery.isLoading) {
    return { status: 'loading' };
  }

  if (directoryQuery.error || !directoryQuery.data) {
    return {
      status: 'error',
      onRetry: () => {
        void directoryQuery.revalidate();
      },
    };
  }

  const { directory, groups, users, mappings, status } = directoryQuery.data;
  const testRun = toDirectoryTestRun({
    directory,
    groups,
    mappings: mappings?.data,
    status,
    users,
  });

  return {
    status: 'ready',
    snapshot: {
      directory: toCreatedDirectory(directory),
      enabled: directory.enabled,
      syncGroups: directory.groupRoleMappingEnabled,
      credentialsConfigured: directory.credentialsConfigured,
      groups: testRun.groups ?? [],
      roleMappings: testRun.roleMappings ?? [],
      testRun,
      defaultRoleName: mappings?.defaultRole?.name ?? defaultRoleName,
    },
    roles,
    defaultRoleName,
    canManageRoles,
    onRotateToken: async () => {
      let token = '';
      await save(async () => {
        const current = await organization.getDirectorySync(enterpriseConnectionId);
        const rotated = await current.rotateToken();
        token = rotated.apiKey ?? '';
      });
      return token;
    },
    onSetCredentials: async ({ subjectEmail, serviceAccountFile }) => {
      if (!serviceAccountFile) {
        return;
      }
      await save(async () => {
        const current = await organization.getDirectorySync(enterpriseConnectionId);
        await current.setCredentials({
          serviceAccountJson: await serviceAccountFile.text(),
          subjectEmail: subjectEmail.trim(),
        });
        await Promise.all([enterpriseConnections.revalidate(), directoryQuery.revalidate()]);
      });
    },
    onTest: async () => {
      const current = await organization.getDirectorySync(enterpriseConnectionId);
      const isPull = current.provider === 'google' || current.credentialsConfigured !== null;
      if (isPull && current.credentialsConfigured !== false) {
        const syncStatus = await current.getSyncStatus();
        if (syncStatus.lastSyncStatus === null) {
          await current.sync();
        }
      }
      await directoryQuery.revalidate();
    },
    onSave: async values => {
      await save(async () => {
        const current = await organization.getDirectorySync(enterpriseConnectionId);
        if (canManageRoles) {
          const nextMappings = values.roleMappings.map(({ groupId, roleKey }) => ({
            directoryGroupId: groupId,
            role: roleKey,
          }));
          await current.replaceGroupRoleMappings({ mappings: nextMappings });
        }
        await current.update({
          enabled: values.enabled,
          ...(canManageRoles ? { groupRoleMappingEnabled: values.syncGroups } : null),
        });
        await Promise.all([enterpriseConnections.revalidate(), directoryQuery.revalidate()]);
      });
    },
    onDelete: async () => {
      await save(async () => {
        const current = await organization.getDirectorySync(enterpriseConnectionId);
        await current.delete();
        await enterpriseConnections.revalidate();
      });
    },
  };
}
