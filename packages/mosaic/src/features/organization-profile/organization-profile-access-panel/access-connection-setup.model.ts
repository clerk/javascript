import { __internal_useOrganizationDirectories, __internal_useOrganizationSSOConnections } from '@clerk/shared/react';

import { save } from '../../../utils/errors';
import { buildSsoUpdateParams, toDirectoryTestRun, toSsoTestRun } from './access-connection-setup.utils';
import {
  connectionUnavailable,
  DEFAULT_ACCESS_PAGE_SIZE,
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

export function useSsoSetupModel({ onCreated }: { onCreated?: (connectionId: string) => void }): SsoSetupModel | null {
  const { organization, canAccess, canConfigureSso } = useAccessCapabilities();

  const ssoConnections = __internal_useOrganizationSSOConnections({
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canConfigureSso,
  });

  if (!organization || !canConfigureSso || typeof organization.createSSOConnection !== 'function') {
    return null;
  }

  return {
    onCreate: async ({ provider, name }) => {
      let created: SsoCreatedConnection | undefined;
      await save(async () => {
        const resource = await organization.createSSOConnection({ provider, name });
        await ssoConnections.revalidate();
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
        const resource = await organization.updateSSOConnection(id, params);
        await ssoConnections.revalidate();
        updated = toCreatedSso(resource);
      });
      if (!updated) {
        throw connectionUnavailable();
      }
      return updated;
    },
    onStartTest: async id => {
      const init = await organization.createSSOConnectionTestRun(id);
      return init.url;
    },
    onGetTestRuns: async id => {
      const page = await organization.getSSOConnectionTestRuns(id, { pageSize: 10 });
      return page.data.map(toSsoTestRun);
    },
    onEnable: async id => {
      await save(async () => {
        await organization.updateSSOConnection(id, { active: true });
        await ssoConnections.revalidate();
      });
    },
  };
}

export function useDirectorySetupModel({
  onCreated,
}: {
  onCreated?: (directoryId: string) => void;
}): DirectorySetupModel | null {
  const { organization, canAccess, canManageRoles, canConfigureDirectorySync } = useAccessCapabilities();
  const directories = __internal_useOrganizationDirectories({
    pageSize: DEFAULT_ACCESS_PAGE_SIZE,
    keepPreviousData: true,
    enabled: canAccess && canConfigureDirectorySync,
  });
  const { roles, defaultRoleName } = useDirectoryRolesData({
    enabled: canAccess && canConfigureDirectorySync && canManageRoles,
  });

  if (!organization || !canConfigureDirectorySync || typeof organization.createDirectory !== 'function') {
    return null;
  }

  return {
    roles,
    defaultRoleName,
    canManageRoles,
    onConfigure: async values => {
      let created: DirectoryCreatedConnection | undefined;
      await save(async () => {
        let directory = await organization.createDirectory({
          provider: values.provider,
          name: values.name.trim(),
        });
        if (values.provider === 'google' && values.serviceAccountFile) {
          directory = await directory.setCredentials({
            serviceAccountJson: await values.serviceAccountFile.text(),
            subjectEmail: values.subjectEmail.trim(),
          });
        }
        await directories.revalidate();
        created = toCreatedDirectory(directory);
      });
      if (!created) {
        throw connectionUnavailable();
      }
      onCreated?.(created.id);
      return created;
    },
    onRotateToken: async directoryId => {
      let token = '';
      await save(async () => {
        const directory = await organization.getDirectory(directoryId);
        const rotated = await directory.rotateToken();
        token = rotated.apiKey ?? '';
      });
      return token;
    },
    onTest: async directoryId => {
      const directory = await organization.getDirectory(directoryId);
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
    onSave: async (directoryId, values) => {
      await save(async () => {
        const directory = await organization.getDirectory(directoryId);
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
        await directories.revalidate();
      });
    },
  };
}
