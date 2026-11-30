import { ClerkRuntimeError } from '@clerk/shared/error';
import {
  __internal_useOrganizationDomains,
  __internal_useOrganizationEnterpriseConnections,
  useOrganization,
  useSession,
} from '@clerk/shared/react';
import type { EnterpriseConnectionResource } from '@clerk/shared/types';
import { useCallback, useMemo } from 'react';

import { save } from '../../../utils/errors';
import { ORGANIZATION_PERMISSIONS } from '../../../utils/permissions';
import type { AccessConnection, ConnectionConfiguration, ConnectionTestResult } from './access.types';
import { connectionParams, hasSsoSettings, providers, toSso, toSsoTestResult } from './access-connections.utils';

const EMPTY_SSO_RESOURCES: EnterpriseConnectionResource[] = [];

function connectionUnavailable(): ClerkRuntimeError {
  return new ClerkRuntimeError('This connection is no longer available.', {
    code: 'access_connection_unavailable',
  });
}

export interface UseAccessSsoConnectionsModelParams {
  enabled: boolean;
  verifiedPolicyDomains: string[];
  onConnectionsMutated?: () => Promise<void>;
}

export function useAccessSsoConnectionsModel({
  enabled,
  verifiedPolicyDomains,
  onConnectionsMutated,
}: UseAccessSsoConnectionsModelParams) {
  const { organization } = useOrganization();
  const { session } = useSession();

  const canManageSso = Boolean(
    organization?.selfServeSSOEnabled &&
    session?.checkAuthorization({ permission: ORGANIZATION_PERMISSIONS.enterpriseConnectionsManage }),
  );
  const canCreateSso = canManageSso && typeof organization?.createEnterpriseConnection === 'function';

  const connectionsQuery = __internal_useOrganizationEnterpriseConnections({
    enabled: enabled && typeof organization?.getEnterpriseConnections === 'function',
    keepPreviousData: false,
  });

  const domainsQuery = __internal_useOrganizationDomains({
    enabled: enabled && canManageSso && typeof organization?.getDomains === 'function',
    keepPreviousData: false,
    enrollmentMode: 'enterprise_sso',
  });

  const ssoResources = useMemo(() => connectionsQuery.data ?? EMPTY_SSO_RESOURCES, [connectionsQuery.data]);

  const eligibleSsoDomains = useMemo(() => {
    const takenDomains = new Set(
      ssoResources.flatMap(connection => connection.domains.map(domain => domain.toLowerCase())),
    );
    const domainCandidates = [
      ...(domainsQuery.data ?? [])
        .filter(domain => domain.ownershipVerification?.status === 'verified')
        .map(domain => domain.name),
      ...verifiedPolicyDomains,
    ];
    const seen = new Set<string>();
    const eligible: string[] = [];

    for (const domain of domainCandidates) {
      const normalized = domain.trim().toLowerCase();
      if (!normalized || seen.has(normalized) || takenDomains.has(normalized)) {
        continue;
      }
      seen.add(normalized);
      eligible.push(normalized);
    }

    return eligible;
  }, [domainsQuery.data, ssoResources, verifiedPolicyDomains]);

  const ssoConnections = useMemo(
    () => ssoResources.map(resource => toSso(resource, canManageSso)),
    [canManageSso, ssoResources],
  );

  const retrySso = useCallback(async () => {
    await Promise.allSettled([connectionsQuery.revalidate(), domainsQuery.revalidate()]);
  }, [connectionsQuery, domainsQuery]);

  const saveSso = useCallback(
    async (values: ConnectionConfiguration, id?: string): Promise<AccessConnection> => {
      if (!canManageSso) {
        throw connectionUnavailable();
      }

      let saved: AccessConnection | undefined;

      await save(async () => {
        if (id) {
          const previous = ssoResources.find(connection => connection.id === id);
          const params = await connectionParams(values, previous);
          const updated = await connectionsQuery.updateEnterpriseConnection(id, params);
          if (!updated) {
            throw connectionUnavailable();
          }
          saved = toSso(updated, canManageSso);
        } else {
          const settingsParams = hasSsoSettings(values) ? await connectionParams(values) : undefined;
          const created = await connectionsQuery.createEnterpriseConnection({
            ...(settingsParams ?? {}),
            name: values.name,
            provider: providers[values.provider],
            domains: values.domains,
          });
          if (!created) {
            throw connectionUnavailable();
          }
          saved = toSso(created, canManageSso);
        }
        await onConnectionsMutated?.();
      });

      if (!saved) {
        throw connectionUnavailable();
      }
      return saved;
    },
    [canManageSso, connectionsQuery, onConnectionsMutated, ssoResources],
  );

  const onEnableSso = useMemo(
    () =>
      canManageSso
        ? async (id: string): Promise<AccessConnection> => {
            let enabledConnection: AccessConnection | undefined;
            await save(async () => {
              const updated = await connectionsQuery.updateEnterpriseConnection(id, { active: true });
              if (!updated) {
                throw connectionUnavailable();
              }
              await onConnectionsMutated?.();
              enabledConnection = toSso(updated, canManageSso);
            });
            if (!enabledConnection) {
              throw connectionUnavailable();
            }
            return enabledConnection;
          }
        : undefined,
    [canManageSso, connectionsQuery, onConnectionsMutated],
  );

  const onStartSsoTest = useMemo(
    () =>
      canManageSso && typeof organization?.createEnterpriseConnectionTestRun === 'function'
        ? async (id: string): Promise<string> => {
            const init = await organization.createEnterpriseConnectionTestRun(id);
            return init.url;
          }
        : undefined,
    [canManageSso, organization],
  );

  const testSso = useCallback(
    async (id: string): Promise<ConnectionTestResult> => {
      if (!organization || !canManageSso) {
        throw connectionUnavailable();
      }
      const runs = await organization.getEnterpriseConnectionTestRuns(id, { pageSize: 1 });
      const latest = runs.data[0];
      if (!latest) {
        return { success: false, pending: true };
      }
      return toSsoTestResult(latest);
    },
    [canManageSso, organization],
  );

  return {
    ssoConnections,
    ssoResources,
    canManageSso,
    canCreateSso,
    eligibleSsoDomains,
    isLoadingSso: connectionsQuery.isLoading || domainsQuery.isLoading,
    ssoError: Boolean(connectionsQuery.error || domainsQuery.error),
    retrySso,
    saveSso,
    onEnableSso,
    onStartSsoTest,
    testSso,
  };
}
