export type AccessProvider = 'okta' | 'entra' | 'google' | 'saml' | 'oidc';
export type ConnectionKind = 'sso' | 'directory';

export interface AccessDomain {
  name: string;
  verified: boolean;
  affiliationVerified?: boolean;
}

export interface AccessPolicy {
  id: string;
  status: 'draft' | 'active' | 'inactive';
  domains: AccessDomain[];
  authentication: 'default' | 'sso';
  ssoConnectionIds: string[];
  enrollment: 'invitation' | 'automatic' | 'request' | 'directory' | 'blocked';
  connectionNames?: Record<string, string>;
  canEdit?: boolean;
  directoryConnectionId: string | null;
}

export interface ConnectionConfiguration {
  name: string;
  provider: AccessProvider;
  mode: 'metadata' | 'file' | 'manual';
  metadataUrl: string;
  metadataFile: File | null;
  signOnUrl: string;
  issuer: string;
  certificate: string;
  clientId: string;
  clientSecret: string;
  tokenUrl: string;
  userInfoUrl: string;
  ssoConnectionId: string;
  groupRoles: Record<string, string>;
  serviceAccountFile: File | null;
  subjectEmail: string;
  syncGroups: boolean;
  domains?: string[];
  enabled?: boolean;
  directoryAttributeMapping?: Record<string, string>;
}

export interface AccessConnection {
  id: string;
  kind: ConnectionKind;
  status?: 'active' | 'inactive';
  configuration: ConnectionConfiguration;
  endpointUrl?: string;
  signOnUrl?: string;
  audience?: string;
  redirectUri?: string;
  token?: string;
  canManage?: boolean;
}

export interface ConnectionTestResult {
  id?: string;
  createdAt?: number;
  success: boolean;
  failureMessage?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  groups?: string[];
  groupNames?: Record<string, string>;
  groupRoles?: Record<string, string>;
  pending?: boolean;
}

export interface AccessRole {
  key: string;
  name: string;
}

export interface AccessDnsRecord {
  name: string;
  value: string;
}

export interface AccessDomainVerificationData {
  policies: AccessPolicy[];
  defaultPolicy?: AccessPolicy;
  onPrepareDomain?: (name: string) => Promise<AccessDnsRecord | null>;
  onVerifyDomain?: (name: string) => Promise<boolean>;
}

export interface AccessPolicyEditorData extends AccessDomainVerificationData {
  connections: AccessConnection[];
  canCreateSso?: boolean;
  canCreateDirectory?: boolean;
  canEditPolicyAuthentication?: boolean;
  onSavePolicy: (policy: AccessPolicy) => Promise<void>;
}

export interface AccessSsoSetupData {
  eligibleSsoDomains?: string[];
  onSaveSso?: (values: ConnectionConfiguration, id?: string) => Promise<AccessConnection>;
  onEnableSso?: (id: string) => Promise<AccessConnection>;
  onStartSsoTest?: (id: string) => Promise<string>;
  onTestSso?: (id: string) => Promise<ConnectionTestResult>;
}

export interface AccessDirectorySetupData {
  connections: AccessConnection[];
  roles?: AccessRole[];
  defaultRoleKey?: string;
  canManageDirectoryRoles?: boolean;
  directoryReadyToRotate?: boolean;
  onConfigureDirectory?: (values: ConnectionConfiguration, id?: string) => Promise<AccessConnection>;
  onSaveDirectory?: (values: ConnectionConfiguration, id?: string) => Promise<AccessConnection>;
  onTestDirectory?: (values: ConnectionConfiguration, id?: string) => Promise<ConnectionTestResult>;
  onRotateDirectoryToken?: (id: string) => Promise<string>;
}

export type AccessManageConnectionData = Pick<
  AccessSsoSetupData,
  'onSaveSso' | 'onEnableSso' | 'onStartSsoTest' | 'onTestSso'
> &
  Pick<
    AccessDirectorySetupData,
    | 'roles'
    | 'defaultRoleKey'
    | 'canManageDirectoryRoles'
    | 'directoryReadyToRotate'
    | 'onSaveDirectory'
    | 'onTestDirectory'
    | 'onRotateDirectoryToken'
  >;

export type AccessPoliciesTableData = Pick<AccessDomainVerificationData, 'defaultPolicy'> & {
  connections: AccessConnection[];
};

export interface AccessData extends AccessPolicyEditorData, AccessSsoSetupData, AccessDirectorySetupData {
  canCreatePolicy?: boolean;
  newPolicyAuthentication?: AccessPolicy['authentication'];
  connectionLoadError?: boolean;
  retryConnections?: () => Promise<void>;
  isLoadingConnections?: boolean;
  policyListError?: boolean;
  retryPolicies?: () => Promise<void>;
  loadMorePolicies?: () => void;
  isLoadingMorePolicies?: boolean;
  loadPolicy?: (id: string) => Promise<AccessPolicy>;
  onManageDirectory?: (parentId: string | null) => void;
}
