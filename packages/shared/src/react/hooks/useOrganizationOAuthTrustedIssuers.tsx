import { useCallback } from 'react';

import type { DeletedObjectResource } from '../../types/deletedObject';
import type {
  CreateOAuthTrustedIssuerParams,
  OAuthTrustedIssuerResource,
  UpdateOAuthTrustedIssuerParams,
} from '../../types/oauthTrustedIssuer';
import { useClerkInstanceContext } from '../contexts';
import { defineKeepPreviousDataFn } from '../query/keep-previous-data';
import { useClerkQueryClient } from '../query/use-clerk-query-client';
import { useClerkQuery } from '../query/useQuery';
import { useOrganizationBase } from './base/useOrganizationBase';
import { useClearQueriesOnSignOut } from './useClearQueriesOnSignOut';
import { useOrganizationOAuthTrustedIssuersCacheKeys } from './useOrganizationOAuthTrustedIssuers.shared';

export type UseOrganizationOAuthTrustedIssuersParams = {
  enabled?: boolean;
  keepPreviousData?: boolean;
};

export type UseOrganizationOAuthTrustedIssuersReturn = {
  data: OAuthTrustedIssuerResource[] | undefined;
  error: Error | null;
  isLoading: boolean;
  isFetching: boolean;
  createIssuer: (params: CreateOAuthTrustedIssuerParams) => Promise<OAuthTrustedIssuerResource | undefined>;
  updateIssuer: (
    issuerId: string,
    params: UpdateOAuthTrustedIssuerParams,
  ) => Promise<OAuthTrustedIssuerResource | undefined>;
  deleteIssuer: (issuerId: string) => Promise<DeletedObjectResource | undefined>;
  revalidate: () => Promise<void>;
};

/**
 * The identity providers the active organization trusts to issue ID-JAGs
 *
 * @internal
 */
function useOrganizationOAuthTrustedIssuers(
  params: UseOrganizationOAuthTrustedIssuersParams = {},
): UseOrganizationOAuthTrustedIssuersReturn {
  const { keepPreviousData = false, enabled = true } = params;
  const clerk = useClerkInstanceContext();
  const organization = useOrganizationBase();
  const [queryClient] = useClerkQueryClient();

  const { queryKey, stableKey, authenticated } = useOrganizationOAuthTrustedIssuersCacheKeys({
    organizationId: organization?.id ?? null,
  });

  const queryEnabled = enabled && clerk.loaded && Boolean(organization);

  useClearQueriesOnSignOut({
    isSignedOut: organization === null,
    authenticated,
    stableKeys: stableKey,
  });

  const query = useClerkQuery({
    queryKey,
    queryFn: async () => (await organization?.oauthTrustedIssuers.getIssuers())?.data,
    enabled: queryEnabled,
    placeholderData: defineKeepPreviousDataFn(keepPreviousData),
  });

  const revalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: [stableKey] }),
    [queryClient, stableKey],
  );

  const createIssuer = useCallback(
    async (createParams: CreateOAuthTrustedIssuerParams) => {
      const created = await organization?.oauthTrustedIssuers.createIssuer(createParams);
      await revalidate();
      return created;
    },
    [organization, revalidate],
  );

  const updateIssuer = useCallback(
    async (issuerId: string, updateParams: UpdateOAuthTrustedIssuerParams) => {
      const updated = await organization?.oauthTrustedIssuers.updateIssuer(issuerId, updateParams);
      await revalidate();
      return updated;
    },
    [organization, revalidate],
  );

  const deleteIssuer = useCallback(
    async (issuerId: string) => {
      const deleted = await organization?.oauthTrustedIssuers.deleteIssuer(issuerId);
      await revalidate();
      return deleted;
    },
    [organization, revalidate],
  );

  return {
    data: query.data,
    error: query.error ?? null,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    createIssuer,
    updateIssuer,
    deleteIssuer,
    revalidate,
  };
}

export { useOrganizationOAuthTrustedIssuers as __internal_useOrganizationOAuthTrustedIssuers };
