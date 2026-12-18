import { Button } from '@clerk/mosaic/components/button';
import { AccessPanelContent } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/organization-profile-access-panel';
import type {
  AccessDirectoryConnection,
  AccessPanelData,
  AccessPolicy,
  AccessPolicyFormValues,
  AccessPolicyStatus,
  AccessSsoConnection,
  ConnectionTestRun,
  DirectoryGroupRoleMapping,
  DirectoryManageModel,
  DirectorySetupModel,
  PolicyManageModel,
  SsoManageConnection,
  SsoManageModel,
  SsoSetupModel,
} from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/organization-profile-access-panel.types';
import { space } from '@clerk/mosaic/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';

import type { StoryMeta } from '@/lib/types';

const styles = stylex.create({
  loadingStack: {
    display: 'flex',
    flexDirection: 'column',
    gap: space['4'],
  },
});

export { default as __source } from './organization-profile-access-panel.stories?raw';

export const meta: StoryMeta = {
  group: 'Organization Profile',
  status: 'wip',
  title: 'OrganizationProfileAccessPanel',
  label: 'Access panel',
  navigation: { category: 'Panels' },
  source:
    'packages/mosaic/src/features/organization-profile/organization-profile-access-panel/organization-profile-access-panel.tsx',
};

const noop = () => {};

const ssoConnections: AccessSsoConnection[] = [
  {
    kind: 'sso',
    id: 'ent_okta_1',
    name: 'Okta Workforce',
    provider: 'saml_okta',
    active: true,
    logoPublicUrl: null,
    canManage: true,
  },
  {
    kind: 'sso',
    id: 'ent_entra_1',
    name: 'Microsoft Entra ID',
    provider: 'saml_microsoft',
    active: false,
    logoPublicUrl: null,
    canManage: true,
  },
  {
    kind: 'sso',
    id: 'ent_google_1',
    name: 'Google Workspace',
    provider: 'saml_google',
    active: true,
    logoPublicUrl: null,
    canManage: true,
  },
  {
    kind: 'sso',
    id: 'ent_oidc_1',
    name: 'Custom OIDC',
    provider: 'oidc_custom',
    active: true,
    logoPublicUrl: null,
    canManage: true,
  },
];

const directoryConnections: AccessDirectoryConnection[] = [
  {
    kind: 'directory',
    id: 'dir_scim_1',
    name: 'Engineering directory',
    provider: 'okta',
    enabled: true,
    paused: false,
    canManage: true,
  },
  {
    kind: 'directory',
    id: 'dir_google_1',
    name: 'Google Workspace directory',
    provider: 'google',
    enabled: true,
    paused: true,
    canManage: true,
  },
];

const extraDirectoryConnections: AccessDirectoryConnection[] = [
  ...directoryConnections,
  {
    kind: 'directory',
    id: 'dir_entra_1',
    name: 'Entra ID directory',
    provider: 'entra',
    enabled: false,
    paused: false,
    canManage: true,
  },
];

const defaultPolicy: AccessPolicy = {
  id: 'policy_default',
  isDefault: true,
  domains: [],
  enrollmentMode: 'invitation_only',
  status: null,
  authentication: null,
  canEdit: false,
};

const activePolicies: AccessPolicy[] = [
  {
    id: 'policy_acme',
    isDefault: false,
    domains: [{ name: 'acme.com', affiliationVerified: true, ownershipVerified: true }],
    enrollmentMode: 'sso',
    status: 'active',
    authentication: {
      connections: [{ id: 'ent_okta_1', name: 'Okta Workforce', active: true }],
      directories: [{ id: 'dir_scim_1', name: 'Engineering directory' }],
      provisioning: 'directory',
      connectionRequired: true,
      fallback: 'blocked',
    },
    canEdit: true,
  },
  {
    id: 'policy_subsidiary',
    isDefault: false,
    domains: [{ name: 'acme.io', affiliationVerified: true, ownershipVerified: true }],
    enrollmentMode: 'invite_automatically',
    status: 'active',
    authentication: null,
    canEdit: true,
  },
  defaultPolicy,
];

const draftPolicies: AccessPolicy[] = [
  {
    id: 'policy_draft',
    isDefault: false,
    domains: [{ name: 'staging.acme.com', affiliationVerified: false, ownershipVerified: false }],
    enrollmentMode: 'sso',
    status: 'draft',
    authentication: {
      connections: [{ id: 'ent_entra_1', name: 'Microsoft Entra ID', active: false }],
      directories: [],
      provisioning: 'jit',
      connectionRequired: true,
      fallback: null,
    },
    canEdit: true,
  },
];

const extraActivePolicies: AccessPolicy[] = [
  ...activePolicies.slice(0, 2),
  {
    id: 'policy_eu',
    isDefault: false,
    domains: [{ name: 'eu.acme.com', affiliationVerified: true, ownershipVerified: true }],
    enrollmentMode: 'sso',
    status: 'active',
    authentication: {
      connections: [{ id: 'ent_oidc_1', name: 'Custom OIDC', active: true }],
      directories: [],
      provisioning: 'jit',
      connectionRequired: true,
      fallback: null,
    },
    canEdit: true,
  },
  {
    id: 'policy_apac',
    isDefault: false,
    domains: [{ name: 'apac.acme.com', affiliationVerified: true, ownershipVerified: true }],
    enrollmentMode: 'request_access',
    status: 'active',
    authentication: null,
    canEdit: true,
  },
  defaultPolicy,
];

