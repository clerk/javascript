import { useDirectorySetupModel, useSsoSetupModel } from './access-connection-setup.model';
import { directoryProviderForSso } from './access-connection-setup.utils';
import { useDirectorySetupController } from './access-directory-setup.controller';
import { AccessDirectorySetupView } from './access-directory-setup.view';
import type { ReadyDirectoryManageModel } from './access-manage-connection.controller';
import { useManageDirectoryController, useManageSsoController } from './access-manage-connection.controller';
import { useManageDirectoryModel, useManageSsoModel } from './access-manage-connection.model';
import {
  AccessManageDirectoryStatusView,
  AccessManageDirectoryView,
  AccessManageSsoView,
} from './access-manage-connection.view';
import { useAccessPolicyFormController } from './access-policy-form.controller';
import { useAccessPolicyFormModel } from './access-policy-form.model';
import { AccessPolicyFormView } from './access-policy-form.view';
import { useSsoSetupController } from './access-sso-setup.controller';
import { AccessSsoSetupView } from './access-sso-setup.view';
import type { ActiveSetupModal, CreatedDirectoryTarget } from './organization-profile-access-panel.controller';
import { useAccessPanelController } from './organization-profile-access-panel.controller';
import { useOrganizationProfileAccessPanelModel } from './organization-profile-access-panel.model';
import { AccessPanelSkeleton } from './organization-profile-access-panel.skeleton';
import type {
  AccessConnection,
  AccessDirectoryConnection,
  AccessPanelCapabilities,
  AccessPanelData,
  AccessPanelOverviewData,
  AccessPolicy,
  AccessPolicyFormValues,
  DirectoryManageScreenModel,
  DirectorySetupModel,
  DirectorySyncProvider,
  PolicyManageModel,
  SsoManageConnection,
  SsoManageScreenModel,
  SsoSetupModel,
} from './organization-profile-access-panel.types';
import { OrganizationProfileAccessPanelView } from './organization-profile-access-panel.view';

function AccessPolicyForm({
  mode,
  policy,
  draft,
  allPolicies,
  connections,
  model,
  verifiedOwnedDomains,
  onDomainOwned,
  connectionsOnly,
  onBack,
  onPolicyUpdated,
  onAddSso,
  onManageSso,
  onAddDirectory,
  onManageDirectory,
}: {
  mode: 'add' | 'manage';
  policy?: AccessPolicy;
  draft?: AccessPolicyFormValues;
  allPolicies: AccessPolicy[];
  connections: AccessConnection[];
  model: PolicyManageModel;
  verifiedOwnedDomains?: string[];
  onDomainOwned?: (domain: string) => void;
  connectionsOnly?: boolean;
  onBack: () => void;
  onPolicyUpdated?: (updated: AccessPolicy) => void;
  onAddSso?: (onCreated: (connectionId: string) => void) => void;
  onManageSso?: (connectionId: string, draft: AccessPolicyFormValues) => void;
  onAddDirectory?: (onCreated: (directory: CreatedDirectoryTarget) => void, connectionIds: string[]) => void;
  onManageDirectory?: (directory: AccessDirectoryConnection, draft: AccessPolicyFormValues) => void;
}) {
  const controller = useAccessPolicyFormController({
    mode,
    policy,
    draft,
    allPolicies,
    connections,
    model,
    verifiedOwnedDomains,
    onDomainOwned,
    connectionsOnly,
    onBack,
    onPolicyUpdated,
  });

  return (
    <AccessPolicyFormView
      controller={controller}
      onBack={onBack}
      onAddSso={onAddSso}
      onManageSso={onManageSso}
      onAddDirectory={onAddDirectory}
      onManageDirectory={onManageDirectory}
    />
  );
}

