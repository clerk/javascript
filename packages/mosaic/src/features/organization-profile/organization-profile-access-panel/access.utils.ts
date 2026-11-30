import type {
  AccessConnection,
  AccessPolicy,
  AccessProvider,
  ConnectionConfiguration,
  ConnectionKind,
} from './access.types';

export function newPolicy(): AccessPolicy {
  return {
    id: '',
    status: 'draft',
    domains: [],
    authentication: 'default',
    ssoConnectionIds: [],
    enrollment: 'invitation',
    directoryConnectionId: null,
  };
}

export function newConnection(): ConnectionConfiguration {
  return {
    name: '',
    provider: 'okta',
    mode: 'metadata',
    metadataUrl: '',
    metadataFile: null,
    signOnUrl: '',
    issuer: '',
    certificate: '',
    clientId: '',
    clientSecret: '',
    tokenUrl: '',
    userInfoUrl: '',
    ssoConnectionId: '',
    groupRoles: {},
    serviceAccountFile: null,
    subjectEmail: '',
    syncGroups: false,
  };
}

function hasValidDirectoryLink(policy: AccessPolicy, connections: AccessConnection[]) {
  if (policy.enrollment !== 'directory') {
    return true;
  }
  const directory = connections.find(c => c.id === policy.directoryConnectionId && c.kind === 'directory');
  return Boolean(directory && policy.ssoConnectionIds.includes(directory.configuration.ssoConnectionId));
}

export function canSaveDraftPolicy(policy: AccessPolicy, connections: AccessConnection[]) {
  if (policy.domains.length === 0) {
    return false;
  }
  if (policy.authentication === 'default') {
    return policy.enrollment !== 'directory' && policy.enrollment !== 'blocked';
  }
  return (
    policy.domains.every(domain => domain.verified) &&
    (policy.ssoConnectionIds.length > 0 || Boolean(policy.directoryConnectionId)) &&
    policy.ssoConnectionIds.every(id => connections.some(c => c.id === id && c.kind === 'sso')) &&
    hasValidDirectoryLink(policy, connections)
  );
}

export function canActivatePolicy(policy: AccessPolicy, connections: AccessConnection[]) {
  if (!canSaveDraftPolicy(policy, connections)) {
    return false;
  }
  if (policy.authentication !== 'sso') {
    return true;
  }
  return (
    policy.ssoConnectionIds.length > 0 &&
    policy.ssoConnectionIds.every(id =>
      connections.some(c => c.id === id && c.kind === 'sso' && c.status !== 'inactive'),
    )
  );
}

export function attachConnection(policy: AccessPolicy, connection: AccessConnection): AccessPolicy {
  if (connection.kind === 'sso') {
    return { ...policy, ssoConnectionIds: [...new Set([...policy.ssoConnectionIds, connection.id])] };
  }
  const parentId = connection.configuration.ssoConnectionId;
  return {
    ...policy,
    directoryConnectionId: connection.id,
    ssoConnectionIds: parentId ? [...new Set([...policy.ssoConnectionIds, parentId])] : policy.ssoConnectionIds,
  };
}

export function isDomain(value: string) {
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(value);
}

export function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function isConnectionConfigured(values: ConnectionConfiguration) {
  if (!values.name.trim()) {
    return false;
  }
  if (values.provider === 'oidc') {
    return (
      Boolean(values.clientId.trim() && values.clientSecret.trim()) &&
      (values.mode === 'metadata'
        ? isHttpsUrl(values.metadataUrl)
        : [values.signOnUrl, values.tokenUrl, values.userInfoUrl].every(isHttpsUrl))
    );
  }
  if (values.mode === 'file') {
    return values.metadataFile !== null;
  }
  return values.mode === 'metadata'
    ? isHttpsUrl(values.metadataUrl)
    : isHttpsUrl(values.signOnUrl) && Boolean(values.issuer.trim() && values.certificate.trim());
}

export function isDirectoryConfigured(values: ConnectionConfiguration) {
  return (
    Boolean(values.name.trim() && values.ssoConnectionId) &&
    (values.provider !== 'google' ||
      Boolean(values.serviceAccountFile && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.subjectEmail)))
  );
}

export async function isServiceAccountFile(file: File) {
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

export function connectionAttributes(kind: ConnectionKind, provider: AccessProvider) {
  const protocol = kind === 'directory' ? 'scim' : provider === 'oidc' ? 'oidc' : 'saml';
  const attributes = [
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
  return attributes.map(attribute => ({
    field: attribute.field,
    name: attribute[protocol],
    expression: attribute.expression,
  }));
}
