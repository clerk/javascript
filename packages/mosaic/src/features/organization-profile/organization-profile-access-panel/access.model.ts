import { useCallback, useMemo } from 'react';

import type { AccessData } from './access.types';
import { useAccessDirectoryConnectionsModel } from './access-directory-connections.model';
import { useAccessDomainVerificationModel } from './access-domains.model';
import { useAccessPoliciesModel } from './access-policies.model';
import { useAccessSsoConnectionsModel } from './access-sso-connections.model';

const EMPTY_DOMAINS: string[] = [];

export function useAccessPanelModel({
  directoryParentId = null,
  onManageDirectory,
  sessionVerifiedDomains = EMPTY_DOMAINS,
  onDomainVerified,
}: {
  directoryParentId?: string | null;
  onManageDirectory?: (parentId: string | null) => void;
  sessionVerifiedDomains?: string[];
  onDomainVerified?: (domain: string) => void;
} = {}) {
  const policies = useAccessPoliciesModel();
  const domains = useAccessDomainVerificationModel({
    onDomainVerified,
    onVerificationAttempted: policies.refreshAll,
  });

  const verifiedPolicyDomains = useMemo(
    () => [...policies.verifiedPolicyDomains, ...sessionVerifiedDomains],
    [policies.verifiedPolicyDomains, sessionVerifiedDomains],
  );

  const sso = useAccessSsoConnectionsModel({
    enabled: policies.isReady,
    verifiedPolicyDomains,
    onConnectionsMutated: policies.refreshAll,
  });

  const directories = useAccessDirectoryConnectionsModel({
    enabled: policies.isReady,
    ssoResources: sso.ssoResources,
    selectedParentId: directoryParentId,
    onSelectParentId: onManageDirectory,
    onConnectionsMutated: policies.refreshAll,
  });

  const retryConnections = useCallback(async () => {
    await Promise.allSettled([sso.retrySso(), directories.retryDirectories()]);
  }, [directories, sso]);

  if (policies.status !== 'ready') {
    return policies;
  }

  const connections = [...sso.ssoConnections, ...directories.directoryConnections];

  const data: AccessData = {
    canEditPolicyAuthentication: policies.canEditPolicyAuthentication,
    policies: policies.policies,
    defaultPolicy: policies.defaultPolicy,
    connections,
    roles: directories.roles,
    defaultRoleKey: directories.defaultRoleKey,
    canCreateSso: sso.canCreateSso,
    canCreateDirectory: directories.canCreateDirectory,
    canManageDirectoryRoles: directories.canManageDirectoryRoles,
    eligibleSsoDomains: sso.eligibleSsoDomains,
    isLoadingConnections: sso.isLoadingSso || directories.isLoadingDirectories,
    connectionLoadError: sso.ssoError || directories.directoryError,
    retryConnections,
    onManageDirectory: directories.onManageDirectory,
    onSaveSso: sso.saveSso,
    onEnableSso: sso.onEnableSso,
    onStartSsoTest: sso.onStartSsoTest,
    onTestSso: sso.testSso,
    onConfigureDirectory: directories.configureDirectory,
    onSaveDirectory: directories.saveDirectory,
    onTestDirectory: directories.testDirectory,
    onRotateDirectoryToken: directories.rotateDirectoryToken,
    directoryReadyToRotate: directories.directoryReadyToRotate,
    canCreatePolicy: policies.canCreatePolicy,
    newPolicyAuthentication: policies.newPolicyAuthentication,
    loadPolicy: policies.loadPolicy,
    policyListError: policies.policyListError,
    retryPolicies: policies.retryPolicies,
    loadMorePolicies: policies.loadMorePolicies,
    isLoadingMorePolicies: policies.isLoadingMorePolicies,
    onSavePolicy: policies.onSavePolicy,
    onPrepareDomain: domains.onPrepareDomain,
    onVerifyDomain: domains.onVerifyDomain,
  };

  return { status: 'ready' as const, data };
}
