import type { DirectorySyncResource, GetOrganizationDirectoriesParams } from '../../types';
import { useAssertWrappedByClerkProvider, useClerkInstanceContext } from '../contexts';
import { INTERNAL_STABLE_KEYS } from '../stable-keys';
import type { PaginatedHookConfig, PaginatedResources } from '../types';
import { useOrganizationBase } from './base/useOrganizationBase';
import { useUserBase } from './base/useUserBase';
import { createCacheKeys } from './createCacheKeys';
import { usePagesOrInfinite, useWithSafeValues } from './usePagesOrInfinite';

export type UseOrganizationDirectoriesParams = PaginatedHookConfig<
  GetOrganizationDirectoriesParams & { enabled?: boolean }
>;

export type UseOrganizationDirectoriesReturn<T extends UseOrganizationDirectoriesParams> = PaginatedResources<
  DirectorySyncResource,
  T extends { infinite: true } ? true : false
>;

export function useOrganizationDirectories<
  T extends UseOrganizationDirectoriesParams = UseOrganizationDirectoriesParams,
>(params?: T): UseOrganizationDirectoriesReturn<T> {
  useAssertWrappedByClerkProvider('useOrganizationDirectories');
  const clerk = useClerkInstanceContext();
  const organization = useOrganizationBase();
  const user = useUserBase();
  const config = useWithSafeValues(params, {
    initialPage: 1,
    pageSize: 10,
    infinite: false,
    keepPreviousData: false,
    enabled: true,
  } as UseOrganizationDirectoriesParams);
  const { initialPage, pageSize } = config;

  return usePagesOrInfinite({
    keepPreviousDataWithinScope: true,
    fetcher: typeof organization?.getDirectories === 'function' ? organization.getDirectories : undefined,
    config: {
      ...config,
      enabled: (config.enabled ?? true) && clerk.loaded && Boolean(organization && user),
      isSignedIn: user !== null,
    },
    keys: createCacheKeys({
      stablePrefix: INTERNAL_STABLE_KEYS.ORGANIZATION_DIRECTORIES_KEY,
      authenticated: true,
      tracked: { organizationId: organization?.id, userId: user?.id },
      untracked: { args: { initialPage, pageSize } },
    }),
  }) as UseOrganizationDirectoriesReturn<T>;
}