function ConnectedPolicyForm({
  mode,
  policy,
  draft,
  allPolicies,
  connections,
  verifiedOwnedDomains,
  onDomainOwned,
  onBack,
  onPolicyUpdated,
  onAddSso,
  onManageSso,
  onAddDirectory,
  onManageDirectory,
}: Omit<Parameters<typeof AccessPolicyForm>[0], 'model'>) {
  const model = useAccessPolicyFormModel();
  if (!model) {
    return null;
  }
  return (
    <AccessPolicyForm
      mode={mode}
      policy={policy}
      draft={draft}
      allPolicies={allPolicies}
      connections={connections}
      model={model}
      verifiedOwnedDomains={verifiedOwnedDomains}
      onDomainOwned={onDomainOwned}
      onBack={onBack}
      onPolicyUpdated={onPolicyUpdated}
      onAddSso={onAddSso}
      onManageSso={onManageSso}
      onAddDirectory={onAddDirectory}
      onManageDirectory={onManageDirectory}
    />
  );
}

function AccessManageSso({
  model,
  backLabel,
  onBack,
}: {
  model: SsoManageScreenModel;
  backLabel?: string;
  onBack: () => void;
}) {
  const controller = useManageSsoController({ model, onBack });
  return (
    <AccessManageSsoView
      controller={controller}
      backLabel={backLabel}
      onBack={onBack}
    />
  );
}

function ConnectedManageSso({
  connectionId,
  backLabel,
  onBack,
}: {
  connectionId: string;
  backLabel?: string;
  onBack: () => void;
}) {
  const model = useManageSsoModel({ connectionId });
  if (!model) {
    return null;
  }
  return (
    <AccessManageSso
      model={model}
      backLabel={backLabel}
      onBack={onBack}
    />
  );
}

function AccessManageDirectoryReady({
  model,
  backLabel,
  connectionsOnly,
  onBack,
}: {
  model: ReadyDirectoryManageModel;
  backLabel?: string;
  connectionsOnly?: boolean;
  onBack: () => void;
}) {
  const controller = useManageDirectoryController({ model, onBack });
  return (
    <AccessManageDirectoryView
      controller={controller}
      backLabel={backLabel}
      connectionsOnly={connectionsOnly}
      onBack={onBack}
    />
  );
}

function AccessManageDirectory({
  model,
  backLabel,
  connectionsOnly,
  onBack,
}: {
  model: DirectoryManageScreenModel;
  backLabel?: string;
  connectionsOnly?: boolean;
  onBack: () => void;
}) {
  if (model.status === 'loading') {
    return (
      <AccessManageDirectoryStatusView
        status='loading'
        backLabel={backLabel}
        onBack={onBack}
      />
    );
  }
  if (model.status === 'error') {
    return (
      <AccessManageDirectoryStatusView
        status='error'
        backLabel={backLabel}
        onBack={onBack}
        onRetry={model.onRetry}
      />
    );
  }
  return (
    <AccessManageDirectoryReady
      model={model}
      backLabel={backLabel}
      connectionsOnly={connectionsOnly}
      onBack={onBack}
    />
  );
}

function ConnectedManageDirectory({
  enterpriseConnectionId,
  backLabel,
  onBack,
}: {
  enterpriseConnectionId: string;
  backLabel?: string;
  onBack: () => void;
}) {
  const model = useManageDirectoryModel({ enterpriseConnectionId });
  return (
    <AccessManageDirectory
      model={model}
      backLabel={backLabel}
      onBack={onBack}
    />
  );
}

function AccessSsoSetup({
  model,
  onComplete,
  onClose,
}: {
  model: SsoSetupModel;
  onComplete?: () => void;
  onClose: () => void;
}) {
  const controller = useSsoSetupController({ model, onComplete, onClose });
  return <AccessSsoSetupView controller={controller} />;
}

function ConnectedSsoSetup({
  sessionOwnedDomains,
  onCreated,
  onClose,
}: {
  sessionOwnedDomains: string[];
  onCreated?: (connectionId: string) => void;
  onClose: () => void;
}) {
  const model = useSsoSetupModel({ sessionOwnedDomains, onCreated });
  if (!model) {
    return null;
  }
  return (
    <AccessSsoSetup
      model={model}
      onClose={onClose}
    />
  );
}

function AccessDirectorySetup({
  model,
  connections,
  initialProvider,
  onComplete,
  onClose,
}: {
  model: DirectorySetupModel;
  connections: AccessConnection[];
  initialProvider?: DirectorySyncProvider;
  onComplete?: () => void;
  onClose: () => void;
}) {
  const controller = useDirectorySetupController({ model, connections, initialProvider, onComplete, onClose });
  return <AccessDirectorySetupView controller={controller} />;
}

