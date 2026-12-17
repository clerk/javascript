import type {
  DirectorySyncGroupResource,
  DirectorySyncGroupRoleMappingResource,
  DirectorySyncProvider,
  DirectorySyncResource,
  DirectorySyncStatusResource,
  DirectorySyncUserResource,
  EnterpriseConnectionTestRunResource,
  OrganizationEnterpriseConnectionProvider,
  UpdateOrganizationEnterpriseConnectionParams,
} from '@clerk/shared/types';

import type {
  AccessConnection,
  AccessDirectoryConnection,
  AccessSsoConnection,
  ConnectionTestRun,
  DirectoryGroupRoleMapping,
  DirectorySetupValues,
  SsoSetupValues,
} from './organization-profile-access-panel.types';

export function isHttpUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

export function isOidcProvider(provider: string): boolean {
  return provider.startsWith('oidc_');
}

export function isSsoMetadataValid(
  values: SsoSetupValues,
  options?: { isEditing?: boolean; hasCertificate?: boolean },
): boolean {
  if (!values.name.trim()) {
    return false;
  }
  const isEditing = options?.isEditing ?? false;
  if (isOidcProvider(values.provider)) {
    const hasSecret = isEditing || Boolean(values.clientSecret.trim());
    return (
      Boolean(values.clientId.trim() && hasSecret) &&
      (values.mode === 'metadata'
        ? isHttpUrl(values.metadataUrl)
        : [values.signOnUrl, values.tokenUrl, values.userInfoUrl].every(isHttpUrl))
    );
  }
  if (values.mode === 'file') {
    return values.metadataFile !== null;
  }
  const hasCertificate = (isEditing && Boolean(options?.hasCertificate)) || Boolean(values.certificate.trim());
  return values.mode === 'metadata'
    ? isHttpUrl(values.metadataUrl)
    : isHttpUrl(values.signOnUrl) && Boolean(values.issuer.trim() && hasCertificate);
}

export function isDirectoryConfigValid(
  values: DirectorySetupValues,
  { requiresSso = true }: { requiresSso?: boolean } = {},
): boolean {
  return (
    Boolean(values.name.trim() && (values.enterpriseConnectionId || !requiresSso)) &&
    (values.provider !== 'google' ||
      Boolean(values.serviceAccountFile && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.subjectEmail.trim())))
  );
}

export async function isServiceAccountFile(file: File): Promise<boolean> {
  try {
    const key: unknown = JSON.parse(await file.text());
    return Boolean(
      key &&
      typeof key === 'object' &&
      'type' in key &&
      key.type === 'service_account' &&
      'private_key' in key &&
      typeof key.private_key === 'string' &&
      'client_email' in key &&
      typeof key.client_email === 'string',
    );
  } catch {
    return false;
  }
}

export function connectionAttributes(kind: 'sso' | 'directory', provider: string) {
  const protocol = kind === 'directory' ? 'scim' : isOidcProvider(provider) ? 'oidc' : 'saml';
  const rows = [
    { field: 'email', scim: 'userName', oidc: 'email', saml: 'mail', expression: 'user.profile.email' },
    {
      field: 'firstName',
      scim: 'name.givenName',
      oidc: 'given_name',
      saml: 'firstName',
      expression: 'user.profile.firstName',
    },
    {
      field: 'lastName',
      scim: 'name.familyName',
      oidc: 'family_name',
      saml: 'lastName',
      expression: 'user.profile.lastName',
    },
  ] as const;

  return rows.map(row => ({
    field: row.field,
    name: row[protocol],
    expression: row.expression,
  }));
}

export async function buildSsoUpdateParams(
  values: SsoSetupValues,
): Promise<UpdateOrganizationEnterpriseConnectionParams> {
  const name = values.name.trim();
  if (isOidcProvider(values.provider)) {
    return {
      name,
      oidc: {
        clientId: values.clientId.trim(),
        clientSecret: values.clientSecret || undefined,
        ...(values.mode === 'metadata'
          ? { discoveryUrl: values.metadataUrl.trim() }
          : {
              discoveryUrl: null,
              authUrl: values.signOnUrl.trim(),
              tokenUrl: values.tokenUrl.trim(),
              userInfoUrl: values.userInfoUrl.trim(),
            }),
      },
    };
  }

  if (values.mode === 'file' && values.metadataFile) {
    return { name, saml: { idpMetadata: await values.metadataFile.text() } };
  }

  if (values.mode === 'metadata') {
    return { name, saml: { idpMetadataUrl: values.metadataUrl.trim() } };
  }

  return {
    name,
    saml: {
      idpEntityId: values.issuer.trim(),
      idpSsoUrl: values.signOnUrl.trim(),
      idpCertificates: values.certificate.trim() ? [values.certificate.trim()] : undefined,
    },
  };
}

export function toSsoTestRun(run: EnterpriseConnectionTestRunResource): ConnectionTestRun {
  const status = run.status === 'success' ? 'success' : run.status === 'pending' ? 'pending' : 'failed';
  const errorLog = run.logs.find(log => log.level === 'error') ?? run.logs[0];
  const errorTitle = status === 'failed' ? errorLog?.shortMessage : undefined;
  const errorMessage = status === 'failed' ? (errorLog?.message ?? errorLog?.shortMessage) : undefined;

  return {
    id: run.id,
    status,
    createdAt: run.createdAt?.getTime() ?? null,
    errorCode: errorLog?.code,
    errorTitle: errorTitle && errorTitle !== errorMessage ? errorTitle : undefined,
    errorMessage,
    email: run.parsedUserInfo?.emailAddress,
    firstName: run.parsedUserInfo?.firstName,
    lastName: run.parsedUserInfo?.lastName,
  };
}

