import { ClerkRuntimeError } from '@clerk/shared/error';
import {
  __experimental_useOrganizationAccessPolicies as useOrganizationAccessPolicies,
  __internal_organizationAccessPolicyCacheKeys,
  getClerkQueryClient,
  useOrganization,
  useSession,
  useUser,
} from '@clerk/shared/react';
import type {
  CreateOrganizationAccessPolicyParams,
  OrganizationAccessPolicyResource,
  OrganizationResource,
} from '@clerk/shared/types';
import { useCallback, useMemo } from 'react';

import { save } from '../../../utils/errors';
import { ORGANIZATION_PERMISSIONS } from '../../../utils/permissions';
import type { AccessPolicy } from './access.types';
import { newPolicy } from './access.utils';

function useAccessPermissions() {
  const { session } = useSession();
  return {
    canRead: session?.checkAuthorization({ permission: ORGANIZATION_PERMISSIONS.domainsRead }) ?? false,
    canManageDomains: session?.checkAuthorization({ permission: ORGANIZATION_PERMISSIONS.domainsManage }) ?? false,
    canManageSso:
      session?.checkAuthorization({ permission: ORGANIZATION_PERMISSIONS.enterpriseConnectionsManage }) ?? false,
  };
}

function isAccessDisabled(error: { errors: { code: string }[] } | null) {
  return error?.errors?.some(item => item.code === 'access_policies_not_enabled') ?? false;
}

export function useAccessPanelAvailability(organization: OrganizationResource | null | undefined) {
  const { canRead } = useAccessPermissions();
  const policies = useOrganizationAccessPolicies({ enabled: canRead, infinite: true });
  return (
    canRead &&
    typeof organization?.getAccessPolicies === 'function' &&
    !policies.isLoading &&
    !isAccessDisabled(policies.error)
  );
}

function toPolicyData({
  id,
  isDefault,
  domains,
  enrollmentMode,
  status,
  authentication,
}: OrganizationAccessPolicyResource) {
  return { id, isDefault, domains, enrollmentMode, status, authentication };
}

const enrollmentModes = {
  invitation_only: 'invitation',
  invite_automatically: 'automatic',
  join_automatically: 'automatic',
  request_access: 'request',
  blocked: 'blocked',
} as const;

const writableEnrollmentModes = {
  invitation: 'invitation_only',
  automatic: 'invite_automatically',
  request: 'request_access',
} as const;

function toEditorPolicy(
  policy: ReturnType<typeof toPolicyData>,
  canManageDomains: boolean,
  canManageSso: boolean,
): AccessPolicy {
  const { authentication } = policy;
  const isSso = policy.enrollmentMode === 'sso';
  const canEdit = isSso
    ? canManageSso
    : canManageDomains && policy.enrollmentMode !== 'blocked' && policy.enrollmentMode !== 'join_automatically';

  return {
    ...newPolicy(),
    id: policy.id,
    status: policy.status ?? 'active',
    domains: policy.domains.map(domain => ({
      name: domain.name,
      verified: domain.ownershipVerified,
      affiliationVerified: domain.affiliationVerified,
    })),
    authentication: isSso ? 'sso' : 'default',
    enrollment:
      policy.enrollmentMode === 'sso'
        ? authentication?.provisioning === 'directory'
          ? 'directory'
          : 'automatic'
        : enrollmentModes[policy.enrollmentMode],
    ssoConnectionIds: authentication?.connections.map(connection => connection.id) ?? [],
    directoryConnectionId: authentication?.directories[0]?.id ?? null,
    connectionNames: Object.fromEntries(
      [...(authentication?.connections ?? []), ...(authentication?.directories ?? [])].map(connection => [
        connection.id,
        connection.name,
      ]),
    ),
    canEdit,
  };
}

function getPolicyDirectoryIds(policy: AccessPolicy, previous?: OrganizationAccessPolicyResource['authentication']) {
  if (policy.enrollment !== 'directory') {
    return previous?.provisioning === 'jit' ? undefined : [];
  }
  const [first, ...others] = previous?.directories ?? [];
  const selected = policy.directoryConnectionId;
  if (previous?.provisioning === 'directory' && selected === (first?.id ?? null)) {
    return undefined;
  }
  return selected ? [...new Set([selected, ...others.map(directory => directory.id)])] : [];
}

export function editorPolicyParams(
  values: AccessPolicy,
  canManageDomains: boolean,
  canManageSso: boolean,
  previous?: OrganizationAccessPolicyResource['authentication'],
): CreateOrganizationAccessPolicyParams | undefined {
  const domains = values.domains.map(domain => domain.name);
  if (values.authentication === 'sso') {
    if (!canManageSso) {
      return undefined;
    }
    const provisioning = values.enrollment === 'directory' ? 'directory' : 'jit';
    return {
      domains,
      enrollmentMode: 'sso',
      status: values.status === 'active' ? 'active' : 'draft',
      authentication: {
        connectionIds: values.ssoConnectionIds,
        directoryIds: getPolicyDirectoryIds(values, previous),
        provisioning,
      },
    };
  }
  if (canManageDomains && values.enrollment !== 'directory' && values.enrollment !== 'blocked') {
    return { domains, enrollmentMode: writableEnrollmentModes[values.enrollment] };
  }
  return undefined;
}

function saveUnavailable(): ClerkRuntimeError {
  return new ClerkRuntimeError('This access policy cannot be saved.', {
    code: 'access_policy_save_unavailable',
  });
}