function ConnectedDirectorySetup({
  connections,
  onCreated,
  onClose,
}: {
  connections: AccessConnection[];
  onCreated?: (directory: CreatedDirectoryTarget) => void;
  onClose: () => void;
}) {
  const model = useDirectorySetupModel({ onCreated });
  if (!model) {
    return null;
  }
  return (
    <AccessDirectorySetup
      model={model}
      connections={connections}
      onClose={onClose}
    />
  );
}

function buildFixtureSsoSetupModel(
  data: AccessPanelData,
  sessionOwnedDomains: string[],
  activeModal: ActiveSetupModal | null,
): SsoSetupModel | undefined {
  const baseSsoSetup = data.ssoSetup;
  if (!baseSsoSetup) {
    return undefined;
  }
  const takenConnectionDomains = new Set(
    (data.ssoManage?.connections ?? []).flatMap(connection => connection.domains.map(domain => domain.toLowerCase())),
  );
  const onSsoCreated = activeModal?.kind === 'sso' ? activeModal.onCreated : undefined;
  return {
    ...baseSsoSetup,
    eligibleDomains: Array.from(
      new Set([
        ...baseSsoSetup.eligibleDomains,
        ...sessionOwnedDomains.filter(domain => !takenConnectionDomains.has(domain)),
      ]),
    ),
    onCreate: async values => {
      const created = await baseSsoSetup.onCreate(values);
      onSsoCreated?.(created.id);
      return created;
    },
  };
}

function buildFixtureDirectorySetupModel(
  data: AccessPanelData,
  activeModal: ActiveSetupModal | null,
): DirectorySetupModel | undefined {
  const baseDirectorySetup = data.directorySetup;
  if (!baseDirectorySetup) {
    return undefined;
  }
  const onDirectoryCreated = activeModal?.kind === 'directory' ? activeModal.onCreated : undefined;
  return {
    ...baseDirectorySetup,
    onConfigure: async values => {
      const created = await baseDirectorySetup.onConfigure(values);
      onDirectoryCreated?.({ id: created.id, enterpriseConnectionId: created.enterpriseConnectionId });
      return created;
    },
  };
}

function buildFixtureManageDirectoryModel(
  data: AccessPanelData,
  enterpriseConnectionId: string,
): DirectoryManageScreenModel | null {
  const directoryManage = data.directoryManage;
  if (!directoryManage) {
    return null;
  }
  const state = directoryManage.getSnapshot(enterpriseConnectionId);
  if (state.status !== 'ready') {
    return state;
  }
  return {
    status: 'ready',
    snapshot: state.snapshot,
    roles: directoryManage.roles,
    defaultRoleName: directoryManage.defaultRoleName,
    canManageRoles: directoryManage.canManageRoles,
    onRotateToken: () => directoryManage.onRotateToken(enterpriseConnectionId),
    onSetCredentials: values => directoryManage.onSetCredentials(enterpriseConnectionId, values),
    onTest: () => directoryManage.onTest(enterpriseConnectionId),
    onSave: values => directoryManage.onSave(enterpriseConnectionId, values),
    onDelete: () => directoryManage.onDelete(enterpriseConnectionId),
  };
}

export interface AccessPanelContentProps {
  data: AccessPanelData;
  defaultTab?: 'policies' | 'connections';
  mode?: 'full' | 'connections';
}

function toConnectionsOnlyData(data: AccessPanelData): AccessPanelData {
  return {
    ...data,
    directorySetup: data.directorySetup && { ...data.directorySetup, canManageRoles: false, isSsoOptional: true },
    directoryManage: data.directoryManage && { ...data.directoryManage, canManageRoles: false },
  };
}