const extraDraftPolicies: AccessPolicy[] = [
  ...draftPolicies,
  {
    id: 'policy_draft_2',
    isDefault: false,
    domains: [{ name: 'sandbox.acme.com', affiliationVerified: false, ownershipVerified: false }],
    enrollmentMode: 'sso',
    status: 'draft',
    authentication: {
      connections: [{ id: 'ent_okta_1', name: 'Okta Workforce', active: true }],
      directories: [],
      provisioning: 'jit',
      connectionRequired: true,
      fallback: null,
    },
    canEdit: true,
  },
  {
    id: 'policy_draft_3',
    isDefault: false,
    domains: [{ name: 'qa.acme.com', affiliationVerified: false, ownershipVerified: false }],
    enrollmentMode: 'sso',
    status: 'draft',
    authentication: {
      connections: [{ id: 'ent_oidc_1', name: 'Custom OIDC', active: true }],
      directories: [],
      provisioning: 'jit',
      connectionRequired: false,
      fallback: null,
    },
    canEdit: true,
  },
];

interface StorySsoRecord extends SsoManageConnection {
  hasMetadataFile: boolean;
  hasClientSecret: boolean;
}

interface StoryDirectoryRecord {
  syncGroups: boolean;
  roleMappings: DirectoryGroupRoleMapping[];
  credentialsConfigured: boolean | null;
  groups: Array<{ id: string; name: string }>;
  testRun: ConnectionTestRun | null;
}

const sampleDirectoryGroups: Array<{ id: string; name: string }> = [
  { id: 'grp_leads', name: 'Engineering Leads' },
  { id: 'grp_eng', name: 'Engineering' },
  { id: 'grp_fin', name: 'Finance' },
  { id: 'grp_contractors', name: 'Contractors' },
];

const initialDirectoryDetails: Record<string, StoryDirectoryRecord> = {
  dir_scim_1: {
    syncGroups: true,
    roleMappings: [
      { groupId: 'grp_leads', roleKey: 'org:admin' },
      { groupId: 'grp_eng', roleKey: 'org:member' },
    ],
    credentialsConfigured: null,
    groups: sampleDirectoryGroups,
    testRun: {
      id: 'dir_test_dir_scim_1',
      status: 'success',
      createdAt: Date.UTC(2026, 2, 16, 17, 10),
      email: 'ada@acme-corp.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
    },
  },
  dir_google_1: {
    syncGroups: true,
    roleMappings: [
      { groupId: 'grp_leads', roleKey: 'org:admin' },
      { groupId: 'grp_eng', roleKey: 'org:member' },
    ],
    credentialsConfigured: true,
    groups: sampleDirectoryGroups,
    testRun: {
      id: 'dir_test_dir_google_1',
      status: 'success',
      createdAt: Date.UTC(2026, 2, 16, 17, 10),
      email: 'ada@acme-corp.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
    },
  },
};

const initialSsoDetails: StorySsoRecord[] = [
  {
    id: 'ent_okta_1',
    provider: 'saml_okta',
    name: 'Okta Workforce',
    acsUrl: 'https://clerk.acme.com/v1/saml/acs/ent_okta_1',
    spEntityId: 'https://clerk.acme.com/v1/saml/metadata/ent_okta_1',
    active: true,
    mode: 'metadata',
    metadataUrl: 'https://idp.acme.com/app/okta/metadata.xml',
    signOnUrl: '',
    tokenUrl: '',
    userInfoUrl: '',
    issuer: '',
    hasCertificate: true,
    clientId: '',
    hasMetadataFile: false,
    hasClientSecret: false,
  },
  {
    id: 'ent_entra_1',
    provider: 'saml_microsoft',
    name: 'Microsoft Entra ID',
    acsUrl: 'https://clerk.acme.com/v1/saml/acs/ent_entra_1',
    spEntityId: 'https://clerk.acme.com/v1/saml/metadata/ent_entra_1',
    active: false,
    mode: 'metadata',
    metadataUrl: 'https://login.microsoftonline.com/tenant/federationmetadata/2007-06/federationmetadata.xml',
    signOnUrl: '',
    tokenUrl: '',
    userInfoUrl: '',
    issuer: '',
    hasCertificate: true,
    clientId: '',
    hasMetadataFile: false,
    hasClientSecret: false,
  },
  {
    id: 'ent_google_1',
    provider: 'saml_google',
    name: 'Google Workspace',
    acsUrl: 'https://clerk.acme.com/v1/saml/acs/ent_google_1',
    spEntityId: 'https://clerk.acme.com/v1/saml/metadata/ent_google_1',
    active: true,
    mode: 'metadata',
    metadataUrl: 'https://accounts.google.com/o/saml2/idp?idpid=acme',
    signOnUrl: '',
    tokenUrl: '',
    userInfoUrl: '',
    issuer: '',
    hasCertificate: true,
    clientId: '',
    hasMetadataFile: false,
    hasClientSecret: false,
  },
  {
    id: 'ent_oidc_1',
    provider: 'oidc_custom',
    name: 'Custom OIDC',
    redirectUri: 'https://clerk.acme.com/v1/oauth_callback/ent_oidc_1',
    active: true,
    mode: 'metadata',
    metadataUrl: 'https://oidc.acme.com/.well-known/openid-configuration',
    signOnUrl: '',
    tokenUrl: '',
    userInfoUrl: '',
    issuer: '',
    hasCertificate: false,
    clientId: 'clerk_client_123',
    hasMetadataFile: false,
    hasClientSecret: true,
  },
];

function isStoryOidcProvider(provider: string): boolean {
  return provider.startsWith('oidc_');
}

function normalizeStoryDomain(value: string): string {
  return value.trim().toLowerCase().replace(/^@/, '');
}

function validateSsoCanActivate(connection: StorySsoRecord): string | null {
  if (isStoryOidcProvider(connection.provider)) {
    const hasEndpoints =
      connection.metadataUrl.trim().length > 0 ||
      (connection.signOnUrl.trim().length > 0 && connection.tokenUrl.trim().length > 0);
    if (!connection.clientId.trim() || !hasEndpoints) {
      return 'Complete the OIDC provider configuration before enabling this connection.';
    }
    return null;
  }

  const hasManual =
    connection.signOnUrl.trim().length > 0 && connection.issuer.trim().length > 0 && connection.hasCertificate;
  if (!connection.metadataUrl.trim() && !connection.hasMetadataFile && !hasManual) {
    return 'Complete the SAML metadata configuration before enabling this connection.';
  }
  return null;
}

