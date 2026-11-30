import type {
  DirectorySyncGroupResource,
  DirectorySyncGroupRoleMappingResource,
  DirectorySyncProvider,
  DirectorySyncResource,
  DirectorySyncStatusResource,
  DirectorySyncUserResource,
  EnterpriseConnectionResource,
  EnterpriseConnectionTestRunResource,
  OrganizationEnterpriseConnectionProvider,
  UpdateOrganizationEnterpriseConnectionParams,
} from '@clerk/shared/types';

import type { AccessConnection, AccessProvider, ConnectionConfiguration, ConnectionTestResult } from './access.types';
import { newConnection } from './access.utils';

export const providers: Record<AccessProvider, OrganizationEnterpriseConnectionProvider> = {
  okta: 'saml_okta',
  entra: 'saml_microsoft',
  google: 'saml_google',
  saml: 'saml_custom',
  oidc: 'oidc_custom',
};

export const providerNames: AccessProvider[] = ['okta', 'entra', 'google', 'saml', 'oidc'];

const apiProviderMap: Record<string, AccessProvider> = {
  saml_okta: 'okta',
  saml_microsoft: 'entra',
  saml_google: 'google',
  saml_custom: 'saml',
  oidc_custom: 'oidc',
  oidc_github_enterprise: 'oidc',
  oidc_gitlab: 'oidc',
};

const directoryProviderMap: Record<DirectorySyncProvider, AccessProvider> = {
  okta: 'okta',
  entra: 'entra',
  google: 'google',
  custom: 'saml',
};

const ssoConfigKeys = [
  'mode',
  'metadataUrl',
  'metadataFile',
  'signOnUrl',
  'issuer',
  'certificate',
  'clientId',
  'clientSecret',
  'tokenUrl',
  'userInfoUrl',
] as const;

export function toAccessProvider(provider: string): AccessProvider {
  return apiProviderMap[provider] ?? (provider.startsWith('oidc_') ? 'oidc' : 'saml');
}

function toSsoMode(resource: EnterpriseConnectionResource): ConnectionConfiguration['mode'] {
  if (resource.samlConnection) {
    if (resource.samlConnection.idpMetadataUrl) {
      return 'metadata';
    }
    if (resource.samlConnection.idpMetadata) {
      return 'file';
    }
    if (
      resource.samlConnection.idpSsoUrl ||
      resource.samlConnection.idpEntityId ||
      resource.samlConnection.idpCertificate
    ) {
      return 'manual';
    }
    return 'metadata';
  }

  if (resource.oauthConfig) {
    if (resource.oauthConfig.discoveryUrl) {
      return 'metadata';
    }
    if (resource.oauthConfig.authUrl || resource.oauthConfig.tokenUrl || resource.oauthConfig.userInfoUrl) {
      return 'manual';
    }
  }

  return 'metadata';
}

export function toSso(resource: EnterpriseConnectionResource, canManage: boolean): AccessConnection {
  const { samlConnection: saml, oauthConfig: oidc } = resource;

  return {
    id: resource.id,
    kind: 'sso',
    status: resource.active ? 'active' : 'inactive',
    canManage,
    signOnUrl: saml?.acsUrl,
    audience: saml?.spEntityId,
    redirectUri: oidc?.redirectUri,
    configuration: {
      ...newConnection(),
      name: resource.name,
      provider: toAccessProvider(resource.provider),
      mode: toSsoMode(resource),
      domains: resource.domains,
      metadataUrl: saml?.idpMetadataUrl || oidc?.discoveryUrl || '',
      signOnUrl: saml?.idpSsoUrl || oidc?.authUrl || '',
      issuer: saml?.idpEntityId ?? '',
      certificate: saml?.idpCertificate ?? '',
      clientId: oidc?.clientId ?? '',
      tokenUrl: oidc?.tokenUrl ?? '',
      userInfoUrl: oidc?.userInfoUrl ?? '',
    },
  };
}

export function toGroupRoleRecord(mappings: DirectorySyncGroupRoleMappingResource[]): Record<string, string> {
  const groupRoles: Record<string, string> = {};
  for (const mapping of mappings) {
    if (mapping.role?.key) {
      groupRoles[mapping.directoryGroupId] = mapping.role.key;
    }
  }
  return groupRoles;
}

export function toDirectory(
  resource: DirectorySyncResource,
  sso?: EnterpriseConnectionResource,
  options?: {
    canManage?: boolean;
    mappings?: DirectorySyncGroupRoleMappingResource[];
  },
): AccessConnection {
  return {
    id: resource.id,
    kind: 'directory',
    status: resource.enabled ? 'active' : 'inactive',
    endpointUrl: resource.endpointUrl,
    token: resource.apiKey ?? undefined,
    canManage: options?.canManage,
    configuration: {
      ...newConnection(),
      name: resource.name,
      provider: directoryProviderMap[resource.provider],
      ssoConnectionId: resource.enterpriseConnectionId,
      directoryAttributeMapping: resource.attributeMapping,
      groupRoles: options?.mappings ? toGroupRoleRecord(options.mappings) : {},
      syncGroups: resource.groupRoleMappingEnabled,
      enabled: resource.enabled,
      domains: sso?.domains ?? [],
    },
  };
}

export function hasSsoSettings(values: ConnectionConfiguration): boolean {
  return Boolean(
    values.metadataUrl ||
    values.metadataFile ||
    values.signOnUrl ||
    values.issuer ||
    values.certificate ||
    values.clientId ||
    values.clientSecret ||
    values.tokenUrl ||
    values.userInfoUrl,
  );
}