export function toDirectoryTestRun({
  directory,
  groups,
  mappings = [],
  status,
  users = [],
}: {
  directory: DirectorySyncResource;
  groups: DirectorySyncGroupResource[];
  mappings?: DirectorySyncGroupRoleMappingResource[];
  status?: DirectorySyncStatusResource | null;
  users?: DirectorySyncUserResource[];
}): ConnectionTestRun {
  const groupList = groups.map(group => ({ id: group.id, name: group.displayName }));
  const roleMappings: DirectoryGroupRoleMapping[] = [...mappings]
    .sort((a, b) => a.precedence - b.precedence)
    .flatMap(mapping => (mapping.role?.key ? [{ groupId: mapping.directoryGroupId, roleKey: mapping.role.key }] : []));
  const sampleUser = users[0];
  const isPull = directory.provider === 'google' || directory.credentialsConfigured !== null;

  if (isPull) {
    if (
      directory.credentialsConfigured === false ||
      status?.lastSyncStatus === 'failed' ||
      status?.lastSyncStatus === 'cancelled'
    ) {
      return {
        id: directory.id,
        status: 'failed',
        createdAt: status?.lastSyncedAt?.getTime() ?? null,
        errorMessage: status?.lastSyncError ?? undefined,
        groups: groupList,
        roleMappings,
      };
    }

    const pending =
      !status ||
      status.lastSyncStatus === null ||
      status.lastSyncStatus === 'running' ||
      (status.lastSyncStatus === 'succeeded' &&
        (status.lastSyncChangedUserCount ?? 0) > 0 &&
        !sampleUser &&
        groupList.length === 0);

    if (pending) {
      return { id: directory.id, status: 'pending', createdAt: status?.lastSyncedAt?.getTime() ?? null };
    }

    return {
      id: directory.id,
      status: 'success',
      createdAt: status.lastSyncedAt?.getTime() ?? null,
      email: sampleUser?.identifier ?? undefined,
      firstName: sampleUser?.firstName ?? undefined,
      lastName: sampleUser?.lastName ?? undefined,
      groups: groupList,
      roleMappings,
    };
  }

  if (!sampleUser && groupList.length === 0) {
    return { id: directory.id, status: 'pending', createdAt: null };
  }

  return {
    id: directory.id,
    status: 'success',
    createdAt: directory.updatedAt?.getTime() ?? null,
    email: sampleUser?.identifier ?? undefined,
    firstName: sampleUser?.firstName ?? undefined,
    lastName: sampleUser?.lastName ?? undefined,
    groups: groupList,
    roleMappings,
  };
}

const DIRECTORY_TO_SSO_PROVIDER: Record<DirectorySyncProvider, OrganizationEnterpriseConnectionProvider> = {
  okta: 'saml_okta',
  entra: 'saml_microsoft',
  google: 'saml_google',
  custom: 'saml_custom',
};

export function directoryProviderForSso(provider: string): DirectorySyncProvider {
  switch (provider) {
    case 'saml_okta':
      return 'okta';
    case 'saml_microsoft':
      return 'entra';
    case 'saml_google':
      return 'google';
    default:
      return 'custom';
  }
}

export function findMatchingSsoConnections(
  connections: AccessConnection[],
  provider: DirectorySyncProvider,
  selectedId?: string,
): AccessSsoConnection[] {
  const expectedProvider = DIRECTORY_TO_SSO_PROVIDER[provider];
  const linkedSsoIds = new Set(
    connections
      .filter(
        (connection): connection is AccessDirectoryConnection =>
          connection.kind === 'directory' && connection.enterpriseConnectionId !== selectedId,
      )
      .map(connection => connection.enterpriseConnectionId),
  );

  return connections.filter(
    (connection): connection is AccessSsoConnection =>
      connection.kind === 'sso' &&
      !linkedSsoIds.has(connection.id) &&
      (provider === 'custom'
        ? !['saml_okta', 'saml_microsoft', 'saml_google'].includes(connection.provider)
        : connection.provider === expectedProvider),
  );
}

export function formatRunTimestamp(timestamp: number | null, locale: string): string {
  if (!timestamp) {
    return '';
  }
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(timestamp));
}

export function ssoProviderLabel(
  provider: OrganizationEnterpriseConnectionProvider,
  providers: {
    samlOkta: string;
    samlMicrosoft: string;
    samlGoogle: string;
    samlCustom: string;
    oidcCustom: string;
  },
): string {
  switch (provider) {
    case 'saml_okta':
      return providers.samlOkta;
    case 'saml_microsoft':
      return providers.samlMicrosoft;
    case 'saml_google':
      return providers.samlGoogle;
    case 'oidc_custom':
    case 'oidc_github_enterprise':
    case 'oidc_gitlab':
      return providers.oidcCustom;
    case 'saml_custom':
      return providers.samlCustom;
  }
}

export function directoryProviderLabel(
  provider: DirectorySyncProvider,
  providers: {
    samlOkta: string;
    samlMicrosoft: string;
    samlGoogle: string;
    customDirectory: string;
  },
): string {
  switch (provider) {
    case 'okta':
      return providers.samlOkta;
    case 'entra':
      return providers.samlMicrosoft;
    case 'google':
      return providers.samlGoogle;
    case 'custom':
      return providers.customDirectory;
  }
}