function applyStorySsoSettings(
  current: StorySsoRecord,
  values: {
    name: string;
    mode: StorySsoRecord['mode'];
    metadataUrl: string;
    metadataFile: File | null;
    signOnUrl: string;
    tokenUrl: string;
    userInfoUrl: string;
    issuer: string;
    certificate: string;
    clientId: string;
    clientSecret: string;
  },
): StorySsoRecord {
  const name = values.name.trim() || current.name;
  if (isStoryOidcProvider(current.provider)) {
    const hasClientSecret = current.hasClientSecret || Boolean(values.clientSecret.trim());
    if (values.mode === 'metadata') {
      return {
        ...current,
        name,
        mode: 'metadata',
        metadataUrl: values.metadataUrl.trim(),
        signOnUrl: '',
        tokenUrl: '',
        userInfoUrl: '',
        clientId: values.clientId.trim(),
        hasClientSecret,
      };
    }
    return {
      ...current,
      name,
      mode: 'manual',
      metadataUrl: '',
      signOnUrl: values.signOnUrl.trim(),
      tokenUrl: values.tokenUrl.trim(),
      userInfoUrl: values.userInfoUrl.trim(),
      clientId: values.clientId.trim(),
      hasClientSecret,
    };
  }

  if (values.mode === 'metadata') {
    return {
      ...current,
      name,
      mode: 'metadata',
      metadataUrl: values.metadataUrl.trim(),
      signOnUrl: '',
      issuer: '',
      hasMetadataFile: false,
    };
  }
  if (values.mode === 'file') {
    return {
      ...current,
      name,
      mode: 'file',
      metadataUrl: '',
      signOnUrl: '',
      issuer: '',
      hasMetadataFile: current.hasMetadataFile || Boolean(values.metadataFile),
    };
  }
  return {
    ...current,
    name,
    mode: 'manual',
    metadataUrl: '',
    signOnUrl: values.signOnUrl.trim(),
    issuer: values.issuer.trim(),
    hasCertificate: current.hasCertificate || Boolean(values.certificate.trim()),
    hasMetadataFile: false,
  };
}

function buildStorySsoRuns(count: number): ConnectionTestRun[] {
  if (count <= 0) {
    return [];
  }
  const failedRun: ConnectionTestRun = {
    id: 'run_failed',
    status: 'failed',
    createdAt: Date.UTC(2026, 2, 16, 17, 4),
    errorCode: 'saml_user_attribute_missing',
    errorTitle: 'Missing required email attribute',
    errorMessage: 'The SAML response did not contain the required mail attribute.',
    firstName: 'Ada',
    lastName: 'Lovelace',
  };
  if (count === 1) {
    return [failedRun];
  }
  return [
    {
      id: 'run_passed',
      status: 'success',
      createdAt: Date.UTC(2026, 2, 16, 17, 6),
      email: 'ada@acme-corp.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
    },
    failedRun,
  ];
}