export async function connectionParams(
  values: ConnectionConfiguration,
  previous?: EnterpriseConnectionResource,
): Promise<UpdateOrganizationEnterpriseConnectionParams> {
  const { name, provider, mode } = values;

  if (previous) {
    const original = toSso(previous, true).configuration;
    if (ssoConfigKeys.every(key => values[key] === original[key])) {
      return { name };
    }
  }

  if (provider === 'oidc') {
    return {
      name,
      oidc: {
        clientId: values.clientId,
        clientSecret: values.clientSecret || undefined,
        ...(mode === 'metadata'
          ? { discoveryUrl: values.metadataUrl }
          : {
              discoveryUrl: null,
              authUrl: values.signOnUrl,
              tokenUrl: values.tokenUrl,
              userInfoUrl: values.userInfoUrl,
            }),
      },
    };
  }

  if (mode === 'file' && values.metadataFile) {
    return { name, saml: { idpMetadata: await values.metadataFile.text() } };
  }

  if (mode === 'metadata') {
    return { name, saml: { idpMetadataUrl: values.metadataUrl } };
  }

  const certificateChanged = values.certificate !== previous?.samlConnection?.idpCertificate;
  return {
    name,
    saml: {
      idpEntityId: values.issuer,
      idpSsoUrl: values.signOnUrl,
      idpCertificates: certificateChanged && values.certificate ? [values.certificate] : undefined,
    },
  };
}

export function toSsoTestResult(run: EnterpriseConnectionTestRunResource): ConnectionTestResult {
  if (run.status === 'pending') {
    return {
      id: run.id,
      createdAt: run.createdAt?.getTime(),
      success: false,
      pending: true,
    };
  }

  if (run.status === 'success') {
    return {
      id: run.id,
      createdAt: run.createdAt?.getTime(),
      success: true,
      email: run.parsedUserInfo?.emailAddress,
      firstName: run.parsedUserInfo?.firstName,
      lastName: run.parsedUserInfo?.lastName,
    };
  }

  const errorLog = run.logs.find(log => log.level === 'error') ?? run.logs[0];
  const failureMessage = errorLog?.message ?? errorLog?.shortMessage ?? undefined;

  return {
    id: run.id,
    createdAt: run.createdAt?.getTime(),
    success: false,
    ...(failureMessage ? { failureMessage } : {}),
  };
}

function toPullDirectoryTestResult({
  directory,
  status,
  sampleUser,
  groupIds,
  groupNames,
  groupRoles,
}: {
  directory: DirectorySyncResource;
  status?: DirectorySyncStatusResource | null;
  sampleUser?: DirectorySyncUserResource;
  groupIds: string[];
  groupNames: Record<string, string>;
  groupRoles: Record<string, string>;
}): ConnectionTestResult {
  if (directory.credentialsConfigured === false) {
    return {
      id: directory.id,
      success: false,
      ...(status?.lastSyncError ? { failureMessage: status.lastSyncError } : {}),
      groups: groupIds,
      groupNames,
      groupRoles,
    };
  }

  if (status?.lastSyncStatus === 'failed' || status?.lastSyncStatus === 'cancelled') {
    return {
      id: directory.id,
      createdAt: status.lastSyncedAt?.getTime(),
      success: false,
      ...(status.lastSyncError ? { failureMessage: status.lastSyncError } : {}),
      groups: groupIds,
      groupNames,
      groupRoles,
    };
  }

  const awaitingSync =
    !status ||
    status.lastSyncStatus === null ||
    status.lastSyncStatus === 'running' ||
    (status.lastSyncStatus === 'succeeded' &&
      (status.lastSyncChangedUserCount ?? 0) > 0 &&
      !sampleUser &&
      groupIds.length === 0);

  if (awaitingSync) {
    return {
      id: directory.id,
      createdAt: status?.lastSyncedAt?.getTime(),
      success: false,
      pending: true,
    };
  }

  return {
    id: directory.id,
    createdAt: status.lastSyncedAt?.getTime(),
    success: true,
    email: sampleUser?.identifier ?? undefined,
    firstName: sampleUser?.firstName ?? undefined,
    lastName: sampleUser?.lastName ?? undefined,
    groups: groupIds,
    groupNames,
    groupRoles,
  };
}

export function toDirectoryTestResult(params: {
  directory: DirectorySyncResource;
  groups: DirectorySyncGroupResource[];
  mappings?: DirectorySyncGroupRoleMappingResource[];
  status?: DirectorySyncStatusResource | null;
  users?: DirectorySyncUserResource[];
}): ConnectionTestResult {
  const { directory, groups, mappings = [], status, users = [] } = params;
  const groupIds = groups.map(group => group.id);
  const groupNames = Object.fromEntries(groups.map(group => [group.id, group.displayName]));
  const groupRoles = toGroupRoleRecord(mappings);
  const sampleUser = users[0];
  const isPullDirectory = directory.provider === 'google' || directory.credentialsConfigured !== null;

  if (isPullDirectory) {
    return toPullDirectoryTestResult({
      directory,
      status,
      sampleUser,
      groupIds,
      groupNames,
      groupRoles,
    });
  }

  if (!sampleUser && groupIds.length === 0) {
    return {
      id: directory.id,
      success: false,
      pending: true,
    };
  }

  return {
    id: directory.id,
    createdAt: directory.updatedAt?.getTime(),
    success: true,
    email: sampleUser?.identifier ?? undefined,
    firstName: sampleUser?.firstName ?? undefined,
    lastName: sampleUser?.lastName ?? undefined,
    groups: groupIds,
    groupNames,
    groupRoles,
  };
}
