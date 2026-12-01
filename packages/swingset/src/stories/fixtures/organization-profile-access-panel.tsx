import { OrganizationProfileAccessPanel } from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/organization-profile-access-panel';
import type {
  DirectorySyncConnection,
  EnterpriseConnectionKind,
  EnterpriseConnectionProviderOption,
  EnterpriseConnectionSetup,
  EnterpriseConnectionTestRun,
  OrganizationAccessDomain,
  OrganizationAccessPolicy,
  OrganizationAccessReadyModel,
  OrganizationEnterpriseConnection,
} from '@clerk/mosaic/features/organization-profile/organization-profile-access-panel/organization-profile-access-panel.types';
import { useRef, useState } from 'react';

import { useChaosFixture } from '@/components/ChaosProvider';
import { chaosCompany, chaosSlug } from '@/lib/chaos';

const settleAfter = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

const logo = (name: string) => `https://img.clerk.com/static/${name}.svg`;

export const accessSsoProviders: EnterpriseConnectionProviderOption[] = [
  { provider: 'saml_okta', name: 'Okta Workforce', protocol: 'saml', logoPublicUrl: logo('okta') },
  {
    provider: 'saml_microsoft',
    name: 'Microsoft Entra (formerly AD)',
    protocol: 'saml',
    logoPublicUrl: logo('microsoft'),
  },
  { provider: 'saml_google', name: 'Google Workspace', protocol: 'saml', logoPublicUrl: logo('google') },
  { provider: 'saml_custom', name: 'Custom SAML Provider', protocol: 'saml', logoPublicUrl: null },
  { provider: 'oidc_custom', name: 'OIDC Provider', protocol: 'oidc', logoPublicUrl: null },
];

export const accessDirectoryProviders: EnterpriseConnectionProviderOption[] = [
  { provider: 'scim_okta', name: 'Okta', protocol: 'scim', logoPublicUrl: logo('okta') },
  { provider: 'scim_microsoft', name: 'Microsoft Entra', protocol: 'scim', logoPublicUrl: logo('microsoft') },
  { provider: 'scim_custom', name: 'Custom SCIM Provider', protocol: 'scim', logoPublicUrl: null },
];

const acmedev: OrganizationAccessDomain = {
  id: 'dom_acmedev',
  name: 'acmedev.org',
  associationVerified: true,
  ownership: {
    status: 'unverified',
    recordType: 'TXT',
    recordHost: '_clerk-verification.acmedev.org',
    recordValue: 'domain-verify=nt0s3t26nasu3yaiosjef',
  },
};

const defaultPolicy: OrganizationAccessPolicy = {
  id: 'pol_default',
  isDefault: true,
  status: 'active',
  domainIds: [],
  authentication: 'default',
  ssoConnectionIds: [],
  mfa: 'optional',
  reverificationHours: 24,
  enrollmentMode: 'manual_invitation',
  directoryConnectionId: null,
};

const oktaEngineering: OrganizationEnterpriseConnection = {
  id: 'ent_okta_engineering',
  name: 'Okta Engineering',
  provider: 'saml_okta',
  active: true,
  logoPublicUrl: logo('okta'),
};

const oktaMarketing: OrganizationEnterpriseConnection = {
  id: 'ent_okta_marketing',
  name: 'Okta Marketing',
  provider: 'saml_okta',
  active: true,
  logoPublicUrl: logo('okta'),
};

const entra: OrganizationEnterpriseConnection = {
  id: 'ent_entra',
  name: 'Microsoft Entra',
  provider: 'saml_microsoft',
  active: false,
  logoPublicUrl: logo('microsoft'),
};

const oktaDirectory: DirectorySyncConnection = {
  id: 'dir_okta',
  name: 'Okta Directory',
  provider: 'scim_okta',
  active: true,
  logoPublicUrl: logo('okta'),
};

interface AccessFixtureState {
  policies: OrganizationAccessPolicy[];
  domains: OrganizationAccessDomain[];
  ssoConnections: OrganizationEnterpriseConnection[];
  directoryConnections: DirectorySyncConnection[];
}

