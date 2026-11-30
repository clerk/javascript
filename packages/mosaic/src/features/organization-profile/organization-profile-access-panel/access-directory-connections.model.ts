import { ClerkRuntimeError, isClerkAPIResponseError } from '@clerk/shared/error';
import {
  __internal_createCacheKeys,
  __internal_useClerkQuery,
  __internal_useOrganizationDirectorySync,
  __internal_useOrganizationDirectorySyncGroupRoleMappings,
  getClerkQueryClient,
  useOrganization,
  useSession,
} from '@clerk/shared/react';
import type {
  DirectorySyncGroupResource,
  DirectorySyncGroupRoleMappingResource,
  DirectorySyncResource,
  DirectorySyncStatusResource,
  EnterpriseConnectionResource,
  UpdateDirectorySyncParams,
} from '@clerk/shared/types';
import { useCallback, useMemo } from 'react';

import { useOrganizationRolesQuery } from '../../../queries/use-organization-roles-query';
import { save } from '../../../utils/errors';
import { ORGANIZATION_PERMISSIONS } from '../../../utils/permissions';
import type { AccessConnection, AccessRole, ConnectionConfiguration, ConnectionTestResult } from './access.types';
import { toDirectory, toDirectoryTestResult } from './access-connections.utils';

const EMPTY_DIRECTORIES: DirectorySyncResource[] = [];

function connectionUnavailable(): ClerkRuntimeError {
  return new ClerkRuntimeError('This connection is no longer available.', {
    code: 'access_connection_unavailable',
  });
}

async function fetchAllGroups(directory: DirectorySyncResource): Promise<DirectorySyncGroupResource[]> {
  const groups: DirectorySyncGroupResource[] = [];
  let startingAfter: string | undefined;

  do {
    const page = await directory.getGroups({ limit: 500, startingAfter });
    groups.push(...page.data);
    startingAfter = page.hasNextPage && page.startingAfter ? page.startingAfter : undefined;
  } while (startingAfter);

  return groups;
}

function applyRoleEdit(roles: Map<string, string>, order: string[], id: string, role: string) {
  if (!role || role === 'none') {
    roles.delete(id);
    return;
  }
  const normalizedRole = role.startsWith('org:') ? role : `org:${role}`;
  if (!roles.has(id)) {
    order.push(id);
  }
  roles.set(id, normalizedRole);
}

function buildDirectoryRoleMappings(
  currentData: DirectorySyncGroupRoleMappingResource[],
  edits: Record<string, string>,
) {
  const roles = new Map<string, string>();
  const order: string[] = [];

  for (const mapping of currentData) {
    if (mapping.role?.key) {
      roles.set(mapping.directoryGroupId, mapping.role.key);
      order.push(mapping.directoryGroupId);
    }
  }

  for (const [id, role] of Object.entries(edits)) {
    applyRoleEdit(roles, order, id, role);
  }

  const mappings: { directoryGroupId: string; role: string }[] = [];
  for (const directoryGroupId of order) {
    const role = roles.get(directoryGroupId);
    if (role) {
      mappings.push({ directoryGroupId, role });
    }
  }
  return mappings;
}

async function updateDirectoryRoles(
  directory: DirectorySyncResource,
  edits: Record<string, string>,
  existingMappings?: DirectorySyncGroupRoleMappingResource[],
) {
  if (!Object.keys(edits).length) {
    return existingMappings;
  }

  const currentData = existingMappings ?? (await directory.getGroupRoleMappings()).data;
  const mappings = buildDirectoryRoleMappings(currentData, edits);
  const updated = await directory.replaceGroupRoleMappings({ mappings });
  return updated.data;
}

