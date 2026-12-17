import { AccessPanelContent } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/organization-profile-access-panel';
import { AccessPanelSkeleton } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/organization-profile-access-panel.skeleton';
import type {
  AccessConnection,
  AccessPanelData,
  AccessPolicy,
  AccessPolicyFormValues,
  AccessPolicyStatus,
  ConnectionTestRun,
  DirectoryGroupRoleMapping,
  DirectoryManageModel,
  DirectorySetupModel,
  PolicyManageModel,
  SsoManageConnection,
  SsoManageModel,
  SsoSetupModel,
} from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/organization-profile-access-panel.types';
import { type Dispatch, type SetStateAction, useState } from 'react';

import type { StoryMeta } from '@/lib/types';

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

const connections: AccessConnection[] = [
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
    kind: 'directory',
    id: 'dir_scim_1',
    enterpriseConnectionId: 'ent_okta_1',
    name: 'Engineering directory',
    provider: 'okta',
    enabled: true,
    paused: false,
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
    kind: 'directory',
    id: 'dir_google_1',
    enterpriseConnectionId: 'ent_google_1',
    name: 'Google Workspace directory',
    provider: 'google',
    enabled: true,
    paused: true,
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
    status: null,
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
    status: null,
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

function useStorySetupModels(
  items: AccessConnection[],
  setItems: Dispatch<SetStateAction<AccessConnection[]>>,
): {
  ssoSetup: SsoSetupModel;
  ssoManage: SsoManageModel;
  directorySetup: DirectorySetupModel;
  directoryManage: DirectoryManageModel;
} {
  const [ssoRefreshCounts, setSsoRefreshCounts] = useState<Record<string, number>>({});
  const [directoryDetails, setDirectoryDetails] = useState<
    Record<
      string,
      {
        syncGroups: boolean;
        roleMappings: DirectoryGroupRoleMapping[];
        credentialsConfigured: boolean | null;
      }
    >
  >({
    ent_okta_1: {
      syncGroups: true,
      roleMappings: [
        { groupId: 'grp_leads', roleKey: 'org:admin' },
        { groupId: 'grp_eng', roleKey: 'org:member' },
      ],
      credentialsConfigured: null,
    },
    ent_google_1: {
      syncGroups: true,
      roleMappings: [
        { groupId: 'grp_leads', roleKey: 'org:admin' },
        { groupId: 'grp_eng', roleKey: 'org:member' },
      ],
      credentialsConfigured: true,
    },
  });
  const [ssoDetails, setSsoDetails] = useState<SsoManageConnection[]>([
    {
      id: 'ent_okta_1',
      provider: 'saml_okta',
      name: 'Okta Workforce',
      domains: ['acme.com'],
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
    },
    {
      id: 'ent_entra_1',
      provider: 'saml_microsoft',
      name: 'Microsoft Entra ID',
      domains: ['staging.acme.com'],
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
    },
    {
      id: 'ent_google_1',
      provider: 'saml_google',
      name: 'Google Workspace',
      domains: ['google.acme.com'],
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
    },
    {
      id: 'ent_oidc_1',
      provider: 'oidc_custom',
      name: 'Custom OIDC',
      domains: ['eu.acme.com'],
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
    },
  ]);

  const ssoSetup: SsoSetupModel = {
    eligibleDomains: ['acme-corp.com', 'subsidiary.acme.com'],
    onCreate: ({ provider, name, domain }) => {
      const id = `ent_story_${items.length + 1}`;
      const created: SsoManageConnection = {
        id,
        provider,
        name,
        domains: [domain],
        acsUrl: `https://clerk.acme.com/v1/saml/acs/${id}`,
        spEntityId: `https://clerk.acme.com/v1/saml/metadata/${id}`,
        redirectUri: `https://clerk.acme.com/v1/oauth_callback/${id}`,
        active: false,
        mode: 'metadata',
        metadataUrl: '',
        signOnUrl: '',
        tokenUrl: '',
        userInfoUrl: '',
        issuer: '',
        hasCertificate: false,
        clientId: '',
      };
      setSsoDetails(prev => [...prev, created]);
      setItems(prev => [
        ...prev,
        { kind: 'sso', id, name, provider, active: false, logoPublicUrl: null, canManage: true },
      ]);
      return Promise.resolve(created);
    },
    onSaveMetadata: (id, values) =>
      Promise.resolve({
        id,
        provider: values.provider,
        name: values.name,
        domains: [values.domain],
        acsUrl: `https://clerk.acme.com/v1/saml/acs/${id}`,
        spEntityId: `https://clerk.acme.com/v1/saml/metadata/${id}`,
        redirectUri: `https://clerk.acme.com/v1/oauth_callback/${id}`,
      }),
    onStartTest: id => Promise.resolve(`https://clerk.acme.com/v1/enterprise_connections/${id}/test`),
    onGetTestRuns: (id): Promise<ConnectionTestRun[]> => {
      const nextCount = (ssoRefreshCounts[id] ?? 0) + 1;
      setSsoRefreshCounts(prev => ({ ...prev, [id]: nextCount }));
      const failedRun: ConnectionTestRun = {
        id: 'run_failed',
        status: 'failed',
        createdAt: Date.UTC(2026, 2, 16, 17, 4),
        errorTitle: 'Missing required email attribute',
        errorMessage: 'The SAML response did not contain the required mail attribute.',
        firstName: 'Ada',
        lastName: 'Lovelace',
      };
      if (nextCount === 1) {
        return Promise.resolve([failedRun]);
      }
      return Promise.resolve([
        {
          id: 'run_passed',
          status: 'success',
          createdAt: Date.UTC(2026, 2, 16, 17, 6),
          email: 'ada@acme-corp.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
        },
        failedRun,
      ]);
    },
    onEnable: id => {
      setItems(prev => prev.map(item => (item.kind === 'sso' && item.id === id ? { ...item, active: true } : item)));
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
      const id = `dir_story_${items.length + 1}`;
      const enterpriseConnectionId = values.enterpriseConnectionId || id;
      const createdDirectory: AccessConnection = {
        kind: 'directory',
        id,
        enterpriseConnectionId,
        name: values.name,
        provider: values.provider,
        enabled: false,
        paused: false,
        canManage: true,
      };
      setItems(prev => {
        const parentIndex = prev.findIndex(item => item.kind === 'sso' && item.id === enterpriseConnectionId);
        if (parentIndex === -1) {
          return [...prev, createdDirectory];
        }
        return [...prev.slice(0, parentIndex + 1), createdDirectory, ...prev.slice(parentIndex + 1)];
      });
      return Promise.resolve({
        id,
        enterpriseConnectionId,
        provider: values.provider,
        name: values.name,
        endpointUrl: `https://scim.clerk.acme.com/v2/${enterpriseConnectionId}`,
        apiKey: values.provider === 'google' ? null : 'scim_live_demo_token_8a9f2c',
      });
    },
    onRotateToken: () => Promise.resolve('scim_live_rotated_token_4d2e1b'),
    onTest: enterpriseConnectionId =>
      Promise.resolve({
        id: `dir_test_${enterpriseConnectionId}`,
        status: 'success',
        createdAt: Date.UTC(2026, 2, 16, 17, 10),
        email: 'ada@acme-corp.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        groups: [
          { id: 'grp_leads', name: 'Engineering Leads' },
          { id: 'grp_eng', name: 'Engineering' },
          { id: 'grp_fin', name: 'Finance' },
          { id: 'grp_contractors', name: 'Contractors' },
        ],
        roleMappings: [
          { groupId: 'grp_leads', roleKey: 'org:admin' },
          { groupId: 'grp_eng', roleKey: 'org:member' },
        ],
      }),
    onSave: (enterpriseConnectionId, values) => {
      setItems(prev =>
        prev.map(item =>
          item.kind === 'directory' && item.enterpriseConnectionId === enterpriseConnectionId
            ? { ...item, enabled: true }
            : item,
        ),
      );
      setDirectoryDetails(prev => ({
        ...prev,
        [enterpriseConnectionId]: {
          syncGroups: values.syncGroups,
          roleMappings: values.roleMappings,
          credentialsConfigured:
            values.provider === 'google' ? true : (prev[enterpriseConnectionId]?.credentialsConfigured ?? null),
        },
      }));
      return Promise.resolve();
    },
  };

  const buildStorySsoRuns = (count: number): ConnectionTestRun[] => {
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
  };

  const ssoManage: SsoManageModel = {
    connections: ssoDetails,
    getRuns: id => buildStorySsoRuns(ssoRefreshCounts[id] ?? 0),
    onSave: (id, values) => {
      setSsoDetails(prev =>
        prev.map(item =>
          item.id === id
            ? {
                ...item,
                name: values.name,
                active: values.active,
                mode: values.mode,
                metadataUrl: values.metadataUrl,
                signOnUrl: values.signOnUrl,
                tokenUrl: values.tokenUrl,
                userInfoUrl: values.userInfoUrl,
                issuer: values.issuer,
                clientId: values.clientId,
              }
            : item,
        ),
      );
      setItems(prev =>
        prev.map(item =>
          item.kind === 'sso' && item.id === id ? { ...item, name: values.name, active: values.active } : item,
        ),
      );
      return Promise.resolve();
    },
    onStartTest: ssoSetup.onStartTest,
    onRefreshTest: async id => {
      await ssoSetup.onGetTestRuns(id);
    },
    onDelete: id => {
      setSsoDetails(prev => prev.filter(item => item.id !== id));
      setItems(prev =>
        prev.filter(
          item =>
            !(item.kind === 'sso' && item.id === id) &&
            !(item.kind === 'directory' && item.enterpriseConnectionId === id),
        ),
      );
      setDirectoryDetails(prev => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return Promise.resolve();
    },
  };

  const directoryManage: DirectoryManageModel = {
    roles: directorySetup.roles,
    defaultRoleName: directorySetup.defaultRoleName,
    canManageRoles: true,
    getSnapshot: enterpriseConnectionId => {
      const existing = items.find(
        item => item.kind === 'directory' && item.enterpriseConnectionId === enterpriseConnectionId,
      );
      const provider = existing?.kind === 'directory' ? existing.provider : 'okta';
      const details = directoryDetails[enterpriseConnectionId];
      return {
        status: 'ready',
        snapshot: {
          directory: {
            id: existing?.id ?? `dir_${enterpriseConnectionId}`,
            enterpriseConnectionId,
            provider,
            name: existing?.name ?? 'Engineering directory',
            endpointUrl: `https://scim.clerk.acme.com/v2/${enterpriseConnectionId}`,
            apiKey: null,
          },
          enabled: existing?.kind === 'directory' ? existing.enabled : true,
          syncGroups: details?.syncGroups ?? true,
          credentialsConfigured: details?.credentialsConfigured ?? (provider === 'google' ? true : null),
          groups: [
            { id: 'grp_leads', name: 'Engineering Leads' },
            { id: 'grp_eng', name: 'Engineering' },
            { id: 'grp_fin', name: 'Finance' },
            { id: 'grp_contractors', name: 'Contractors' },
          ],
          roleMappings: details?.roleMappings ?? [
            { groupId: 'grp_leads', roleKey: 'org:admin' },
            { groupId: 'grp_eng', roleKey: 'org:member' },
          ],
          testRun: {
            id: `dir_test_${enterpriseConnectionId}`,
            status: 'success',
            createdAt: Date.UTC(2026, 2, 16, 17, 10),
            email: 'ada@acme-corp.com',
            firstName: 'Ada',
            lastName: 'Lovelace',
          },
        },
      };
    },
    onRotateToken: directorySetup.onRotateToken,
    onSetCredentials: enterpriseConnectionId => {
      setDirectoryDetails(prev => ({
        ...prev,
        [enterpriseConnectionId]: {
          syncGroups: prev[enterpriseConnectionId]?.syncGroups ?? true,
          roleMappings: prev[enterpriseConnectionId]?.roleMappings ?? [],
          credentialsConfigured: true,
        },
      }));
      return Promise.resolve();
    },
    onTest: async id => {
      await directorySetup.onTest(id);
    },
    onSave: (enterpriseConnectionId, values) => {
      setItems(prev =>
        prev.map(item =>
          item.kind === 'directory' && item.enterpriseConnectionId === enterpriseConnectionId
            ? { ...item, enabled: values.enabled }
            : item,
        ),
      );
      setDirectoryDetails(prev => ({
        ...prev,
        [enterpriseConnectionId]: {
          syncGroups: values.syncGroups,
          roleMappings: values.roleMappings,
          credentialsConfigured:
            prev[enterpriseConnectionId]?.credentialsConfigured ?? (values.provider === 'google' ? true : null),
        },
      }));
      return Promise.resolve();
    },
    onDelete: enterpriseConnectionId => {
      setItems(prev =>
        prev.filter(item => !(item.kind === 'directory' && item.enterpriseConnectionId === enterpriseConnectionId)),
      );
      setDirectoryDetails(prev => {
        const next = { ...prev };
        delete next[enterpriseConnectionId];
        return next;
      });
      return Promise.resolve();
    },
  };

  return { ssoSetup, ssoManage, directorySetup, directoryManage };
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
  connections: { items: connections },
  onAddPolicy: noop,
  onManagePolicy: noop,
};

function buildStoryPolicy(
  id: string,
  values: AccessPolicyFormValues,
  status: AccessPolicyStatus,
  items: AccessConnection[],
): AccessPolicy {
  if (values.authKind === 'default') {
    return {
      id,
      isDefault: false,
      domains: values.domains,
      enrollmentMode: values.emailEnrollmentMode,
      status: null,
      authentication: null,
      canEdit: true,
    };
  }
  const ssoList = values.connectionIds
    .filter(Boolean)
    .map(connId => items.find(item => item.kind === 'sso' && item.id === connId))
    .filter((item): item is Extract<AccessConnection, { kind: 'sso' }> => Boolean(item))
    .map(item => ({ id: item.id, name: item.name, active: item.active }));
  const dirList =
    values.ssoProvisioning === 'directory' && values.directoryId
      ? items
          .filter(
            (item): item is Extract<AccessConnection, { kind: 'directory' }> =>
              item.kind === 'directory' && item.id === values.directoryId,
          )
          .map(item => ({ id: item.id, name: item.name }))
      : [];
  return {
    id,
    isDefault: false,
    domains: values.domains,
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
}

function useStoryPolicyModel(
  items: AccessConnection[],
  activeList: AccessPolicy[],
  setActiveList: Dispatch<SetStateAction<AccessPolicy[]>>,
  draftList: AccessPolicy[],
  setDraftList: Dispatch<SetStateAction<AccessPolicy[]>>,
): PolicyManageModel {
  const [ownedDomains, setOwnedDomains] = useState<string[]>(['acme.com', 'acme.io']);

  const upsertPolicy = (next: AccessPolicy) => {
    if (next.status === 'draft') {
      setActiveList(prev => prev.filter(item => item.id !== next.id));
      setDraftList(prev => [next, ...prev.filter(item => item.id !== next.id)]);
    } else {
      setDraftList(prev => prev.filter(item => item.id !== next.id));
      setActiveList(prev => [next, ...prev.filter(item => item.id !== next.id)]);
    }
  };

  return {
    canManageDomains: true,
    canConfigureSso: true,
    canConfigureDirectorySync: true,
    ownedDomains,
    onCreate: (values, status) => {
      const id = `policy_story_${activeList.length + draftList.length + 1}`;
      const created = buildStoryPolicy(id, values, status, items);
      upsertPolicy(created);
      return Promise.resolve(created);
    },
    onUpdate: (policyId, values, status) => {
      const updated = buildStoryPolicy(policyId, values, status, items);
      upsertPolicy(updated);
      return Promise.resolve(updated);
    },
    onPrepareOwnershipVerification: domain => {
      const normalized = domain.trim().toLowerCase();
      const verified = ownedDomains.includes(normalized);
      return Promise.resolve({
        domain: normalized,
        ownershipVerified: verified,
        txtRecordName: verified ? null : `_clerk-ownership.${normalized}`,
        txtRecordValue: verified ? null : `clerk-domain-verification=story_${normalized.replace(/\./g, '_')}`,
      });
    },
    onAttemptOwnershipVerification: domain => {
      const normalized = domain.trim().toLowerCase();
      setOwnedDomains(prev => (prev.includes(normalized) ? prev : [...prev, normalized]));
      return Promise.resolve({
        domain: normalized,
        ownershipVerified: true,
        txtRecordName: null,
        txtRecordValue: null,
      });
    },
    onPrepareAffiliationVerification: policyId => {
      const found = [...activeList, ...draftList].find(item => item.id === policyId);
      return Promise.resolve(found ?? activePolicies[0]);
    },
    onAttemptAffiliationVerification: (policyId, domain) => {
      const found = [...activeList, ...draftList].find(item => item.id === policyId);
      if (!found) {
        return Promise.resolve(activePolicies[0]);
      }
      const updated: AccessPolicy = {
        ...found,
        domains: found.domains.map(item => (item.name === domain ? { ...item, affiliationVerified: true } : item)),
      };
      upsertPolicy(updated);
      return Promise.resolve(updated);
    },
  };
}

export function Default() {
  const [items, setItems] = useState<AccessConnection[]>([]);
  const [activeList, setActiveList] = useState<AccessPolicy[]>([defaultPolicy]);
  const [draftList, setDraftList] = useState<AccessPolicy[]>([]);
  const { ssoSetup, ssoManage, directorySetup, directoryManage } = useStorySetupModels(items, setItems);
  const policyManage = useStoryPolicyModel(items, activeList, setActiveList, draftList, setDraftList);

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
        connections: { items },
        policyManage,
        ssoSetup,
        ssoManage,
        directorySetup,
        directoryManage,
      }}
    />
  );
}

export function ConnectionsOnly() {
  const [items, setItems] = useState<AccessConnection[]>([]);
  const [activeList, setActiveList] = useState<AccessPolicy[]>([defaultPolicy]);
  const [draftList, setDraftList] = useState<AccessPolicy[]>([]);
  const { ssoSetup, ssoManage, directorySetup, directoryManage } = useStorySetupModels(items, setItems);
  const policyManage = useStoryPolicyModel(items, activeList, setActiveList, draftList, setDraftList);

  return (
    <AccessPanelContent
      mode='connections'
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
        connections: { items },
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
      }}
    />
  );
}

export function ConnectionsTab() {
  const [items, setItems] = useState(connections);
  const { ssoSetup, ssoManage, directorySetup, directoryManage } = useStorySetupModels(items, setItems);

  return (
    <AccessPanelContent
      data={{ ...baseData, connections: { items }, ssoSetup, ssoManage, directorySetup, directoryManage }}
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
        connections: baseData.connections,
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
        connections: { items: [] },
      }}
    />
  );
}

export function Loading() {
  return <AccessPanelSkeleton />;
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
        connections: {
          ...baseData.connections,
          isError: true,
          onRetry: noop,
        },
      }}
    />
  );
}