const emptyState: AccessFixtureState = {
  policies: [defaultPolicy],
  domains: [],
  ssoConnections: [],
  directoryConnections: [],
};

function populatedState(): AccessFixtureState {
  const verified = { ...acmedev, ownership: { ...acmedev.ownership, status: 'verified' as const } };
  return {
    domains: [verified],
    ssoConnections: [oktaEngineering, oktaMarketing, entra],
    directoryConnections: [oktaDirectory],
    policies: [
      {
        id: 'pol_acmedev',
        isDefault: false,
        status: 'active',
        domainIds: [verified.id],
        authentication: 'sso',
        ssoConnectionIds: [oktaEngineering.id, oktaMarketing.id],
        mfa: 'required',
        reverificationHours: 24,
        enrollmentMode: 'directory_sync',
        directoryConnectionId: oktaDirectory.id,
      },
      {
        id: 'pol_contractors',
        isDefault: false,
        status: 'draft',
        domainIds: [],
        authentication: 'default',
        ssoConnectionIds: [],
        mfa: 'optional',
        reverificationHours: 12,
        enrollmentMode: 'automatic_suggestion',
        directoryConnectionId: null,
      },
      defaultPolicy,
    ],
  };
}

function toChaos(state: AccessFixtureState): AccessFixtureState {
  return {
    ...state,
    domains: state.domains.map((domain, index) => {
      const name = `${chaosSlug(index)}.example.com`;
      return { ...domain, name, ownership: { ...domain.ownership, recordHost: `_clerk-verification.${name}` } };
    }),
    ssoConnections: state.ssoConnections.map((connection, index) => ({
      ...connection,
      name: `${chaosCompany(index)} SSO`,
    })),
    directoryConnections: state.directoryConnections.map((connection, index) => ({
      ...connection,
      name: `${chaosCompany(index + 3)} Directory`,
    })),
  };
}

function failedRun(kind: EnterpriseConnectionKind, attempt: number): EnterpriseConnectionTestRun {
  return {
    id: `run_${attempt}`,
    status: 'failed',
    summary: kind === 'sso' ? 'User not added' : 'User not provisioned',
    createdAt: new Date(Date.UTC(2026, 8, 1, 4, 32) + attempt * 60_000),
    error: {
      message: kind === 'sso' ? 'SAML SSO user attribute missing: mail' : 'SCIM user attribute missing: userName',
      steps: [
        "In your identity provider's dashboard, find your application.",
        `Verify that the '${kind === 'sso' ? 'mail' : 'userName'}' attribute is mapped to the user's email address.`,
        `Ensure that the '${kind === 'sso' ? 'mail' : 'userName'}' attribute is properly mapped to the user's email address field.`,
      ],
      documentationUrl: 'https://clerk.com/docs/authentication/enterprise-connections/overview',
    },
    attributes: [
      { source: null, target: 'Email address', value: null },
      { source: 'firstName', target: 'First name', value: 'John' },
      { source: 'lastName', target: 'Last name', value: 'Smith' },
    ],
  };
}

function passedRun(kind: EnterpriseConnectionKind, attempt: number): EnterpriseConnectionTestRun {
  return {
    id: `run_${attempt}`,
    status: 'success',
    summary: kind === 'sso' ? 'User signed in' : 'User provisioned',
    createdAt: new Date(Date.UTC(2026, 8, 1, 4, 32) + attempt * 60_000),
    error: null,
    attributes: [
      { source: kind === 'sso' ? 'mail' : 'userName', target: 'Email address', value: 'john@acmedev.org' },
      { source: 'firstName', target: 'First name', value: 'John' },
      { source: 'lastName', target: 'Last name', value: 'Smith' },
    ],
  };
}

