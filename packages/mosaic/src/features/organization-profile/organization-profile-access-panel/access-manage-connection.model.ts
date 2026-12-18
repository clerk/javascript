import {
  __internal_useOrganizationDirectories,
  __internal_useOrganizationEnterpriseConnectionTestRuns,
  __internal_useOrganizationSSOConnections,
} from '@clerk/shared/react';

import { useOrganizationDirectorySyncQuery } from '../../../queries/use-organization-directory-sync-query';
import { save } from '../../../utils/errors';
import { buildSsoUpdateParams, toDirectoryTestRun, toSsoTestRun } from './access-connection-setup.utils';
import {
  DEFAULT_ACCESS_PAGE_SIZE,
  toCreatedDirectory,
  toManageSso,
  useAccessCapabilities,
  useDirectoryRolesData,
} from './organization-profile-access-panel.model';
import type {
  DirectoryManageScreenModel,
  SsoManageConnection,
  SsoManageScreenModel,
} from './organization-profile-access-panel.types';

export function useManageSsoModel({ connection }: { connection: SsoManageConnection }): SsoManageScreenModel | null {
  const { organization, canAccess, canConfigureSso } = useAccessCapabilities();
  const ssoConnections = __internal_useOrganizationSSOConnections({
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canConfigureSso,
  });
  const canManage = Boolean(organization && canConfigureSso && typeof organization.updateSSOConnection === 'function');
  const runsQuery = __internal_useOrganizationEnterpriseConnectionTestRuns({
    enterpriseConnectionId: connection.id,
    enabled: canManage,
    keepPreviousData: true,
    useSSOConnectionsRoute: true,
  });

  if (!organization || !canManage) {
    return null;
  }

  const cachedResource = ssoConnections.data.find(item => item.id === connection.id);
  const currentConnection = cachedResource ? toManageSso(cachedResource) : connection;

  return {
    connection: currentConnection,
    runs: (runsQuery.data ?? []).map(toSsoTestRun),
    onSave: async values => {
      await save(async () => {
        const params = values.includeSettings
          ? { ...(await buildSsoUpdateParams(values)), active: values.active }
          : { name: values.name.trim(), active: values.active };
        await organization.updateSSOConnection(connection.id, params);
        await ssoConnections.revalidate();
      });
    },
    onStartTest: async () => {
      const init = await organization.createSSOConnectionTestRun(connection.id);
      return init.url;
    },
    onRefreshTest: async () => {
      await runsQuery.revalidate({ armPolling: false, exact: true });
    },
    onDelete: async () => {
      await save(async () => {
        await organization.deleteSSOConnection(connection.id);
        await ssoConnections.revalidate();
      });
    },
  };
}

export function useManageDirectoryModel({ directoryId }: { directoryId: string }): DirectoryManageScreenModel {
  const { organization, canAccess, canManageRoles, canConfigureDirectorySync } = useAccessCapabilities();
  const directories = __internal_useOrganizationDirectories({
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canConfigureDirectorySync,
  });
  const canManage = Boolean(
    organization && canConfigureDirectorySync && typeof organization.getDirectory === 'function',
  );
  const { roles, defaultRoleName } = useDirectoryRolesData({
    enabled: canAccess && canConfigureDirectorySync && canManageRoles,
  });
  const directoryQuery = useOrganizationDirectorySyncQuery({
    directoryId,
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
        const current = await organization.getDirectory(directoryId);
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
        const current = await organization.getDirectory(directoryId);
        await current.setCredentials({
          serviceAccountJson: await serviceAccountFile.text(),
          subjectEmail: subjectEmail.trim(),
        });
        await Promise.all([directories.revalidate(), directoryQuery.revalidate()]);
      });
    },
    onTest: async () => {
      const current = await organization.getDirectory(directoryId);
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
        const current = await organization.getDirectory(directoryId);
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
        await Promise.all([directories.revalidate(), directoryQuery.revalidate()]);
      });
    },
    onDelete: async () => {
      await save(async () => {
        const current = await organization.getDirectory(directoryId);
        await current.delete();
        await directories.revalidate();
      });
    },
  };
}