function useStoryAccessPanelState({
  initialActivePolicies,
  initialDraftPolicies,
  initialSsoItems,
  initialDirectoryItems,
  initialOwnedDomains,
}: {
  initialActivePolicies: AccessPolicy[];
  initialDraftPolicies: AccessPolicy[];
  initialSsoItems: AccessSsoConnection[];
  initialDirectoryItems: AccessDirectoryConnection[];
  initialOwnedDomains: string[];
}): {
  activeList: AccessPolicy[];
  draftList: AccessPolicy[];
  ssoItems: AccessSsoConnection[];
  directoryItems: AccessDirectoryConnection[];
  policyManage: PolicyManageModel;
  ssoSetup: SsoSetupModel;
  ssoManage: SsoManageModel;
  directorySetup: DirectorySetupModel;
  directoryManage: DirectoryManageModel;
} {
  const nextIdRef = useRef(1);
  const allocateId = (prefix: string) => {
    const next = nextIdRef.current;
    nextIdRef.current += 1;
    return `${prefix}_${next}`;
  };

  const [activeList, setActiveList] = useState<AccessPolicy[]>(initialActivePolicies);
  const [draftList, setDraftList] = useState<AccessPolicy[]>(initialDraftPolicies);
  const [ssoItems, setSsoItems] = useState<AccessSsoConnection[]>(initialSsoItems);
  const [directoryItems, setDirectoryItems] = useState<AccessDirectoryConnection[]>(initialDirectoryItems);
  const [ownedDomains, setOwnedDomains] = useState<string[]>(initialOwnedDomains.map(normalizeStoryDomain));
  const [ssoRefreshCounts, setSsoRefreshCounts] = useState<Record<string, number>>({});
  const [directoryDetails, setDirectoryDetails] = useState<Record<string, StoryDirectoryRecord>>(() => {
    const initial: Record<string, StoryDirectoryRecord> = {};
    for (const item of initialDirectoryItems) {
      const preset = initialDirectoryDetails[item.id];
      if (preset) {
        initial[item.id] = preset;
      }
    }
    return initial;
  });
  const [ssoDetails, setSsoDetails] = useState<StorySsoRecord[]>(() =>
    initialSsoDetails.filter(detail => initialSsoItems.some(item => item.id === detail.id)),
  );

  const mapPolicies = (mapper: (policy: AccessPolicy) => AccessPolicy) => {
    setActiveList(prev => prev.map(mapper));
    setDraftList(prev => prev.map(mapper));
  };

  const syncSsoIntoPolicies = (id: string, name: string, active: boolean) => {
    mapPolicies(policy => {
      if (!policy.authentication?.connections.some(connection => connection.id === id)) {
        return policy;
      }
      return {
        ...policy,
        authentication: {
          ...policy.authentication,
          connections: policy.authentication.connections.map(connection =>
            connection.id === id ? { ...connection, name, active } : connection,
          ),
        },
      };
    });
  };

  const detachSsoFromPolicies = (id: string) => {
    mapPolicies(policy => {
      if (!policy.authentication?.connections.some(connection => connection.id === id)) {
        return policy;
      }
      return {
        ...policy,
        authentication: {
          ...policy.authentication,
          connections: policy.authentication.connections.filter(connection => connection.id !== id),
        },
      };
    });
  };

  const detachDirectoryFromPolicies = (id: string) => {
    mapPolicies(policy => {
      if (!policy.authentication?.directories.some(directory => directory.id === id)) {
        return policy;
      }
      const nextDirectories = policy.authentication.directories.filter(directory => directory.id !== id);
      return {
        ...policy,
        authentication: {
          ...policy.authentication,
          directories: nextDirectories,
          provisioning: nextDirectories.length > 0 ? policy.authentication.provisioning : 'jit',
          fallback: nextDirectories.length > 0 ? policy.authentication.fallback : null,
        },
      };
    });
  };

  const upsertPolicy = (next: AccessPolicy) => {
    if (next.status === 'draft') {
      setActiveList(prev => prev.filter(item => item.id !== next.id));
      setDraftList(prev => [next, ...prev.filter(item => item.id !== next.id)]);
    } else {
      setDraftList(prev => prev.filter(item => item.id !== next.id));
      setActiveList(prev => [next, ...prev.filter(item => item.id !== next.id)]);
    }
  };

  const ssoSetup: SsoSetupModel = {
    onCreate: ({ provider, name }) => {
      const trimmedName = name.trim();
      if (!trimmedName) {
        return Promise.reject(new Error('Connection name is required.'));
      }
      if (ssoItems.some(item => item.name.toLowerCase() === trimmedName.toLowerCase())) {
        return Promise.reject(new Error('A connection with this name already exists.'));
      }
      const id = allocateId('ent_story');
      const isOidc = isStoryOidcProvider(provider);
      const created: StorySsoRecord = {
        id,
        provider,
        name: trimmedName,
        ...(isOidc
          ? { redirectUri: `https://clerk.acme.com/v1/oauth_callback/${id}` }
          : {
              acsUrl: `https://clerk.acme.com/v1/saml/acs/${id}`,
              spEntityId: `https://clerk.acme.com/v1/saml/metadata/${id}`,
            }),
        active: false,
        mode: 'metadata',
        metadataUrl: '',
        signOnUrl: '',
        tokenUrl: '',
        userInfoUrl: '',
        issuer: '',
        hasCertificate: false,
        clientId: '',
        hasMetadataFile: false,
        hasClientSecret: false,
      };
      setSsoDetails(prev => [...prev, created]);
      setSsoItems(prev => [
        ...prev,
        { kind: 'sso', id, name: trimmedName, provider, active: false, logoPublicUrl: null, canManage: true },
      ]);
      return Promise.resolve(created);
    },
    onSaveMetadata: (id, values) => {
      const current = ssoDetails.find(item => item.id === id);
      if (!current) {
        return Promise.reject(new Error('This connection is no longer available.'));
      }
      const next = applyStorySsoSettings(current, values);
      setSsoDetails(prev => prev.map(item => (item.id === id ? next : item)));
      setSsoItems(prev => prev.map(item => (item.id === id ? { ...item, name: next.name } : item)));
      syncSsoIntoPolicies(id, next.name, next.active);
      return Promise.resolve(next);
    },
    onStartTest: id => Promise.resolve(`https://clerk.acme.com/v1/sso_connections/${id}/test`),
    onGetTestRuns: (id): Promise<ConnectionTestRun[]> => {
      const nextCount = (ssoRefreshCounts[id] ?? 0) + 1;
      setSsoRefreshCounts(prev => ({ ...prev, [id]: nextCount }));
      return Promise.resolve(buildStorySsoRuns(nextCount));
    },
    onEnable: id => {
      const current = ssoDetails.find(item => item.id === id);
      if (!current) {
        return Promise.reject(new Error('This connection is no longer available.'));
      }
      const validationError = validateSsoCanActivate(current);
      if (validationError) {
        return Promise.reject(new Error(validationError));
      }
      setSsoDetails(prev => prev.map(item => (item.id === id ? { ...item, active: true } : item)));
      setSsoItems(prev => prev.map(item => (item.id === id ? { ...item, active: true } : item)));
      syncSsoIntoPolicies(id, current.name, true);
      return Promise.resolve();
    },
  };

  const directorySetup: DirectorySetupModel = {
    roles: [
      { key: 'org:admin', name: 'Admin', description: 'Full access to organization settings and members.' },
      { key: 'org:member', name: 'Member', description: 'Standard organization membership.' },
    ],
    defaultRoleName: 'Member',
    canManageRoles: true,
    onConfigure: values => {
      const trimmedName = values.name.trim();
      if (!trimmedName) {
        return Promise.reject(new Error('Directory name is required.'));
      }
      const id = allocateId('dir_story');
      const isPull = values.provider === 'google';
      const credentialsConfigured = isPull ? Boolean(values.serviceAccountFile) : null;
      const enabled = isPull ? Boolean(values.serviceAccountFile) : true;
      const createdDirectory: AccessDirectoryConnection = {
        kind: 'directory',
        id,
        name: trimmedName,
        provider: values.provider,
        enabled,
        paused: false,
        canManage: true,
      };
      setDirectoryItems(prev => [...prev, createdDirectory]);
      setDirectoryDetails(prev => ({
        ...prev,
        [id]: {
          syncGroups: false,
          roleMappings: [],
          credentialsConfigured,
          groups: [],
          testRun: null,
        },
      }));
      return Promise.resolve({
        id,
        provider: values.provider,
        name: trimmedName,
        endpointUrl: `https://scim.clerk.acme.com/v2/${id}`,
        apiKey: isPull ? null : 'scim_live_demo_token_8a9f2c',
      });
    },
    onRotateToken: () => Promise.resolve('scim_live_rotated_token_4d2e1b'),
    onTest: directoryId => {
      const existing = directoryItems.find(item => item.id === directoryId);
      const details = directoryDetails[directoryId];
      if (existing?.provider === 'google' && details?.credentialsConfigured === false) {
        return Promise.reject(new Error('Upload Google Workspace credentials before testing this directory.'));
      }
      const existingMappings = details?.roleMappings ?? [];
      const testRun: ConnectionTestRun = {
        id: `dir_test_${directoryId}`,
        status: 'success',
        createdAt: Date.UTC(2026, 2, 16, 17, 10),
        email: 'ada@acme-corp.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        userActive: true,
        userProvisionedAt: Date.UTC(2026, 2, 16, 17, 10),
        groups: sampleDirectoryGroups,
        roleMappings: existingMappings,
      };
      setDirectoryDetails(prev => ({
        ...prev,
        [directoryId]: {
          syncGroups: prev[directoryId]?.syncGroups ?? false,
          roleMappings: existingMappings,
          credentialsConfigured:
            prev[directoryId]?.credentialsConfigured ?? (existing?.provider === 'google' ? true : null),
          groups: sampleDirectoryGroups,
          testRun,
        },
      }));
      return Promise.resolve(testRun);
    },
    onSave: (directoryId, values) => {
      const existing = directoryItems.find(item => item.id === directoryId);
      const details = directoryDetails[directoryId];
      if (existing?.provider === 'google' && details?.credentialsConfigured === false) {
        return Promise.reject(new Error('Upload Google Workspace credentials before enabling this directory.'));
      }
      setDirectoryItems(prev =>
        prev.map(item => (item.id === directoryId ? { ...item, enabled: true, paused: false } : item)),
      );
      setDirectoryDetails(prev => ({
        ...prev,
        [directoryId]: {
          syncGroups: values.syncGroups,
          roleMappings: values.roleMappings,
          credentialsConfigured:
            prev[directoryId]?.credentialsConfigured ?? (values.provider === 'google' ? true : null),
          groups: prev[directoryId]?.groups ?? [],
          testRun: prev[directoryId]?.testRun ?? null,
        },
      }));
      return Promise.resolve();
    },
  };

  const ssoManage: SsoManageModel = {
    connections: ssoDetails,
    getRuns: id => buildStorySsoRuns(ssoRefreshCounts[id] ?? 0),
    onSave: (id, values) => {
      const current = ssoDetails.find(item => item.id === id);
      if (!current) {
        return Promise.reject(new Error('This connection is no longer available.'));
      }
      const trimmedName = values.name.trim();
      if (!trimmedName) {
        return Promise.reject(new Error('Connection name is required.'));
      }
      if (ssoItems.some(item => item.id !== id && item.name.toLowerCase() === trimmedName.toLowerCase())) {
        return Promise.reject(new Error('A connection with this name already exists.'));
      }
      const updatedBase = values.includeSettings
        ? applyStorySsoSettings(current, values)
        : { ...current, name: trimmedName };
      const next: StorySsoRecord = { ...updatedBase, active: values.active };
      if (next.active) {
        const validationError = validateSsoCanActivate(next);
        if (validationError) {
          return Promise.reject(new Error(validationError));
        }
      }
      setSsoDetails(prev => prev.map(item => (item.id === id ? next : item)));
      setSsoItems(prev =>
        prev.map(item => (item.id === id ? { ...item, name: next.name, active: next.active } : item)),
      );
      syncSsoIntoPolicies(id, next.name, next.active);
      return Promise.resolve();
    },
    onStartTest: ssoSetup.onStartTest,
    onRefreshTest: async id => {
      await ssoSetup.onGetTestRuns(id);
    },
    onDelete: id => {
      setSsoDetails(prev => prev.filter(item => item.id !== id));
      setSsoItems(prev => prev.filter(item => item.id !== id));
      detachSsoFromPolicies(id);
      return Promise.resolve();
    },
  };

  const directoryManage: DirectoryManageModel = {
    roles: directorySetup.roles,
    defaultRoleName: directorySetup.defaultRoleName,
    canManageRoles: true,
    getSnapshot: directoryId => {
      const existing = directoryItems.find(item => item.id === directoryId);
      const provider = existing?.provider ?? 'okta';
      const details = directoryDetails[directoryId];
      return {
        status: 'ready',
        snapshot: {
          directory: {
            id: existing?.id ?? directoryId,
            provider,
            name: existing?.name ?? 'Engineering directory',
            endpointUrl: `https://scim.clerk.acme.com/v2/${directoryId}`,
            apiKey: null,
          },
          enabled: existing ? existing.enabled : false,
          syncGroups: details?.syncGroups ?? false,
          credentialsConfigured: details?.credentialsConfigured ?? (provider === 'google' ? false : null),
          groups: details?.groups ?? [],
          roleMappings: details?.roleMappings ?? [],
          testRun: details?.testRun ?? null,
        },
      };
    },
    onRotateToken: directorySetup.onRotateToken,
    onSetCredentials: (directoryId, values) => {
      if (!values.serviceAccountFile || !values.subjectEmail.trim()) {
        return Promise.reject(new Error('Service account JSON and subject email are required.'));
      }
      setDirectoryItems(prev =>
        prev.map(item => (item.id === directoryId ? { ...item, enabled: true, paused: false } : item)),
      );
      setDirectoryDetails(prev => ({
        ...prev,
        [directoryId]: {
          syncGroups: prev[directoryId]?.syncGroups ?? false,
          roleMappings: prev[directoryId]?.roleMappings ?? [],
          credentialsConfigured: true,
          groups: prev[directoryId]?.groups ?? [],
          testRun: prev[directoryId]?.testRun ?? null,
        },
      }));
      return Promise.resolve();
    },
    onTest: async id => {
      await directorySetup.onTest(id);
    },
    onSave: (directoryId, values) => {
      const existing = directoryItems.find(item => item.id === directoryId);
      const details = directoryDetails[directoryId];
      if (values.enabled && existing?.provider === 'google' && details?.credentialsConfigured === false) {
        return Promise.reject(new Error('Upload Google Workspace credentials before enabling this directory.'));
      }
      setDirectoryItems(prev =>
        prev.map(item =>
          item.id === directoryId
            ? { ...item, enabled: values.enabled, paused: values.enabled ? item.paused : false }
            : item,
        ),
      );
      setDirectoryDetails(prev => ({
        ...prev,
        [directoryId]: {
          syncGroups: values.syncGroups,
          roleMappings: values.roleMappings,
          credentialsConfigured:
            prev[directoryId]?.credentialsConfigured ?? (values.provider === 'google' ? false : null),
          groups: prev[directoryId]?.groups ?? [],
          testRun: prev[directoryId]?.testRun ?? null,
        },
      }));
      return Promise.resolve();
    },
    onDelete: directoryId => {
      setDirectoryItems(prev => prev.filter(item => item.id !== directoryId));
      setDirectoryDetails(prev => {
        const next = { ...prev };
        delete next[directoryId];
        return next;
      });
      detachDirectoryFromPolicies(directoryId);
      return Promise.resolve();
    },
  };

  const allPolicies = [...activeList, ...draftList];

  const savePolicy = (
    policyId: string | null,
    values: AccessPolicyFormValues,
    status: AccessPolicyStatus,
  ): Promise<AccessPolicy> => {
    const existing = policyId ? allPolicies.find(item => item.id === policyId) : undefined;
    if (policyId && !existing) {
      return Promise.reject(new Error('This access policy is no longer available.'));
    }

    const normalizedDomains = values.domains.map(domain => ({
      ...domain,
      name: normalizeStoryDomain(domain.name),
    }));
    if (normalizedDomains.length === 0) {
      return Promise.reject(new Error('Add at least one domain to this policy.'));
    }

    const seenDomains = new Set<string>();
    for (const domain of normalizedDomains) {
      if (!domain.name || seenDomains.has(domain.name)) {
        return Promise.reject(new Error('Each domain can only be listed once per policy.'));
      }
      seenDomains.add(domain.name);
    }

    const otherPolicies = allPolicies.filter(item => item.id !== policyId);
    for (const domain of normalizedDomains) {
      if (otherPolicies.some(other => other.domains.some(item => normalizeStoryDomain(item.name) === domain.name))) {
        return Promise.reject(new Error(`Domain ${domain.name} is already covered by another policy.`));
      }
    }

    const existingDomainMap = new Map(
      (existing?.domains ?? []).map(domain => [normalizeStoryDomain(domain.name), domain]),
    );
    const resolvedDomains = normalizedDomains.map(domain => {
      const previous = existingDomainMap.get(domain.name);
      return {
        name: domain.name,
        affiliationVerified: previous?.affiliationVerified ?? false,
        ownershipVerified: Boolean(previous?.ownershipVerified) || ownedDomains.includes(domain.name),
      };
    });

    const id = policyId ?? allocateId('policy_story');

    if (values.authKind === 'default') {
      const existingWasActiveEmail = Boolean(
        existing && existing.enrollmentMode !== 'sso' && existing.status === 'active',
      );
      if (status === 'active') {
        if (!existingWasActiveEmail) {
          if (resolvedDomains.some(domain => !domain.affiliationVerified)) {
            return Promise.reject(
              new Error('Verify domain association for all domains before activating this policy.'),
            );
          }
        } else {
          const hadAffiliated = (existing?.domains ?? []).some(domain => domain.affiliationVerified);
          const keepsAffiliated = resolvedDomains.some(domain => domain.affiliationVerified);
          if (hadAffiliated && !keepsAffiliated) {
            return Promise.reject(new Error('Keep at least one verified domain on an active policy.'));
          }
        }
      }
      const nextPolicy: AccessPolicy = {
        id,
        isDefault: false,
        domains: resolvedDomains,
        enrollmentMode: values.emailEnrollmentMode,
        status,
        authentication: null,
        canEdit: true,
      };
      upsertPolicy(nextPolicy);
      return Promise.resolve(nextPolicy);
    }

    const chosenConnectionIds = values.connectionIds.filter(Boolean);
    if (chosenConnectionIds.length === 0) {
      return Promise.reject(new Error('Select at least one SSO connection.'));
    }

    const ssoList: Array<{ id: string; name: string; active: boolean }> = [];
    for (const connectionId of chosenConnectionIds) {
      const connection = ssoItems.find(item => item.id === connectionId);
      if (!connection) {
        return Promise.reject(new Error('Selected SSO connection could not be found.'));
      }
      if (otherPolicies.some(other => other.authentication?.connections.some(item => item.id === connectionId))) {
        return Promise.reject(new Error(`${connection.name} is already used by another policy.`));
      }
      ssoList.push({ id: connection.id, name: connection.name, active: connection.active });
    }

    const dirList: Array<{ id: string; name: string }> = [];
    if (values.ssoProvisioning === 'directory' && values.directoryId) {
      const directory = directoryItems.find(item => item.id === values.directoryId);
      if (!directory) {
        return Promise.reject(new Error('Selected directory could not be found.'));
      }
      if (otherPolicies.some(other => other.authentication?.directories.some(item => item.id === directory.id))) {
        return Promise.reject(new Error(`${directory.name} is already used by another policy.`));
      }
      dirList.push({ id: directory.id, name: directory.name });
    }

    const wasSso = Boolean(existing && existing.enrollmentMode === 'sso');
    const activating = status === 'active' && (!existing || existing.status !== 'active');
    for (const domain of resolvedDomains) {
      const isAddedDomain = !existingDomainMap.has(domain.name);
      const needsOwnership = !wasSso || isAddedDomain || activating;
      if (needsOwnership && !domain.ownershipVerified) {
        return Promise.reject(new Error(`Verify ownership of ${domain.name} before saving this SSO policy.`));
      }
    }

    if (status === 'active' && ssoList.some(connection => !connection.active)) {
      return Promise.reject(new Error('Enable all selected SSO connections before activating this policy.'));
    }

    const nextPolicy: AccessPolicy = {
      id,
      isDefault: false,
      domains: resolvedDomains,
      enrollmentMode: 'sso',
      status,
      authentication: {
        connections: ssoList,
        directories: dirList,
        provisioning: values.ssoProvisioning,
        connectionRequired: true,
        fallback: dirList.length > 0 ? values.fallback : null,
      },
      canEdit: true,
    };
    upsertPolicy(nextPolicy);
    return Promise.resolve(nextPolicy);
  };

  const policyManage: PolicyManageModel = {
    canManageDomains: true,
    canConfigureSso: true,
    canConfigureDirectorySync: true,
    ownedDomains,
    onCreate: (values, status) => savePolicy(null, values, status),
    onUpdate: (policyId, values, status) => savePolicy(policyId, values, status),
    onPrepareOwnershipVerification: domain => {
      const normalized = normalizeStoryDomain(domain);
      const verified = ownedDomains.includes(normalized);
      return Promise.resolve({
        domain: normalized,
        ownershipVerified: verified,
        txtRecordName: verified ? null : `_clerk-ownership.${normalized}`,
        txtRecordValue: verified ? null : `clerk-domain-verification=story_${normalized.replace(/\./g, '_')}`,
      });
    },
    onAttemptOwnershipVerification: domain => {
      const normalized = normalizeStoryDomain(domain);
      setOwnedDomains(prev => (prev.includes(normalized) ? prev : [...prev, normalized]));
      mapPolicies(policy => {
        if (!policy.domains.some(item => normalizeStoryDomain(item.name) === normalized)) {
          return policy;
        }
        return {
          ...policy,
          domains: policy.domains.map(item =>
            normalizeStoryDomain(item.name) === normalized ? { ...item, ownershipVerified: true } : item,
          ),
        };
      });
      return Promise.resolve({
        domain: normalized,
        ownershipVerified: true,
        txtRecordName: null,
        txtRecordValue: null,
      });
    },
    onPrepareAffiliationVerification: (policyId, domain, emailAddress) => {
      const found = allPolicies.find(item => item.id === policyId);
      if (!found) {
        return Promise.reject(new Error('This access policy is no longer available.'));
      }
      const normalizedDomain = normalizeStoryDomain(domain);
      const normalizedEmail = emailAddress.trim().toLowerCase();
      if (!found.domains.some(item => normalizeStoryDomain(item.name) === normalizedDomain)) {
        return Promise.reject(new Error(`Domain ${normalizedDomain} is not listed on this policy.`));
      }
      const atIndex = normalizedEmail.lastIndexOf('@');
      const emailDomain = atIndex >= 0 ? normalizedEmail.slice(atIndex + 1) : '';
      if (!emailDomain || emailDomain !== normalizedDomain) {
        return Promise.reject(new Error(`Email address must belong to ${normalizedDomain}.`));
      }
      return Promise.resolve(found);
    },
    onAttemptAffiliationVerification: (policyId, domain, code) => {
      const found = allPolicies.find(item => item.id === policyId);
      if (!found) {
        return Promise.reject(new Error('This access policy is no longer available.'));
      }
      const normalizedDomain = normalizeStoryDomain(domain);
      if (!found.domains.some(item => normalizeStoryDomain(item.name) === normalizedDomain)) {
        return Promise.reject(new Error(`Domain ${normalizedDomain} is not listed on this policy.`));
      }
      if (!code.trim()) {
        return Promise.reject(new Error('Enter the verification code sent to your email.'));
      }
      const updated: AccessPolicy = {
        ...found,
        domains: found.domains.map(item =>
          normalizeStoryDomain(item.name) === normalizedDomain ? { ...item, affiliationVerified: true } : item,
        ),
      };
      upsertPolicy(updated);
      return Promise.resolve(updated);
    },
  };

  return {
    activeList,
    draftList,
    ssoItems,
    directoryItems,
    policyManage,
    ssoSetup,
    ssoManage,
    directorySetup,
    directoryManage,
  };
}

