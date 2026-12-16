import { __internal_createCacheKeys, __internal_useClerkQuery, useOrganization } from '@clerk/shared/react';
import { useCallback, useMemo, useState } from 'react';

const ORGANIZATION_AGENTS_KEY = 'mosaic-organization-agents';

export function useOrganizationAgentsQuery({
  enabled,
  pageSize,
  initialPage,
  query,
}: {
  enabled: boolean;
  pageSize: number;
  initialPage: number;
  query: string;
}) {
  const { organization } = useOrganization();
  const organizationId = organization?.id;
  const trimmedQuery = query || undefined;
  const [revision, setRevision] = useState(0);

  const { queryKey } = useMemo(
    () =>
      __internal_createCacheKeys({
        stablePrefix: ORGANIZATION_AGENTS_KEY,
        authenticated: true,
        tracked: { organizationId, initialPage, pageSize, query: trimmedQuery, revision },
        untracked: { args: { initialPage, pageSize, query: trimmedQuery } },
      }),
    [organizationId, initialPage, pageSize, trimmedQuery, revision],
  );

  const result = __internal_useClerkQuery({
    queryKey,
    queryFn: () =>
      organization?.getAgents({
        initialPage,
        pageSize,
        query: trimmedQuery,
      }),
    retry: false,
    enabled: enabled && Boolean(organization),
  });

  const revalidate = useCallback(() => {
    setRevision(count => count + 1);
  }, []);

  return {
    ...result,
    isError: result.status === 'error',
    revalidate,
  };
}
