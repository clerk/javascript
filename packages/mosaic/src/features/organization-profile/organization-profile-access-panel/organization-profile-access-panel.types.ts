import type {
  EnterpriseConnectionResource,
  OrganizationDomainResource,
  OrganizationEnrollmentMode,
} from '@clerk/shared/types';

export type OrganizationAccessPolicyStatus = 'active' | 'inactive' | 'draft';

export type OrganizationAccessAuthentication = 'default' | 'sso';

export type OrganizationAccessMfa = 'optional' | 'required';

export type OrganizationAccessEnrollmentMode = Exclude<OrganizationEnrollmentMode, 'enterprise_sso'> | 'directory_sync';

export interface OrganizationDomainOwnership {
  status: 'verified' | 'unverified';
  recordType: 'TXT';
  recordHost: string;
  recordValue: string;
}

export interface OrganizationAccessDomain extends Pick<OrganizationDomainResource, 'id' | 'name'> {
  associationVerified: boolean;
  ownership: OrganizationDomainOwnership;
}

export interface OrganizationAccessPolicy {
  id: string;
  isDefault: boolean;
  status: OrganizationAccessPolicyStatus;
  domainIds: string[];
  authentication: OrganizationAccessAuthentication;
  ssoConnectionIds: string[];
  mfa: OrganizationAccessMfa;
  reverificationHours: number;
  enrollmentMode: OrganizationAccessEnrollmentMode;
  directoryConnectionId: string | null;
}

export type OrganizationAccessPolicyInput = Omit<OrganizationAccessPolicy, 'id' | 'isDefault'>;

export type EnterpriseConnectionKind = 'sso' | 'directory';

export type EnterpriseConnectionProtocol = 'saml' | 'oidc' | 'scim';

export type OrganizationEnterpriseConnection = Pick<
  EnterpriseConnectionResource,
  'id' | 'name' | 'provider' | 'active' | 'logoPublicUrl'
>;

export interface DirectorySyncConnection {
  id: string;
  name: string;
  provider: string;
  active: boolean;
  logoPublicUrl: string | null;
}

export interface EnterpriseConnectionProviderOption {
  provider: string;
  name: string;
  protocol: EnterpriseConnectionProtocol;
  logoPublicUrl: string | null;
}

export type EnterpriseConnectionSetup =
  | {
      protocol: 'saml';
      connectionId: string;
      ssoUrl: string;
      audienceUri: string;
      testUrl: string;
      metadataUrl: string;
      idpSsoUrl: string;
      idpEntityId: string;
      idpCertificate: string;
    }
  | {
      protocol: 'oidc';
      connectionId: string;
      redirectUri: string;
      testUrl: string;
      discoveryUrl: string;
      clientId: string;
      clientSecret: string;
    }
  | { protocol: 'scim'; connectionId: string; scimBaseUrl: string; scimToken: string };

export type EnterpriseConnectionConfiguration =
  | { protocol: 'saml'; metadataUrl: string }
  | { protocol: 'saml'; idpSsoUrl: string; idpEntityId: string; idpCertificate: string }
  | { protocol: 'oidc'; discoveryUrl: string; clientId: string; clientSecret: string };

export interface EnterpriseConnectionTestAttribute {
  source: string | null;
  target: string;
  value: string | null;
}

export interface EnterpriseConnectionTestRun {
  id: string;
  status: 'success' | 'failed';
  summary: string;
  createdAt: Date;
  error: { message: string; steps: string[]; documentationUrl: string | null } | null;
  attributes: EnterpriseConnectionTestAttribute[];
}

export interface OrganizationAccessData {
  policies: OrganizationAccessPolicy[];
  domains: OrganizationAccessDomain[];
  ssoConnections: OrganizationEnterpriseConnection[];
  directoryConnections: DirectorySyncConnection[];
  ssoProviders: EnterpriseConnectionProviderOption[];
  directoryProviders: EnterpriseConnectionProviderOption[];
}

export interface OrganizationAccessCallbacks {
  onSavePolicy: (policyId: string | null, input: OrganizationAccessPolicyInput) => Promise<void>;
  onDeletePolicy?: (policyId: string) => Promise<void>;
  onAddDomain: (name: string) => Promise<OrganizationAccessDomain>;
  onVerifyDomainOwnership: (domainId: string) => Promise<void>;
  onStartConnection: (kind: EnterpriseConnectionKind, provider: string) => Promise<EnterpriseConnectionSetup>;
  onConfigureConnection: (connectionId: string, configuration: EnterpriseConnectionConfiguration) => Promise<void>;
  onTestConnection: (kind: EnterpriseConnectionKind, connectionId: string) => Promise<EnterpriseConnectionTestRun[]>;
  onFinishConnection: (kind: EnterpriseConnectionKind, connectionId: string) => Promise<void>;
  onSetConnectionActive?: (kind: EnterpriseConnectionKind, connectionId: string, active: boolean) => Promise<void>;
  onDeleteConnection?: (kind: EnterpriseConnectionKind, connectionId: string) => Promise<void>;
}

export type OrganizationAccessModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | (OrganizationAccessData & OrganizationAccessCallbacks & { status: 'ready' });

export type OrganizationAccessReadyModel = Extract<OrganizationAccessModel, { status: 'ready' }>;

export interface EnterpriseConnectionAttributeStatement {
  name: string;
  value: string;
  required: boolean;
}