const baseData: AccessPanelData = {
  activePolicies: {
    items: activePolicies,
    page: 1,
    pageSize: 10,
    totalCount: activePolicies.length,
    onPageChange: noop,
  },
  draftPolicies: {
    items: draftPolicies,
    page: 1,
    pageSize: 10,
    totalCount: draftPolicies.length,
    onPageChange: noop,
  },
  ssoConnections: {
    items: ssoConnections,
    page: 1,
    pageSize: 10,
    totalCount: ssoConnections.length,
    onPageChange: noop,
  },
  directories: {
    items: directoryConnections,
    page: 1,
    pageSize: 10,
    totalCount: directoryConnections.length,
    onPageChange: noop,
  },
  onAddPolicy: noop,
  onManagePolicy: noop,
};

export function Default() {
  const {
    activeList,
    draftList,
    ssoItems,
    directoryItems,
    policyManage,
    ssoSetup,
    ssoManage,
    directorySetup,
    directoryManage,
  } = useStoryAccessPanelState({
    initialActivePolicies: [defaultPolicy],
    initialDraftPolicies: [],
    initialSsoItems: [],
    initialDirectoryItems: [],
    initialOwnedDomains: [],
  });

  return (
    <AccessPanelContent
      data={{
        activePolicies: {
          items: activeList,
          page: 1,
          pageSize: 10,
          totalCount: activeList.length,
          onPageChange: noop,
        },
        draftPolicies: {
          items: draftList,
          page: 1,
          pageSize: 10,
          totalCount: draftList.length,
          onPageChange: noop,
        },
        ssoConnections: {
          items: ssoItems,
          page: 1,
          pageSize: 10,
          totalCount: ssoItems.length,
          onPageChange: noop,
        },
        directories: {
          items: directoryItems,
          page: 1,
          pageSize: 10,
          totalCount: directoryItems.length,
          onPageChange: noop,
        },
        policyManage,
        ssoSetup,
        ssoManage,
        directorySetup,
        directoryManage,
      }}
    />
  );
}

