import type {
  AccessPolicyEnrollmentMode,
  AccessPolicyFallback,
  AccessPolicyProvisioning,
  AccessPolicyStatus,
  DirectorySyncProvider,
  DirectorySyncResource,
  EnterpriseConnectionResource,
  OrganizationAccessDomainOwnership,
  OrganizationAccessPolicyDomain,
  OrganizationAccessPolicyResource,
  OrganizationEnterpriseConnectionProvider,
} from '@clerk/shared/types';

export type {
  AccessPolicyEnrollmentMode,
  AccessPolicyFallback,
  AccessPolicyProvisioning,
  AccessPolicyStatus,
  DirectorySyncProvider,
  OrganizationAccessDomainOwnership,
  OrganizationAccessPolicyDomain,
  OrganizationEnterpriseConnectionProvider,
};

export type AccessPolicy = Pick<
  OrganizationAccessPolicyResource,
  'id' | 'isDefault' | 'domains' | 'enrollmentMode' | 'status' | 'authentication'
> & {
  canEdit?: boolean;
};

export interface AccessPolicyListPage {
  items: AccessPolicy[];
  page: number;
  pageSize: number;
  totalCount: number;
  isLoading?: boolean;
  isFetching?: boolean;
  isError?: boolean;
  onPageChange?: (page: number) => void;
  onRetry?: () => void;
}

export type AccessSsoConnection = Pick<
  EnterpriseConnectionResource,
  'id' | 'name' | 'provider' | 'active' | 'logoPublicUrl'
> & {
  kind: 'sso';
  canManage?: boolean;
};

export type AccessDirectoryConnection = Pick<
  DirectorySyncResource,
  'id' | 'name' | 'provider' | 'enabled' | 'paused'
> & {
  kind: 'directory';
  canManage?: boolean;
};

export type AccessConnection = AccessSsoConnection | AccessDirectoryConnection;

export interface AccessSsoConnectionListPage {
  items: AccessSsoConnection[];
  page: number;
  pageSize: number;
  totalCount: number;
  isLoading?: boolean;
  isFetching?: boolean;
  isError?: boolean;
  onPageChange?: (page: number) => void;
  onRetry?: () => void;
}

export interface AccessDirectoryConnectionListPage {
  items: AccessDirectoryConnection[];
  page: number;
  pageSize: number;
  totalCount: number;
  isLoading?: boolean;
  isFetching?: boolean;
  isError?: boolean;
  onPageChange?: (page: number) => void;
  onRetry?: () => void;
}

export type SsoMetadataMode = 'metadata' | 'file' | 'manual';

export interface SsoSetupValues {
  provider: OrganizationEnterpriseConnectionProvider;
  name: string;
  mode: SsoMetadataMode;
  metadataUrl: string;
  metadataFile: File | null;
  signOnUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  issuer: string;
  certificate: string;
  clientId: string;
  clientSecret: string;
}

export interface SsoCreatedConnection {
  id: string;
  provider: OrganizationEnterpriseConnectionProvider;
  name: string;
  acsUrl?: string;
  spEntityId?: string;
  redirectUri?: string;
}

export interface DirectoryGroupRoleMapping {
  groupId: string;
  roleKey: string;
}

export interface ConnectionTestRun {
  id: string;
  status: 'pending' | 'success' | 'failed';
  createdAt: number | null;
  errorCode?: string;
  errorTitle?: string;
  errorMessage?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  userActive?: boolean;
  userProvisionedAt?: number | null;
  groups?: Array<{ id: string; name: string }>;
  roleMappings?: DirectoryGroupRoleMapping[];
}

export interface SsoSetupModel {
  onCreate: (values: Pick<SsoSetupValues, 'provider' | 'name'>) => Promise<SsoCreatedConnection>;
  onSaveMetadata: (id: string, values: SsoSetupValues) => Promise<SsoCreatedConnection>;
  onStartTest: (id: string) => Promise<string>;
  onGetTestRuns: (id: string) => Promise<ConnectionTestRun[]>;
  onEnable: (id: string) => Promise<void>;
}

export interface SsoManageConnection extends SsoCreatedConnection {
  active: boolean;
  mode: SsoMetadataMode;
  metadataUrl: string;
  signOnUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  issuer: string;
  hasCertificate: boolean;
  clientId: string;
}