async function checkPullDirectorySync(
  directory: DirectorySyncResource,
): Promise<{ earlyResult?: ConnectionTestResult; status?: DirectorySyncStatusResource }> {
  const isPullDirectory = directory.provider === 'google' || directory.credentialsConfigured !== null;
  if (!isPullDirectory) {
    return {};
  }

  const status = await directory.getSyncStatus();
  if (directory.credentialsConfigured === false) {
    return {
      earlyResult: {
        id: directory.id,
        success: false,
        ...(status.lastSyncError ? { failureMessage: status.lastSyncError } : {}),
      },
    };
  }
  if (status.lastSyncStatus === 'running') {
    return {
      earlyResult: {
        id: directory.id,
        success: false,
        pending: true,
      },
    };
  }
  if (status.lastSyncStatus === 'failed' || status.lastSyncStatus === 'cancelled') {
    return {
      earlyResult: {
        id: directory.id,
        createdAt: status.lastSyncedAt?.getTime(),
        success: false,
        ...(status.lastSyncError ? { failureMessage: status.lastSyncError } : {}),
      },
    };
  }
  if (!status.lastSyncedAt) {
    await directory.sync();
    return {
      earlyResult: {
        id: directory.id,
        success: false,
        pending: true,
      },
    };
  }

  return { status };
}

export interface UseAccessDirectoryConnectionsModelParams {
  enabled: boolean;
  ssoResources: EnterpriseConnectionResource[];
  selectedParentId?: string | null;
  onSelectParentId?: (parentId: string | null) => void;
  onConnectionsMutated?: () => Promise<void>;
}