function getDirectorySetupScope(
  connections: AccessConnection[],
  activeModal: ActiveSetupModal | null,
  connectionsOnly: boolean,
): { connections: AccessConnection[]; initialProvider?: DirectorySyncProvider } {
  const scopeIds = connectionsOnly && activeModal?.kind === 'directory' ? activeModal.connectionIds : undefined;
  if (!scopeIds) {
    return { connections };
  }
  const scoped = connections.filter(item => item.kind === 'directory' || scopeIds.includes(item.id));
  const sso = scoped.find(item => item.kind === 'sso');
  return { connections: scoped, initialProvider: sso ? directoryProviderForSso(sso.provider) : undefined };
}

export function AccessPanelContent({ data: source, defaultTab = 'policies', mode = 'full' }: AccessPanelContentProps) {
  const connectionsOnly = mode === 'connections';
  const data = connectionsOnly ? toConnectionsOnlyData(source) : source;
  const capabilities: AccessPanelCapabilities = {
    canManagePolicy: Boolean(data.policyManage),
    canSetupSso: Boolean(data.ssoSetup),
    canManageSso: Boolean(data.ssoManage),
    canSetupDirectory: Boolean(data.directorySetup),
    canManageDirectory: Boolean(data.directoryManage),
  };
  const controller = useAccessPanelController({
    data,
    capabilities,
    ssoManageConnections: data.ssoManage?.connections ?? [],
    defaultTab,
    overrides: {
      onAddPolicy: data.onAddPolicy,
      onManagePolicy: data.onManagePolicy,
      onAddSsoConnection: data.onAddSsoConnection,
      onManageSsoConnection: data.onManageSsoConnection,
      onAddDirectoryConnection: data.onAddDirectoryConnection,
      onManageDirectoryConnection: data.onManageDirectoryConnection,
    },
  });

  const ssoSetupModel = buildFixtureSsoSetupModel(data, controller.sessionOwnedDomains, controller.activeModal);
  const directorySetupModel = buildFixtureDirectorySetupModel(data, controller.activeModal);
  const directorySetupScope = getDirectorySetupScope(data.connections.items, controller.activeModal, connectionsOnly);
  const ssoManage = data.ssoManage;
  const managedSso = controller.managedSso;
  const managedSsoModel: SsoManageScreenModel | null =
    managedSso && ssoManage
      ? {
          connection: managedSso,
          runs: ssoManage.getRuns?.(managedSso.id) ?? [],
          onSave: values => ssoManage.onSave(managedSso.id, values),
          onStartTest: () => ssoManage.onStartTest(managedSso.id),
          onRefreshTest: () => ssoManage.onRefreshTest(managedSso.id),
          onDelete: () => ssoManage.onDelete(managedSso.id),
        }
      : null;
  const managedDirectoryModel = controller.managedDirectoryId
    ? buildFixtureManageDirectoryModel(data, controller.managedDirectoryId)
    : null;

  return (
    <OrganizationProfileAccessPanelView
      step={controller.step}
      direction={controller.direction}
      {...controller.overview}
      connectionsOnly={connectionsOnly}
      addPolicySlot={
        data.policyManage ? (
          <AccessPolicyForm
            mode='add'
            draft={controller.policyDraft}
            allPolicies={controller.allPolicies}
            connections={data.connections.items}
            model={data.policyManage}
            verifiedOwnedDomains={controller.sessionOwnedDomains}
            onDomainOwned={controller.onDomainOwned}
            connectionsOnly={connectionsOnly}
            onBack={controller.onBackFromPolicy}
            {...controller.policyHandlers}
          />
        ) : null
      }
      managePolicySlot={
        controller.managedPolicy && data.policyManage ? (
          <AccessPolicyForm
            key={controller.managedPolicy.id}
            mode='manage'
            policy={controller.managedPolicy}
            draft={controller.policyDraft}
            allPolicies={controller.allPolicies}
            connections={data.connections.items}
            model={data.policyManage}
            verifiedOwnedDomains={controller.sessionOwnedDomains}
            onDomainOwned={controller.onDomainOwned}
            connectionsOnly={connectionsOnly}
            onBack={controller.onBackFromPolicy}
            onPolicyUpdated={controller.onPolicyUpdated}
            {...controller.policyHandlers}
          />
        ) : null
      }
      manageSsoSlot={
        managedSsoModel ? (
          <AccessManageSso
            key={managedSsoModel.connection.id}
            model={managedSsoModel}
            backLabel={controller.connectionBackLabel}
            onBack={controller.onBackFromConnection}
          />
        ) : null
      }
      manageDirectorySlot={
        controller.managedDirectoryId && managedDirectoryModel ? (
          <AccessManageDirectory
            key={controller.managedDirectoryId}
            model={managedDirectoryModel}
            connectionsOnly={connectionsOnly}
            backLabel={controller.connectionBackLabel}
            onBack={controller.onBackFromConnection}
          />
        ) : null
      }
      setupDialogSlot={
        controller.activeModal?.kind === 'sso' && ssoSetupModel ? (
          <AccessSsoSetup
            model={ssoSetupModel}
            onClose={controller.onCloseModal}
          />
        ) : controller.activeModal?.kind === 'directory' && directorySetupModel ? (
          <AccessDirectorySetup
            model={directorySetupModel}
            {...directorySetupScope}
            onClose={controller.onCloseModal}
          />
        ) : null
      }
    />
  );
}