export function useAccessPoliciesModel() {
  const { isLoaded, organization } = useOrganization();
  const { user } = useUser();
  const { canRead, canManageDomains, canManageSso: hasSsoPermission } = useAccessPermissions();

  const policies = useOrganizationAccessPolicies({ enabled: canRead, infinite: true });

  const isHidden =
    !canRead ||
    !user ||
    !organization ||
    typeof organization.getAccessPolicies !== 'function' ||
    isAccessDisabled(policies.error);
  const isReady =
    Boolean(isLoaded && user !== undefined && !isHidden) &&
    !policies.isLoading &&
    !(policies.error && policies.data.length === 0);

  const canManageSso = Boolean(hasSsoPermission && organization?.selfServeSSOEnabled);
  const canReadDetail = typeof organization?.getAccessPolicy === 'function';

  const verifiedPolicyDomains = useMemo(
    () =>
      policies.data.flatMap(item => item.domains.filter(domain => domain.ownershipVerified).map(domain => domain.name)),
    [policies.data],
  );

  const refreshPolicies = useCallback(
    async (scope: 'list' | 'detail' | 'all', targetId?: string) => {
      if (!organization || !user) {
        return;
      }
      const detailKeys = __internal_organizationAccessPolicyCacheKeys(organization.id, user.id, targetId);
      const client = getClerkQueryClient();
      await Promise.allSettled([
        policies.revalidate(),
        scope === 'list'
          ? undefined
          : client?.invalidateQueries({
              queryKey: scope === 'all' ? detailKeys.invalidationKey : detailKeys.queryKey,
              exact: scope === 'detail',
            }),
      ]);
    },
    [organization, policies, user],
  );

  const refreshAll = useCallback(() => refreshPolicies('all'), [refreshPolicies]);

  const writePolicy = useCallback(
    async (action: () => Promise<OrganizationAccessPolicyResource>, scope: 'list' | 'detail', targetId?: string) => {
      try {
        const updated = await action();
        if (organization && user) {
          const { queryKey } = __internal_organizationAccessPolicyCacheKeys(organization.id, user.id, updated.id);
          getClerkQueryClient()?.setQueryData<OrganizationAccessPolicyResource>(queryKey, current =>
            current ? updated : undefined,
          );
        }
        return toPolicyData(updated);
      } finally {
        await refreshPolicies(scope, targetId);
      }
    },
    [organization, refreshPolicies, user],
  );

  const onSavePolicy = useCallback(
    async (values: AccessPolicy) => {
      await save(async () => {
        if (!organization || !user) {
          throw saveUnavailable();
        }
        if (values.id) {
          const cached = getClerkQueryClient()?.getQueryData<OrganizationAccessPolicyResource>(
            __internal_organizationAccessPolicyCacheKeys(organization.id, user.id, values.id).queryKey,
          );
          const listed = cached ?? policies.data.find(item => item.id === values.id);
          const target =
            listed ??
            (typeof organization.getAccessPolicy === 'function'
              ? await organization.getAccessPolicy({ policyId: values.id })
              : undefined);
          const params = editorPolicyParams(values, canManageDomains, canManageSso, target?.authentication);
          if (!target || !params) {
            throw saveUnavailable();
          }
          await writePolicy(() => target.update(params), 'detail', values.id);
          return;
        }

        const params = editorPolicyParams(values, canManageDomains, canManageSso);
        if (!params || typeof organization.createAccessPolicy !== 'function') {
          throw saveUnavailable();
        }
        await writePolicy(() => organization.createAccessPolicy(params), 'list');
      });
    },
    [canManageDomains, canManageSso, organization, policies.data, user, writePolicy],
  );

  const loadPolicy = useMemo(
    () =>
      organization && user && canReadDetail
        ? async (id: string) => {
            const { queryKey } = __internal_organizationAccessPolicyCacheKeys(organization.id, user.id, id);
            const queryFn = () => organization.getAccessPolicy({ policyId: id });
            const client = getClerkQueryClient();
            const policyData = toPolicyData(await (client ? client.query({ queryKey, queryFn }) : queryFn()));
            return toEditorPolicy(policyData, canManageDomains, canManageSso);
          }
        : undefined,
    [canManageDomains, canManageSso, canReadDetail, organization, user],
  );

  if (!isLoaded || user === undefined) {
    return { status: 'loading' as const, isReady, verifiedPolicyDomains, refreshAll };
  }
  if (isHidden) {
    return { status: 'hidden' as const, isReady, verifiedPolicyDomains, refreshAll };
  }
  if (policies.isLoading) {
    return { status: 'loading' as const, isReady, verifiedPolicyDomains, refreshAll };
  }
  if (policies.error && policies.data.length === 0) {
    return {
      status: 'error' as const,
      isReady,
      verifiedPolicyDomains,
      refreshAll,
      error: policies.error,
      retry: policies.revalidate,
    };
  }

  const defaultPolicy = policies.data.find(item => item.isDefault);
  const newPolicyAuthentication: AccessPolicy['authentication'] = canManageDomains ? 'default' : 'sso';

  return {
    status: 'ready' as const,
    isReady,
    verifiedPolicyDomains,
    refreshAll,
    canEditPolicyAuthentication: canManageSso && canManageDomains,
    policies: policies.data
      .filter(item => !item.isDefault)
      .map(item =>
        toEditorPolicy(toPolicyData(item), canReadDetail && canManageDomains, canReadDetail && canManageSso),
      ),
    defaultPolicy: defaultPolicy && toEditorPolicy(toPolicyData(defaultPolicy), canManageDomains, canManageSso),
    canCreatePolicy: (canManageDomains || canManageSso) && typeof organization.createAccessPolicy === 'function',
    newPolicyAuthentication,
    loadPolicy,
    policyListError: Boolean(policies.error),
    retryPolicies: policies.revalidate,
    loadMorePolicies: policies.hasNextPage ? policies.fetchNext : undefined,
    isLoadingMorePolicies: policies.isFetching,
    onSavePolicy,
  };
}