export function useAccessDirectoryConnectionsModel({
  enabled,
  ssoResources,
  selectedParentId = null,
  onSelectParentId,
  onConnectionsMutated,
}: UseAccessDirectoryConnectionsModelParams) {
  const { organization } = useOrganization();
  const { session } = useSession();

  const canManageEnterpriseConnections =
    session?.checkAuthorization({ permission: ORGANIZATION_PERMISSIONS.enterpriseConnectionsManage }) ?? false;
  const canManageDirectoryRoles =
    session?.checkAuthorization({ permission: ORGANIZATION_PERMISSIONS.membershipsManage }) ?? false;
  const canManageDirectories = Boolean(organization?.selfServeDirectorySyncEnabled && canManageEnterpriseConnections);
  const queriesEnabled = enabled && canManageDirectories && typeof organization?.getDirectorySync === 'function';

  const ssoIds = useMemo(() => ssoResources.map(connection => connection.id).sort(), [ssoResources]);

  const directoryListKeys = useMemo(
    () =>
      __internal_createCacheKeys({
        stablePrefix: 'mosaic-organization-directories',
        authenticated: Boolean(organization),
        tracked: {
          organizationId: organization?.id ?? null,
          ssoIds: ssoIds.join(','),
        },
        untracked: { args: {} },
      }),
    [organization, ssoIds],
  );

  const directoriesQuery = __internal_useClerkQuery({
    queryKey: directoryListKeys.queryKey,
    queryFn: async () => {
      if (!organization) {
        return [];
      }
      const results = await Promise.all(
        ssoIds.map(async id => {
          try {
            return await organization.getDirectorySync(id);
          } catch (cause) {
            if (isClerkAPIResponseError(cause) && cause.status === 404) {
              return null;
            }
            throw cause;
          }
        }),
      );
      return results.filter((directory): directory is DirectorySyncResource => directory !== null);
    },
    enabled: queriesEnabled && ssoIds.length > 0,
  });

  const activeDirectorySync = __internal_useOrganizationDirectorySync({
    enterpriseConnectionId: selectedParentId,
    enabled: queriesEnabled && Boolean(selectedParentId),
  });

  const activeMappings = __internal_useOrganizationDirectorySyncGroupRoleMappings({
    directory: activeDirectorySync.data,
    enabled: queriesEnabled && Boolean(activeDirectorySync.data),
  });

  const rolesQuery = useOrganizationRolesQuery({
    enabled: enabled && canManageDirectories && canManageDirectoryRoles && Boolean(organization),
  });

  const roles = useMemo<AccessRole[]>(
    () => (rolesQuery.data?.data ?? []).map(role => ({ key: role.key, name: role.name })),
    [rolesQuery.data],
  );

  const directoryResources = useMemo(
    () => (canManageDirectories ? (directoriesQuery.data ?? EMPTY_DIRECTORIES) : EMPTY_DIRECTORIES),
    [canManageDirectories, directoriesQuery.data],
  );

  const directoryConnections = useMemo(
    () =>
      directoryResources.map(directory => {
        const sso = ssoResources.find(resource => resource.id === directory.enterpriseConnectionId);
        const mappings = activeDirectorySync.data?.id === directory.id ? activeMappings.data?.mappings : undefined;
        return toDirectory(directory, sso, {
          canManage: canManageDirectories,
          mappings,
        });
      }),
    [
      activeDirectorySync.data?.id,
      activeMappings.data?.mappings,
      canManageDirectories,
      directoryResources,
      ssoResources,
    ],
  );

  const canCreateDirectory =
    canManageDirectories &&
    typeof organization?.createDirectorySync === 'function' &&
    Boolean(directoriesQuery.data) &&
    ssoResources.some(sso => !directoriesQuery.data?.some(directory => directory.enterpriseConnectionId === sso.id));

  const invalidateDirectories = useCallback(async () => {
    await getClerkQueryClient()?.invalidateQueries({ queryKey: directoryListKeys.queryKey });
    await activeDirectorySync.revalidate();
    await activeMappings.revalidate();
  }, [activeDirectorySync, activeMappings, directoryListKeys.queryKey]);

  const findDirectory = useCallback(
    async (ssoConnectionId: string, id?: string): Promise<DirectorySyncResource | null> => {
      const fromList =
        (id ? directoryResources.find(directory => directory.id === id) : undefined) ??
        directoryResources.find(directory => directory.enterpriseConnectionId === ssoConnectionId);
      if (fromList) {
        return fromList;
      }
      if (
        activeDirectorySync.data &&
        (activeDirectorySync.data.id === id || activeDirectorySync.data.enterpriseConnectionId === ssoConnectionId)
      ) {
        return activeDirectorySync.data;
      }
      if (!organization || !ssoConnectionId) {
        return null;
      }
      try {
        return await organization.getDirectorySync(ssoConnectionId);
      } catch (cause) {
        if (isClerkAPIResponseError(cause) && cause.status === 404) {
          return null;
        }
        throw cause;
      }
    },
    [activeDirectorySync.data, directoryResources, organization],
  );

  const configureDirectory = useMemo(
    () =>
      canManageDirectories
        ? async (values: ConnectionConfiguration, id?: string): Promise<AccessConnection> => {
            if (!organization) {
              throw connectionUnavailable();
            }

            let configured: AccessConnection | undefined;

            await save(async () => {
              const sso = ssoResources.find(resource => resource.id === values.ssoConnectionId);
              let existing = await findDirectory(values.ssoConnectionId, id);

              if (!existing) {
                existing = await organization.createDirectorySync(
                  values.ssoConnectionId,
                  values.name.trim() ? { name: values.name.trim() } : undefined,
                );
              }

              const token = existing.apiKey;
              onSelectParentId?.(values.ssoConnectionId);

              if (values.provider === 'google' && values.serviceAccountFile) {
                const serviceAccountJson = await values.serviceAccountFile.text();
                existing = await existing.setCredentials({
                  serviceAccountJson,
                  subjectEmail: values.subjectEmail.trim(),
                });
              }

              await invalidateDirectories();
              await onConnectionsMutated?.();

              const mappings = activeDirectorySync.data?.id === existing.id ? activeMappings.data?.mappings : undefined;
              configured = {
                ...toDirectory(existing, sso, {
                  canManage: canManageDirectories,
                  mappings,
                }),
                token: token ?? undefined,
              };
            });

            if (!configured) {
              throw connectionUnavailable();
            }
            return configured;
          }
        : undefined,
    [
      activeDirectorySync.data?.id,
      activeMappings.data?.mappings,
      canManageDirectories,
      findDirectory,
      invalidateDirectories,
      onConnectionsMutated,
      onSelectParentId,
      organization,
      ssoResources,
    ],
  );

  const saveDirectory = useCallback(
    async (values: ConnectionConfiguration, id?: string): Promise<AccessConnection> => {
      if (!canManageDirectories) {
        throw connectionUnavailable();
      }

      let saved: AccessConnection | undefined;

      await save(async () => {
        const existing = await findDirectory(values.ssoConnectionId, id);
        if (!existing) {
          throw connectionUnavailable();
        }

        let target = existing;
        if (values.serviceAccountFile) {
          target = await existing.setCredentials({
            serviceAccountJson: await values.serviceAccountFile.text(),
            subjectEmail: values.subjectEmail.trim(),
          });
        }

        const loadedMappings = activeDirectorySync.data?.id === target.id ? activeMappings.data?.mappings : undefined;
        const savedMappings = canManageDirectoryRoles
          ? await updateDirectoryRoles(target, values.groupRoles, loadedMappings)
          : loadedMappings;

        const patch: UpdateDirectorySyncParams = {};
        if (values.enabled !== undefined) {
          patch.enabled = values.enabled;
        }
        if (values.directoryAttributeMapping !== undefined) {
          patch.attributeMapping = values.directoryAttributeMapping;
        }
        if (canManageDirectoryRoles && values.syncGroups !== target.groupRoleMappingEnabled) {
          patch.groupRoleMappingEnabled = values.syncGroups;
        }

        const updated = Object.keys(patch).length > 0 ? await target.update(patch) : target;

        await invalidateDirectories();
        await onConnectionsMutated?.();

        const sso = ssoResources.find(resource => resource.id === updated.enterpriseConnectionId);
        saved = toDirectory(updated, sso, {
          canManage: canManageDirectories,
          mappings: savedMappings,
        });
      });

      if (!saved) {
        throw connectionUnavailable();
      }
      return saved;
    },
    [
      activeDirectorySync.data?.id,
      activeMappings.data?.mappings,
      canManageDirectories,
      canManageDirectoryRoles,
      findDirectory,
      invalidateDirectories,
      onConnectionsMutated,
      ssoResources,
    ],
  );

  const rotateDirectoryToken = useMemo(
    () =>
      canManageDirectories
        ? async (id: string): Promise<string> => {
            let apiKey: string | undefined;

            await save(async () => {
              const target =
                activeDirectorySync.data?.id === id
                  ? activeDirectorySync.data
                  : directoryResources.find(directory => directory.id === id);

              if (!target) {
                throw connectionUnavailable();
              }

              const rotated = await target.rotateToken();
              await invalidateDirectories();

              if (!rotated.apiKey) {
                throw connectionUnavailable();
              }
              apiKey = rotated.apiKey;
            });

            if (!apiKey) {
              throw connectionUnavailable();
            }
            return apiKey;
          }
        : undefined,
    [activeDirectorySync.data, canManageDirectories, directoryResources, invalidateDirectories],
  );

  const testDirectory = useCallback(
    async (values: ConnectionConfiguration, id?: string): Promise<ConnectionTestResult> => {
      if (!canManageDirectories) {
        throw connectionUnavailable();
      }

      const existing = await findDirectory(values.ssoConnectionId, id);
      if (!existing) {
        throw connectionUnavailable();
      }

      const directory = organization ? await organization.getDirectorySync(existing.enterpriseConnectionId) : existing;

      const { earlyResult, status } = await checkPullDirectorySync(directory);
      if (earlyResult) {
        return earlyResult;
      }

      const [groups, mappingsResult, usersPage] = await Promise.all([
        fetchAllGroups(directory),
        directory.getGroupRoleMappings(),
        directory.getUsers({ pageSize: 1 }),
      ]);

      return toDirectoryTestResult({
        directory,
        groups,
        mappings: mappingsResult.data,
        status,
        users: usersPage.data,
      });
    },
    [canManageDirectories, findDirectory, organization],
  );

  const retryDirectories = useCallback(async () => {
    await getClerkQueryClient()?.invalidateQueries({ queryKey: directoryListKeys.queryKey });
  }, [directoryListKeys.queryKey]);

  return {
    directoryConnections,
    roles,
    defaultRoleKey: activeMappings.data?.defaultRole?.key,
    canManageDirectories,
    canCreateDirectory,
    canManageDirectoryRoles,
    directoryReadyToRotate: Boolean(activeDirectorySync.data),
    isLoadingDirectories: queriesEnabled && directoriesQuery.isLoading,
    directoryError: Boolean(directoriesQuery.error),
    retryDirectories,
    configureDirectory,
    saveDirectory,
    rotateDirectoryToken,
    testDirectory,
    onManageDirectory: onSelectParentId,
  };
}
