import type { EnterpriseConnectionResource, GetOrganizationSSOConnectionsParams } from '../../types';
import { useAssertWrappedByClerkProvider, useClerkInstanceContext } from '../contexts';
import { INTERNAL_STABLE_KEYS } from '../stable-keys';
import type { PaginatedHookConfig, PaginatedResources } from '../types';
import { useOrganizationBase } from './base/useOrganizationBase';
import { useUserBase } from './base/useUserBase';
import { createCacheKeys } from './createCacheKeys';
import { usePagesOrInfinite, useWithSafeValues } from './usePagesOrInfinite';

export type UseOrganizationSSOConnectionsParams = PaginatedHookConfig<
  GetOrganizationSSOConnectionsParams & { enabled?: boolean }
>;

export type UseOrganizationSSOConnectionsReturn<T extends UseOrganizationSSOConnectionsParams> = PaginatedResources<
  EnterpriseConnectionResource,
  T extends { infinite: true } ? true : false
>;

export function useOrganizationSSOConnections<
  T extends UseOrganizationSSOConnectionsParams = UseOrganizationSSOConnectionsParams,
>(params?: T): UseOrganizationSSOConnectionsReturn<T> {
  useAssertWrappedByClerkProvider('useOrganizationSSOConnections');
  const clerk = useClerkInstanceContext();
  const organization = useOrganizationBase();
  const user = useUserBase();
  const config = useWithSafeValues(params, {
    initialPage: 1,
    pageSize: 10,
    infinite: false,
    keepPreviousData: false,
    enabled: true,
  } as UseOrganizationSSOConnectionsParams);
  const { initialPage, pageSize } = config;

  return usePagesOrInfinite({
    keepPreviousDataWithinScope: true,
    fetcher: typeof organization?.getSSOConnections === 'function' ? organization.getSSOConnections : undefined,
    config: {
      ...config,
      enabled: (config.enabled ?? true) && clerk.loaded && Boolean(organization && user),
      isSignedIn: user !== null,
    },
    keys: createCacheKeys({
      stablePrefix: INTERNAL_STABLE_KEYS.ORGANIZATION_SSO_CONNECTIONS_KEY,
      authenticated: true,
      tracked: { organizationId: organization?.id, userId: user?.id },
      untracked: { args: { initialPage, pageSize } },
    }),
  }) as UseOrganizationSSOConnectionsReturn<T>;
}