const samlIdpSettings: Record<string, { metadataUrl: string; idpSsoUrl: string; idpEntityId: string }> = {
  saml_okta: {
    metadataUrl: 'https://acmedev.okta.com/app/exk8f2a9c3Lq4x7/sso/saml/metadata',
    idpSsoUrl: 'https://acmedev.okta.com/app/acmedev_app_1/exk8f2a9c3Lq4x7/sso/saml',
    idpEntityId: 'http://www.okta.com/exk8f2a9c3Lq4x7',
  },
  saml_microsoft: {
    metadataUrl:
      'https://login.microsoftonline.com/4f8a2c91-e7d6-4b0f-9a3e-2d1c5b7a8e90/federationmetadata/2007-06/federationmetadata.xml',
    idpSsoUrl: 'https://login.microsoftonline.com/4f8a2c91-e7d6-4b0f-9a3e-2d1c5b7a8e90/saml2',
    idpEntityId: 'https://sts.windows.net/4f8a2c91-e7d6-4b0f-9a3e-2d1c5b7a8e90/',
  },
  saml_google: {
    metadataUrl: 'https://accounts.google.com/o/saml2/metadata?idpid=C03x8acme',
    idpSsoUrl: 'https://accounts.google.com/o/saml2/idp?idpid=C03x8acme',
    idpEntityId: 'https://accounts.google.com/o/saml2?idpid=C03x8acme',
  },
};

const customSamlIdpSettings = {
  metadataUrl: 'https://sso.acmedev.org/saml/metadata',
  idpSsoUrl: 'https://sso.acmedev.org/saml/login',
  idpEntityId: 'https://sso.acmedev.org/saml',
};

const idpCertificate =
  'MIIDqDCCApCgAwIBAgIGAYv7ZQ3sMA0GCSqGSIb3DQEBCwUAMIGUMQswCQYDVQQGEwJVUzETMBEGA1UECAwKQ2FsaWZvcm5pYTEWMBQGA1UEBwwNU2FuIEZyYW5jaXNjbzENMAsGA1UECgwEQWNtZTEUMBIGA1UECwwLU1NPUHJvdmlkZXI=';

function setupFor(provider: EnterpriseConnectionProviderOption, connectionId: string): EnterpriseConnectionSetup {
  const base = `https://accounts.acmedev.org/v1`;
  if (provider.protocol === 'oidc') {
    return {
      protocol: 'oidc',
      connectionId,
      redirectUri: `${base}/oauth_callback/${connectionId}`,
      testUrl: `${base}/sso/test/${connectionId}`,
      discoveryUrl: 'https://auth.acmedev.org/.well-known/openid-configuration',
      clientId: '0oa8f2a9c3Lq4x7acme',
      clientSecret: 'kH3v9Qz2mW8rT5yN1pL6xB4cD7',
    };
  }
  if (provider.protocol === 'scim') {
    return {
      protocol: 'scim',
      connectionId,
      scimBaseUrl: `${base}/scim/${connectionId}`,
      scimToken: 'scim_live_4f8a2c91e7d64b0f9a3e',
    };
  }
  return {
    protocol: 'saml',
    connectionId,
    ssoUrl: `${base}/saml/acs/${connectionId}`,
    audienceUri: `${base}/saml/metadata/${connectionId}`,
    testUrl: `${base}/sso/test/${connectionId}`,
    ...(samlIdpSettings[provider.provider] ?? customSamlIdpSettings),
    idpCertificate,
  };
}

