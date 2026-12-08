import type { CreateOrganizationAccessPolicyParams } from '@clerk/shared/types';

import type {
  AccessConnection,
  AccessDirectoryConnection,
  AccessPolicy,
  AccessPolicyFormValues,
  AccessPolicyStatus,
  AccessSsoConnection,
  EmailPolicyEnrollmentMode,
} from './organization-profile-access-panel.types';

const DOMAIN_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function normalizeDomain(value: string): string {
  return value.trim().toLowerCase().replace(/^@/, '');
}

export function isValidDomainName(value: string): boolean {
  return DOMAIN_PATTERN.test(normalizeDomain(value));
}

function toEmailEnrollmentMode(policy?: AccessPolicy): EmailPolicyEnrollmentMode {
  if (
    policy?.enrollmentMode === 'invite_automatically' ||
    policy?.enrollmentMode === 'request_access' ||
    policy?.enrollmentMode === 'invitation_only'
  ) {
    return policy.enrollmentMode;
  }
  return 'invitation_only';
}

export function toPolicyFormValues(policy?: AccessPolicy): AccessPolicyFormValues {
  if (!policy) {
    return {
      domains: [],
      authKind: 'default',
      emailEnrollmentMode: 'invitation_only',
      ssoProvisioning: 'jit',
      connectionIds: [],
      directoryId: '',
      fallback: 'blocked',
      active: true,
    };
  }

  const isSso = policy.enrollmentMode === 'sso';
  const auth = policy.authentication;

  return {
    domains: policy.domains.map(domain => ({ ...domain })),
    authKind: isSso ? 'sso' : 'default',
    emailEnrollmentMode: toEmailEnrollmentMode(policy),
    ssoProvisioning: auth?.provisioning === 'directory' || (auth?.directories.length ?? 0) > 0 ? 'directory' : 'jit',
    connectionIds: auth?.connections.map(connection => connection.id) ?? [],
    directoryId: auth?.directories[0]?.id ?? '',
    fallback: auth?.fallback === 'request_access' ? 'request_access' : 'blocked',
    active: policy.status !== 'draft',
  };
}

export function getTakenResourceIds(policies: AccessPolicy[], currentPolicyId?: string) {
  const connectionIds = new Set<string>();
  const directoryIds = new Set<string>();
  for (const policy of policies) {
    if (policy.id === currentPolicyId || !policy.authentication) {
      continue;
    }
    for (const connection of policy.authentication.connections) {
      connectionIds.add(connection.id);
    }
    for (const directory of policy.authentication.directories) {
      directoryIds.add(directory.id);
    }
  }
  return { connectionIds, directoryIds };
}

export function getAvailableSsoConnections(
  connections: AccessConnection[],
  takenConnectionIds: Set<string>,
  selectedIds: string[],
  slotIndex?: number,
): AccessSsoConnection[] {
  const selectedElsewhere = new Set(selectedIds.filter((id, index) => id && index !== slotIndex));
  return connections.filter(
    (connection): connection is AccessSsoConnection =>
      connection.kind === 'sso' && !takenConnectionIds.has(connection.id) && !selectedElsewhere.has(connection.id),
  );
}

export function getAvailableDirectories(
  connections: AccessConnection[],
  takenDirectoryIds: Set<string>,
  selectedConnectionIds: string[],
): AccessDirectoryConnection[] {
  const selectedSet = new Set(selectedConnectionIds.filter(Boolean));
  return connections.filter(
    (connection): connection is AccessDirectoryConnection =>
      connection.kind === 'directory' &&
      !takenDirectoryIds.has(connection.id) &&
      selectedSet.has(connection.enterpriseConnectionId),
  );
}

export function selectedConnectionIds(values: AccessPolicyFormValues): string[] {
  return values.connectionIds.filter(Boolean);
}

export function hasUnverifiedOwnership(values: AccessPolicyFormValues): boolean {
  return values.domains.some(domain => !domain.ownershipVerified);
}

export function hasUnverifiedAssociation(values: AccessPolicyFormValues): boolean {
  return values.domains.some(domain => !domain.affiliationVerified);
}

export function hasInactiveSelectedConnection(
  values: AccessPolicyFormValues,
  connections: AccessConnection[],
): boolean {
  const activeById = new Map(
    connections
      .filter((connection): connection is AccessSsoConnection => connection.kind === 'sso')
      .map(connection => [connection.id, connection.active]),
  );
  return selectedConnectionIds(values).some(id => activeById.get(id) === false);
}

export function canSavePolicy(
  values: AccessPolicyFormValues,
  status: AccessPolicyStatus,
  connections: AccessConnection[],
): boolean {
  if (values.domains.length === 0) {
    return false;
  }
  if (values.authKind === 'default') {
    return true;
  }
  if (hasUnverifiedOwnership(values)) {
    return false;
  }
  const chosenConnections = selectedConnectionIds(values);
  if (chosenConnections.length === 0) {
    return false;
  }
  if (values.ssoProvisioning === 'directory' && !values.directoryId) {
    return false;
  }
  if (status === 'active' && hasInactiveSelectedConnection(values, connections)) {
    return false;
  }
  return true;
}

export function buildPolicyParams(
  values: AccessPolicyFormValues,
  status: AccessPolicyStatus,
): CreateOrganizationAccessPolicyParams {
  const domains = values.domains.map(domain => domain.name);
  if (values.authKind === 'default') {
    return {
      domains,
      enrollmentMode: values.emailEnrollmentMode,
    };
  }

  const connectionIds = selectedConnectionIds(values);
  const directoryIds = values.ssoProvisioning === 'directory' && values.directoryId ? [values.directoryId] : [];

  return {
    domains,
    enrollmentMode: 'sso',
    status,
    authentication: {
      connectionIds,
      directoryIds,
      provisioning: values.ssoProvisioning,
      connectionRequired: true,
      ...(directoryIds.length > 0 ? { fallback: values.fallback } : null),
    },
  };
}