export function Paginated() {
  const pageSize = 2;
  const [activePage, setActivePage] = useState(1);
  const [draftPage, setDraftPage] = useState(1);
  const [ssoPage, setSsoPage] = useState(1);
  const [directoryPage, setDirectoryPage] = useState(1);

  return (
    <AccessPanelContent
      data={{
        ...baseData,
        activePolicies: {
          items: extraActivePolicies.slice((activePage - 1) * pageSize, activePage * pageSize),
          page: activePage,
          pageSize,
          totalCount: extraActivePolicies.length,
          onPageChange: setActivePage,
        },
        draftPolicies: {
          items: extraDraftPolicies.slice((draftPage - 1) * pageSize, draftPage * pageSize),
          page: draftPage,
          pageSize,
          totalCount: extraDraftPolicies.length,
          onPageChange: setDraftPage,
        },
        ssoConnections: {
          items: ssoConnections.slice((ssoPage - 1) * pageSize, ssoPage * pageSize),
          page: ssoPage,
          pageSize,
          totalCount: ssoConnections.length,
          onPageChange: setSsoPage,
        },
        directories: {
          items: extraDirectoryConnections.slice((directoryPage - 1) * pageSize, directoryPage * pageSize),
          page: directoryPage,
          pageSize,
          totalCount: extraDirectoryConnections.length,
          onPageChange: setDirectoryPage,
        },
      }}
    />
  );
}

