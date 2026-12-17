import { Button } from '@clerk/mosaic/components/button';
import { AccessPanelContent } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/organization-profile-access-panel';
import type {
  AccessConnection,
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
import { type Dispatch, type SetStateAction, useEffect, useState } from 'react';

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
  ssoItems: AccessSsoConnection[],
  setSsoItems: Dispatch<SetStateAction<AccessSsoConnection[]>>,
  directoryItems: AccessDirectoryConnection[],
  setDirectoryItems: Dispatch<SetStateAction<AccessDirectoryConnection[]>>,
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
    dir_scim_1: {
      syncGroups: true,
      roleMappings: [
        { groupId: 'grp_leads', roleKey: 'org:admin' },
        { groupId: 'grp_eng', roleKey: 'org:member' },
      ],
      credentialsConfigured: null,
    },
    dir_google_1: {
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
    onCreate: ({ provider, name }) => {
      const id = `ent_story_${ssoItems.length + 1}`;
      const created: SsoManageConnection = {
        id,
        provider,
        name,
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
      setSsoItems(prev => [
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
        acsUrl: `https://clerk.acme.com/v1/saml/acs/${id}`,
        spEntityId: `https://clerk.acme.com/v1/saml/metadata/${id}`,
        redirectUri: `https://clerk.acme.com/v1/oauth_callback/${id}`,
      }),
    onStartTest: id => Promise.resolve(`https://clerk.acme.com/v1/sso_connections/${id}/test`),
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
      setSsoItems(prev => prev.map(item => (item.id === id ? { ...item, active: true } : item)));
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
      const id = `dir_story_${directoryItems.length + 1}`;
      const createdDirectory: AccessDirectoryConnection = {
        kind: 'directory',
        id,
        name: values.name,
        provider: values.provider,
        enabled: false,
        paused: false,
        canManage: true,
      };
      setDirectoryItems(prev => [...prev, createdDirectory]);
      return Promise.resolve({
        id,
        provider: values.provider,
        name: values.name,
        endpointUrl: `https://scim.clerk.acme.com/v2/${id}`,
        apiKey: values.provider === 'google' ? null : 'scim_live_demo_token_8a9f2c',
      });
    },
    onRotateToken: () => Promise.resolve('scim_live_rotated_token_4d2e1b'),
    onTest: directoryId =>
      Promise.resolve({
        id: `dir_test_${directoryId}`,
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
    onSave: (directoryId, values) => {
      setDirectoryItems(prev => prev.map(item => (item.id === directoryId ? { ...item, enabled: true } : item)));
      setDirectoryDetails(prev => ({
        ...prev,
        [directoryId]: {
          syncGroups: values.syncGroups,
          roleMappings: values.roleMappings,
          credentialsConfigured:
            values.provider === 'google' ? true : (prev[directoryId]?.credentialsConfigured ?? null),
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
      setSsoItems(prev =>
        prev.map(item => (item.id === id ? { ...item, name: values.name, active: values.active } : item)),
      );
      return Promise.resolve();
    },
    onStartTest: ssoSetup.onStartTest,
    onRefreshTest: async id => {
      await ssoSetup.onGetTestRuns(id);
    },
    onDelete: id => {
      setSsoDetails(prev => prev.filter(item => item.id !== id));
      setSsoItems(prev => prev.filter(item => item.id !== id));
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
          enabled: existing ? existing.enabled : true,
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
            id: `dir_test_${directoryId}`,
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
    onSetCredentials: directoryId => {
      setDirectoryDetails(prev => ({
        ...prev,
        [directoryId]: {
          syncGroups: prev[directoryId]?.syncGroups ?? true,
          roleMappings: prev[directoryId]?.roleMappings ?? [],
          credentialsConfigured: true,
        },
      }));
      return Promise.resolve();
    },
    onTest: async id => {
      await directorySetup.onTest(id);
    },
    onSave: (directoryId, values) => {
      setDirectoryItems(prev =>
        prev.map(item => (item.id === directoryId ? { ...item, enabled: values.enabled } : item)),
      );
      setDirectoryDetails(prev => ({
        ...prev,
        [directoryId]: {
          syncGroups: values.syncGroups,
          roleMappings: values.roleMappings,
          credentialsConfigured:
            prev[directoryId]?.credentialsConfigured ?? (values.provider === 'google' ? true : null),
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
  const [ssoItems, setSsoItems] = useState<AccessSsoConnection[]>([]);
  const [directoryItems, setDirectoryItems] = useState<AccessDirectoryConnection[]>([]);
  const [activeList, setActiveList] = useState<AccessPolicy[]>([defaultPolicy]);
  const [draftList, setDraftList] = useState<AccessPolicy[]>([]);
  const { ssoSetup, ssoManage, directorySetup, directoryManage } = useStorySetupModels(
    ssoItems,
    setSsoItems,
    directoryItems,
    setDirectoryItems,
  );
  const policyManage = useStoryPolicyModel(
    [...ssoItems, ...directoryItems],
    activeList,
    setActiveList,
    draftList,
    setDraftList,
  );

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
  const [ssoItems, setSsoItems] = useState(ssoConnections);
  const [directoryItems, setDirectoryItems] = useState(directoryConnections);
  const { ssoSetup, ssoManage, directorySetup, directoryManage } = useStorySetupModels(
    ssoItems,
    setSsoItems,
    directoryItems,
    setDirectoryItems,
  );

  return (
    <AccessPanelContent
      data={{
        ...baseData,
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