export function useOrganizationAccessFixture(): OrganizationAccessReadyModel {
  const seed = useChaosFixture(emptyState, () => toChaos(populatedState()));
  const [state, setState] = useState(seed);
  const counter = useRef(0);
  const verifyAttempts = useRef(new Map<string, number>());
  const testRuns = useRef(new Map<string, EnterpriseConnectionTestRun[]>());
  const pending = useRef(new Map<string, EnterpriseConnectionProviderOption>());
  const nextId = (prefix: string) => {
    counter.current += 1;
    return `${prefix}_${counter.current}`;
  };

  return {
    status: 'ready',
    ...state,
    ssoProviders: accessSsoProviders,
    directoryProviders: accessDirectoryProviders,
    onSavePolicy: async (policyId, input) => {
      await settleAfter(900);
      setState(current => ({
        ...current,
        policies: policyId
          ? current.policies.map(policy => (policy.id === policyId ? { ...policy, ...input } : policy))
          : [{ ...input, id: nextId('pol'), isDefault: false }, ...current.policies],
      }));
    },
    onDeletePolicy: async policyId => {
      await settleAfter(800);
      setState(current => ({ ...current, policies: current.policies.filter(policy => policy.id !== policyId) }));
    },
    onAddDomain: async name => {
      await settleAfter(700);
      const existing = state.domains.find(domain => domain.name === name);
      if (existing) {
        return existing;
      }
      const domain: OrganizationAccessDomain = {
        id: nextId('dom'),
        name,
        associationVerified: true,
        ownership: {
          status: 'unverified',
          recordType: 'TXT',
          recordHost: `_clerk-verification.${name}`,
          recordValue: `domain-verify=${Math.random().toString(36).slice(2, 22)}`,
        },
      };
      setState(current => ({ ...current, domains: [...current.domains, domain] }));
      return domain;
    },
    onVerifyDomainOwnership: async domainId => {
      await settleAfter(1800);
      const attempts = (verifyAttempts.current.get(domainId) ?? 0) + 1;
      verifyAttempts.current.set(domainId, attempts);
      if (attempts < 2) {
        return;
      }
      setState(current => ({
        ...current,
        domains: current.domains.map(domain =>
          domain.id === domainId ? { ...domain, ownership: { ...domain.ownership, status: 'verified' } } : domain,
        ),
      }));
    },
    onStartConnection: async (kind, provider) => {
      await settleAfter(700);
      const option = (kind === 'sso' ? accessSsoProviders : accessDirectoryProviders).find(
        candidate => candidate.provider === provider,
      );
      if (!option) {
        throw new Error(`Unknown provider ${provider}`);
      }
      const connectionId = nextId(kind === 'sso' ? 'ent' : 'dir');
      pending.current.set(connectionId, option);
      return setupFor(option, connectionId);
    },
    onConfigureConnection: async () => {
      await settleAfter(900);
    },
    onTestConnection: async (kind, connectionId) => {
      await settleAfter(1200);
      const runs = testRuns.current.get(connectionId) ?? [];
      const attempt = runs.length + 1;
      const next = [attempt === 1 ? failedRun(kind, attempt) : passedRun(kind, attempt), ...runs];
      testRuns.current.set(connectionId, next);
      return next;
    },
    onFinishConnection: async (kind, connectionId) => {
      await settleAfter(900);
      const option = pending.current.get(connectionId);
      if (!option) {
        throw new Error(`Unknown connection ${connectionId}`);
      }
      const connection = {
        id: connectionId,
        name: option.name,
        provider: option.provider,
        active: true,
        logoPublicUrl: option.logoPublicUrl,
      };
      setState(current =>
        kind === 'sso'
          ? { ...current, ssoConnections: [...current.ssoConnections, connection] }
          : { ...current, directoryConnections: [...current.directoryConnections, connection] },
      );
    },
    onSetConnectionActive: async (kind, connectionId, active) => {
      await settleAfter(800);
      const update = <T extends { id: string; active: boolean }>(connections: T[]) =>
        connections.map(connection => (connection.id === connectionId ? { ...connection, active } : connection));
      setState(current =>
        kind === 'sso'
          ? { ...current, ssoConnections: update(current.ssoConnections) }
          : { ...current, directoryConnections: update(current.directoryConnections) },
      );
    },
    onDeleteConnection: async (kind, connectionId) => {
      await settleAfter(800);
      setState(current =>
        kind === 'sso'
          ? {
              ...current,
              ssoConnections: current.ssoConnections.filter(connection => connection.id !== connectionId),
              policies: current.policies.map(policy => ({
                ...policy,
                ssoConnectionIds: policy.ssoConnectionIds.filter(id => id !== connectionId),
              })),
            }
          : {
              ...current,
              directoryConnections: current.directoryConnections.filter(connection => connection.id !== connectionId),
              policies: current.policies.map(policy =>
                policy.directoryConnectionId === connectionId ? { ...policy, directoryConnectionId: null } : policy,
              ),
            },
      );
    },
  };
}

export function AccessPanelExample() {
  const model = useOrganizationAccessFixture();
  return <OrganizationProfileAccessPanel model={model} />;
}