export function ConnectionsTab() {
  const {
    activeList,
    draftList,
    ssoItems,
    directoryItems,
    policyManage,
    ssoSetup,
    ssoManage,
    directorySetup,
    directoryManage,
  } = useStoryAccessPanelState({
    initialActivePolicies: activePolicies,
    initialDraftPolicies: draftPolicies,
    initialSsoItems: ssoConnections,
    initialDirectoryItems: directoryConnections,
    initialOwnedDomains: ['acme.com', 'acme.io'],
  });

  return (
    <AccessPanelContent
      data={{
        activePolicies: {
          items: activeList,
          page: 1,
          pageSize: 10,
          totalCount: activeList.length,
          onPageChange: noop,
        },
        draftPolicies: {
          items: draftList,
          page: 1,
          pageSize: 10,
          totalCount: draftList.length,
          onPageChange: noop,
        },
        ssoConnections: {
          items: ssoItems,
          page: 1,
          pageSize: 10,
          totalCount: ssoItems.length,
          onPageChange: noop,
        },
        directories: {
          items: directoryItems,
          page: 1,
          pageSize: 10,
          totalCount: directoryItems.length,
          onPageChange: noop,
        },
        policyManage,
        ssoSetup,
        ssoManage,
        directorySetup,
        directoryManage,
      }}
      defaultTab='connections'
    />
  );
}

