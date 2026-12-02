import { useMemo } from 'react';

import { INTERNAL_STABLE_KEYS } from '../stable-keys';
import { createCacheKeys } from './createCacheKeys';

/**
 * @internal
 */
export function useOrganizationOAuthTrustedIssuersCacheKeys(params: { organizationId: string | null }) {
  const { organizationId } = params;
  return useMemo(() => {
    return createCacheKeys({
      stablePrefix: INTERNAL_STABLE_KEYS.ORGANIZATION_OAUTH_TRUSTED_ISSUERS_KEY,
      authenticated: Boolean(organizationId),
      tracked: {
        organizationId: organizationId ?? null,
      },
      untracked: {
        args: {},
      },
    });
  }, [organizationId]);
}
