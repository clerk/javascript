import {
  __internal_createCacheKeys,
  __internal_useClearQueriesOnSignOut,
  __internal_useClerkQuery,
  getClerkQueryClient,
  useOrganization,
} from '@clerk/shared/react';
import type {
  DirectorySyncGroupResource,
  DirectorySyncGroupRoleMappingsResource,
  DirectorySyncResource,
  DirectorySyncStatusResource,
  DirectorySyncUserResource,
} from '@clerk/shared/types';
import { useCallback, useMemo } from 'react';

const DIRECTORY_SYNC_KEY = 'mosaic-organization-directory-sync';

export interface OrganizationDirectorySyncQueryData {
  directory: DirectorySyncResource;
  groups: DirectorySyncGroupResource[];
  users: DirectorySyncUserResource[];
  mappings: DirectorySyncGroupRoleMappingsResource | null;
  status: DirectorySyncStatusResource | null;
}

export function useOrganizationDirectorySyncQuery({
  enterpriseConnectionId,
  canManageRoles,
  enabled,
}: {
  enterpriseConnectionId: string;
  canManageRoles: boolean;
  enabled: boolean;
}) {
  const { organization } = useOrganization();
  const organizationId = organization?.id;

  const { queryKey, stableKey, authenticated } = useMemo(
    () =>
      __internal_createCacheKeys({
        stablePrefix: DIRECTORY_SYNC_KEY,
        authenticated: true,
        tracked: { organizationId, enterpriseConnectionId, canManageRoles },
        untracked: { args: {} },
      }),
    [organizationId, enterpriseConnectionId, canManageRoles],
  );

  __internal_useClearQueriesOnSignOut({
    isSignedOut: organization === null,
    authenticated,
    stableKeys: stableKey,
  });

  const query = __internal_useClerkQuery({
    queryKey,
    queryFn: async (): Promise<OrganizationDirectorySyncQueryData> => {
      if (!organization) {
        throw new Error('Organization is unavailable');
      }
      const directory = await organization.getDirectorySync(enterpriseConnectionId);
      const isPull = directory.provider === 'google' || directory.credentialsConfigured !== null;
      const [groupsPage, usersPage, mappings, status] = await Promise.all([
        directory.getGroups({ limit: 100 }),
        directory.getUsers({ pageSize: 1 }),
        canManageRoles ? directory.getGroupRoleMappings() : Promise.resolve(null),
        isPull ? directory.getSyncStatus() : Promise.resolve(null),
      ]);
      return {
        directory,
        groups: groupsPage.data,
        users: usersPage.data,
        mappings,
        status,
      };
    },
    staleTime: 0,
    retry: false,
    enabled: enabled && Boolean(organization) && Boolean(enterpriseConnectionId),
  });

  const revalidate = useCallback(async () => {
    await getClerkQueryClient()?.refetchQueries({ queryKey, exact: true }, { throwOnError: true });
  }, [queryKey]);

  return {
    data: query.data,
    error: query.error,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    status: query.status,
    revalidate,
  };
}