export function ReadOnly() {
  return (
    <AccessPanelContent
      data={{
        activePolicies: baseData.activePolicies,
        draftPolicies: baseData.draftPolicies,
        ssoConnections: baseData.ssoConnections,
        directories: baseData.directories,
      }}
    />
  );
}

export function Empty() {
  return (
    <AccessPanelContent
      data={{
        ...baseData,
        activePolicies: {
          items: [defaultPolicy],
          page: 1,
          pageSize: 10,
          totalCount: 1,
        },
        draftPolicies: {
          items: [],
          page: 1,
          pageSize: 10,
          totalCount: 0,
        },
        ssoConnections: {
          items: [],
          page: 1,
          pageSize: 10,
          totalCount: 0,
        },
        directories: {
          items: [],
          page: 1,
          pageSize: 10,
          totalCount: 0,
        },
      }}
    />
  );
}

export function Loading() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!loading) {
      return;
    }
    const timer = setTimeout(() => setLoading(false), 2000);
    return () => clearTimeout(timer);
  }, [loading]);

  return (
    <div {...stylex.props(styles.loadingStack)}>
      <div>
        <Button
          color='neutral'
          size='sm'
          variant='outline'
          disabled={loading}
          onClick={() => setLoading(true)}
        >
          Reload
        </Button>
      </div>
      <AccessPanelContent
        data={{
          ...baseData,
          activePolicies: {
            ...baseData.activePolicies,
            isLoading: loading,
          },
          draftPolicies: {
            ...baseData.draftPolicies,
            isLoading: loading,
          },
          ssoConnections: {
            ...baseData.ssoConnections,
            isLoading: loading,
          },
          directories: {
            ...baseData.directories,
            isLoading: loading,
          },
        }}
      />
    </div>
  );
}

export function Errors() {
  return (
    <AccessPanelContent
      data={{
        ...baseData,
        activePolicies: {
          ...baseData.activePolicies,
          isError: true,
          onRetry: noop,
        },
        draftPolicies: {
          ...baseData.draftPolicies,
          isError: true,
          onRetry: noop,
        },
        ssoConnections: {
          ...baseData.ssoConnections,
          isError: true,
          onRetry: noop,
        },
        directories: {
          ...baseData.directories,
          isError: true,
          onRetry: noop,
        },
      }}
    />
  );
}