export interface SsoManageModel {
  connections: SsoManageConnection[];
  getRuns?: (id: string) => ConnectionTestRun[];
  onSave: (id: string, values: SsoSetupValues & { active: boolean; includeSettings: boolean }) => Promise<void>;
  onStartTest: (id: string) => Promise<string>;
  onRefreshTest: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export interface SsoManageScreenModel {
  connection: SsoManageConnection;
  runs: ConnectionTestRun[];
  onSave: (values: SsoSetupValues & { active: boolean; includeSettings: boolean }) => Promise<void>;
  onStartTest: () => Promise<string>;
  onRefreshTest: () => Promise<void>;
  onDelete: () => Promise<void>;
}

export interface DirectorySetupValues {
  provider: DirectorySyncProvider;
  name: string;
  subjectEmail: string;
  serviceAccountFile: File | null;
  syncGroups: boolean;
  roleMappings: DirectoryGroupRoleMapping[];
}

export interface DirectoryCreatedConnection {
  id: string;
  provider: DirectorySyncProvider;
  name: string;
  endpointUrl: string;
  apiKey: string | null;
}

export interface DirectoryRoleOption {
  key: string;
  name: string;
  description?: string;
}

export interface DirectorySetupModel {
  roles: DirectoryRoleOption[];
  defaultRoleName?: string;
  canManageRoles: boolean;
  onConfigure: (values: DirectorySetupValues) => Promise<DirectoryCreatedConnection>;
  onRotateToken: (directoryId: string) => Promise<string>;
  onTest: (directoryId: string) => Promise<ConnectionTestRun>;
  onSave: (directoryId: string, values: DirectorySetupValues) => Promise<void>;
}

export interface DirectoryManageSnapshot {
  directory: DirectoryCreatedConnection;
  enabled: boolean;
  syncGroups: boolean;
  credentialsConfigured: boolean | null;
  groups: Array<{ id: string; name: string }>;
  roleMappings: DirectoryGroupRoleMapping[];
  testRun: ConnectionTestRun | null;
  defaultRoleName?: string;
}

export type DirectoryManageScreenState =
  | { status: 'loading' }
  | { status: 'error'; onRetry: () => void }
  | { status: 'ready'; snapshot: DirectoryManageSnapshot };

export type DirectoryManageScreenModel =
  | { status: 'loading' }
  | { status: 'error'; onRetry: () => void }
  | {
      status: 'ready';
      snapshot: DirectoryManageSnapshot;
      roles: DirectoryRoleOption[];
      defaultRoleName?: string;
      canManageRoles: boolean;
      onRotateToken: () => Promise<string>;
      onSetCredentials: (values: Pick<DirectorySetupValues, 'subjectEmail' | 'serviceAccountFile'>) => Promise<void>;
      onTest: () => Promise<void>;
      onSave: (values: DirectorySetupValues & { enabled: boolean }) => Promise<void>;
      onDelete: () => Promise<void>;
    };

export interface DirectoryManageModel {
  roles: DirectoryRoleOption[];
  defaultRoleName?: string;
  canManageRoles: boolean;
  getSnapshot: (directoryId: string) => DirectoryManageScreenState;
  onRotateToken: (directoryId: string) => Promise<string>;
  onSetCredentials: (
    directoryId: string,
    values: Pick<DirectorySetupValues, 'subjectEmail' | 'serviceAccountFile'>,
  ) => Promise<void>;
  onTest: (directoryId: string) => Promise<void>;
  onSave: (directoryId: string, values: DirectorySetupValues & { enabled: boolean }) => Promise<void>;
  onDelete: (directoryId: string) => Promise<void>;
}

export type AccessPolicyAuthKind = 'default' | 'sso';

export type EmailPolicyEnrollmentMode = 'invitation_only' | 'invite_automatically' | 'request_access';

export interface AccessPolicyFormValues {
  domains: OrganizationAccessPolicyDomain[];
  authKind: AccessPolicyAuthKind;
  emailEnrollmentMode: EmailPolicyEnrollmentMode;
  ssoProvisioning: AccessPolicyProvisioning;
  connectionIds: string[];
  directoryId: string;
  fallback: AccessPolicyFallback;
  active: boolean;
}

export interface PolicyManageModel {
  canManageDomains?: boolean;
  canConfigureSso: boolean;
  canConfigureDirectorySync: boolean;
  enabledEmailEnrollmentModes?: EmailPolicyEnrollmentMode[];
  ownedDomains: string[];
  onCreate: (values: AccessPolicyFormValues, status: AccessPolicyStatus) => Promise<AccessPolicy>;
  onUpdate: (policyId: string, values: AccessPolicyFormValues, status: AccessPolicyStatus) => Promise<AccessPolicy>;
  onPrepareOwnershipVerification: (domain: string) => Promise<OrganizationAccessDomainOwnership>;
  onAttemptOwnershipVerification: (domain: string) => Promise<OrganizationAccessDomainOwnership>;
  onPrepareAffiliationVerification: (policyId: string, domain: string, emailAddress: string) => Promise<AccessPolicy>;
  onAttemptAffiliationVerification: (policyId: string, domain: string, code: string) => Promise<AccessPolicy>;
}

export interface AccessPanelOverviewData {
  canReadPolicies?: boolean;
  activePolicies: AccessPolicyListPage;
  draftPolicies: AccessPolicyListPage;
  ssoConnections: AccessSsoConnectionListPage;
  directories: AccessDirectoryConnectionListPage;
}

export interface AccessPanelCapabilities {
  canManagePolicy: boolean;
  canSetupSso: boolean;
  canManageSso: boolean;
  canSetupDirectory: boolean;
  canManageDirectory: boolean;
}

export interface AccessPanelData extends AccessPanelOverviewData {
  policyManage?: PolicyManageModel;
  ssoSetup?: SsoSetupModel;
  ssoManage?: SsoManageModel;
  directorySetup?: DirectorySetupModel;
  directoryManage?: DirectoryManageModel;
  onAddPolicy?: () => void;
  onManagePolicy?: (policy: AccessPolicy) => void;
  onAddSsoConnection?: () => void;
  onManageSsoConnection?: (connectionId: string) => void;
  onAddDirectoryConnection?: () => void;
  onManageDirectoryConnection?: (directory: AccessDirectoryConnection) => void;
}

export type AccessPanelModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | {
      status: 'ready';
      data: AccessPanelOverviewData;
      capabilities: AccessPanelCapabilities;
      ssoManageConnections: SsoManageConnection[];
    };