function ConnectedAccessPanel({
  data,
  capabilities,
  ssoManageConnections,
}: {
  data: AccessPanelOverviewData;
  capabilities: AccessPanelCapabilities;
  ssoManageConnections: SsoManageConnection[];
}) {
  const controller = useAccessPanelController({
    data,
    capabilities,
    ssoManageConnections,
  });

  return (
    <OrganizationProfileAccessPanelView
      step={controller.step}
      direction={controller.direction}
      {...controller.overview}
      addPolicySlot={
        capabilities.canManagePolicy ? (
          <ConnectedPolicyForm
            mode='add'
            draft={controller.policyDraft}
            allPolicies={controller.allPolicies}
            connections={data.connections.items}
            verifiedOwnedDomains={controller.sessionOwnedDomains}
            onDomainOwned={controller.onDomainOwned}
            onBack={controller.onBackFromPolicy}
            {...controller.policyHandlers}
          />
        ) : null
      }
      managePolicySlot={
        controller.managedPolicy && capabilities.canManagePolicy ? (
          <ConnectedPolicyForm
            key={controller.managedPolicy.id}
            mode='manage'
            policy={controller.managedPolicy}
            draft={controller.policyDraft}
            allPolicies={controller.allPolicies}
            connections={data.connections.items}
            verifiedOwnedDomains={controller.sessionOwnedDomains}
            onDomainOwned={controller.onDomainOwned}
            onBack={controller.onBackFromPolicy}
            onPolicyUpdated={controller.onPolicyUpdated}
            {...controller.policyHandlers}
          />
        ) : null
      }
      manageSsoSlot={
        controller.managedSso ? (
          <ConnectedManageSso
            key={controller.managedSso.id}
            connectionId={controller.managedSso.id}
            backLabel={controller.connectionBackLabel}
            onBack={controller.onBackFromConnection}
          />
        ) : null
      }
      manageDirectorySlot={
        controller.managedDirectoryId ? (
          <ConnectedManageDirectory
            key={controller.managedDirectoryId}
            enterpriseConnectionId={controller.managedDirectoryId}
            backLabel={controller.connectionBackLabel}
            onBack={controller.onBackFromConnection}
          />
        ) : null
      }
      setupDialogSlot={
        controller.activeModal?.kind === 'sso' ? (
          <ConnectedSsoSetup
            sessionOwnedDomains={controller.sessionOwnedDomains}
            onCreated={controller.activeModal.onCreated}
            onClose={controller.onCloseModal}
          />
        ) : controller.activeModal?.kind === 'directory' ? (
          <ConnectedDirectorySetup
            connections={data.connections.items}
            onCreated={controller.activeModal.onCreated}
            onClose={controller.onCloseModal}
          />
        ) : null
      }
    />
  );
}

export function OrganizationProfileAccessPanel() {
  const model = useOrganizationProfileAccessPanelModel();

  switch (model.status) {
    case 'hidden':
      return null;
    case 'loading':
      return <AccessPanelSkeleton />;
    case 'ready':
      return (
        <ConnectedAccessPanel
          data={model.data}
          capabilities={model.capabilities}
          ssoManageConnections={model.ssoManageConnections}
        />
      );
  }
}
