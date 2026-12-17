import { useState } from 'react';

import type { FlowDirection } from '../../../components/flow';
import { useMessages } from '../../../localization';
import type {
  AccessDirectoryConnection,
  AccessPanelCapabilities,
  AccessPanelOverviewData,
  AccessPolicy,
  AccessPolicyFormValues,
  SsoManageConnection,
} from './organization-profile-access-panel.types';

export type AccessPanelStep = 'overview' | 'addPolicy' | 'managePolicy' | 'manageSso' | 'manageDirectory';

export type PolicyTarget =
  | { kind: 'addPolicy'; draft?: AccessPolicyFormValues }
  | { kind: 'managePolicy'; id: string; snapshot?: AccessPolicy; draft?: AccessPolicyFormValues };

export type ManagedTarget =
  | PolicyTarget
  | { kind: 'sso'; id: string; snapshot?: SsoManageConnection; returnTo?: PolicyTarget }
  | { kind: 'directory'; directoryId: string; returnTo?: PolicyTarget };

export type ActiveSetupModal =
  | { kind: 'sso'; onCreated?: (connectionId: string) => void }
  | { kind: 'directory'; onCreated?: (directoryId: string) => void };

function resolveStep(
  managed: ManagedTarget | null,
  capabilities: AccessPanelCapabilities,
  ssoManageConnections: SsoManageConnection[],
  allPolicies: AccessPolicy[],
) {
  if (managed?.kind === 'addPolicy' && capabilities.canManagePolicy) {
    return {
      step: 'addPolicy' as const,
      managedSso: undefined,
      managedPolicy: undefined,
      policyDraft: managed.draft,
    };
  }
  if (managed?.kind === 'managePolicy' && capabilities.canManagePolicy) {
    const policy = managed.snapshot ?? allPolicies.find(item => item.id === managed.id);
    if (policy) {
      return {
        step: 'managePolicy' as const,
        managedSso: undefined,
        managedPolicy: policy,
        policyDraft: managed.draft,
      };
    }
  }
  if (managed?.kind === 'sso' && capabilities.canManageSso) {
    const connection = ssoManageConnections.find(item => item.id === managed.id) ?? managed.snapshot;
    if (connection) {
      return {
        step: 'manageSso' as const,
        managedSso: connection,
        managedPolicy: undefined,
        policyDraft: undefined,
      };
    }
    if (managed.returnTo) {
      return resolveStep(managed.returnTo, capabilities, ssoManageConnections, allPolicies);
    }
  }
  if (managed?.kind === 'directory' && capabilities.canManageDirectory) {
    return {
      step: 'manageDirectory' as const,
      managedSso: undefined,
      managedPolicy: undefined,
      policyDraft: undefined,
    };
  }
  return { step: 'overview' as const, managedSso: undefined, managedPolicy: undefined, policyDraft: undefined };
}

function fallbackHandler<T extends unknown[]>(
  override: ((...args: T) => void) | undefined,
  enabled: boolean,
  handler: (...args: T) => void,
) {
  if (override) {
    return override;
  }
  return enabled ? handler : undefined;
}

function getPolicyReturnTarget(managed: ManagedTarget | null): PolicyTarget | undefined {
  if (managed?.kind === 'addPolicy' || managed?.kind === 'managePolicy') {
    return managed;
  }
  return undefined;
}

function getConnectionBackTarget(managed: ManagedTarget | null): ManagedTarget | null {
  if (managed?.kind === 'sso' || managed?.kind === 'directory') {
    return managed.returnTo ?? null;
  }
  return null;
}

function withPolicyDraft(returnTo: PolicyTarget | undefined, draft: AccessPolicyFormValues): PolicyTarget | undefined {
  return returnTo ? { ...returnTo, draft } : undefined;
}

export interface AccessPanelOverrides {
  onAddPolicy?: () => void;
  onManagePolicy?: (policy: AccessPolicy) => void;
  onAddSsoConnection?: () => void;
  onManageSsoConnection?: (connectionId: string) => void;
  onAddDirectoryConnection?: () => void;
  onManageDirectoryConnection?: (directory: AccessDirectoryConnection) => void;
}

export function useAccessPanelController({
  data,
  capabilities,
  ssoManageConnections,
  defaultTab = 'policies',
  overrides,
}: {
  data: AccessPanelOverviewData;
  capabilities: AccessPanelCapabilities;
  ssoManageConnections: SsoManageConnection[];
  defaultTab?: 'policies' | 'connections';
  overrides?: AccessPanelOverrides;
}) {
  const access = useMessages('organizationProfile').access;
  const [tab, setTab] = useState<'policies' | 'connections'>(defaultTab);
  const [navigation, setNavigation] = useState<{ target: ManagedTarget | null; direction: FlowDirection }>({
    target: null,
    direction: 1,
  });
  const [activeModal, setActiveModal] = useState<ActiveSetupModal | null>(null);
  const [sessionOwnedDomains, setSessionOwnedDomains] = useState<string[]>([]);

  const navigateForward = (target: ManagedTarget) => {
    setNavigation({ target, direction: 1 });
  };

  const navigateBack = (target: ManagedTarget | null) => {
    setNavigation({ target, direction: -1 });
  };

  const onDomainOwned = (domain: string) => {
    const normalized = domain.trim().toLowerCase();
    if (normalized) {
      setSessionOwnedDomains(prev => (prev.includes(normalized) ? prev : [...prev, normalized]));
    }
  };

  const allPolicies = [...data.activePolicies.items, ...data.draftPolicies.items];
  const allConnections = [...data.ssoConnections.items, ...data.directories.items];
  const { step, managedSso, managedPolicy, policyDraft } = resolveStep(
    navigation.target,
    capabilities,
    ssoManageConnections,
    allPolicies,
  );
  const managedDirectoryId = navigation.target?.kind === 'directory' ? navigation.target.directoryId : null;
  const returnTo = getPolicyReturnTarget(navigation.target);
  const connectionBackTarget = getConnectionBackTarget(navigation.target);
  const connectionBackLabel =
    connectionBackTarget?.kind === 'addPolicy'
      ? access.policy.addTitle
      : connectionBackTarget?.kind === 'managePolicy'
        ? access.policy.manageTitle
        : access.connections;

  const onAddPolicy = fallbackHandler(overrides?.onAddPolicy, capabilities.canManagePolicy, () =>
    navigateForward({ kind: 'addPolicy' }),
  );
  const onManagePolicy = fallbackHandler(
    overrides?.onManagePolicy,
    capabilities.canManagePolicy,
    (policy: AccessPolicy) => navigateForward({ kind: 'managePolicy', id: policy.id, snapshot: policy }),
  );
  const onAddSso = fallbackHandler(overrides?.onAddSsoConnection, capabilities.canSetupSso, () =>
    setActiveModal({ kind: 'sso' }),
  );
  const onAddDirectory = fallbackHandler(overrides?.onAddDirectoryConnection, capabilities.canSetupDirectory, () =>
    setActiveModal({ kind: 'directory' }),
  );
  const onManageSso = fallbackHandler(overrides?.onManageSsoConnection, capabilities.canManageSso, (id: string) =>
    navigateForward({ kind: 'sso', id, snapshot: ssoManageConnections.find(item => item.id === id) }),
  );
  const onManageDirectory = fallbackHandler(
    overrides?.onManageDirectoryConnection,
    capabilities.canManageDirectory,
    (directory: AccessDirectoryConnection) => navigateForward({ kind: 'directory', directoryId: directory.id }),
  );

  const onAddSsoFromPolicy = fallbackHandler<[onCreated: (connectionId: string) => void]>(
    overrides?.onAddSsoConnection,
    capabilities.canSetupSso,
    onCreated => setActiveModal({ kind: 'sso', onCreated }),
  );
  const onManageSsoFromPolicy = fallbackHandler<[id: string, draft: AccessPolicyFormValues]>(
    overrides?.onManageSsoConnection,
    capabilities.canManageSso,
    (id, draft) =>
      navigateForward({
        kind: 'sso',
        id,
        snapshot: ssoManageConnections.find(item => item.id === id),
        returnTo: withPolicyDraft(returnTo, draft),
      }),
  );
  const onAddDirectoryFromPolicy = fallbackHandler<[onCreated: (directoryId: string) => void]>(
    overrides?.onAddDirectoryConnection,
    capabilities.canSetupDirectory,
    onCreated => setActiveModal({ kind: 'directory', onCreated }),
  );
  const onManageDirectoryFromPolicy = fallbackHandler<
    [directory: AccessDirectoryConnection, draft: AccessPolicyFormValues]
  >(overrides?.onManageDirectoryConnection, capabilities.canManageDirectory, (directory, draft) =>
    navigateForward({
      kind: 'directory',
      directoryId: directory.id,
      returnTo: withPolicyDraft(returnTo, draft),
    }),
  );

  return {
    step,
    direction: navigation.direction,
    tab,
    onTabChange: setTab,
    allPolicies,
    allConnections,
    sessionOwnedDomains,
    onDomainOwned,
    policyDraft,
    managedPolicy,
    managedSso,
    managedDirectoryId,
    connectionBackLabel,
    activeModal,
    onCloseModal: () => setActiveModal(null),
    onBackFromPolicy: () => navigateBack(null),
    onBackFromConnection: () => navigateBack(connectionBackTarget),
    onPolicyUpdated: (updated: AccessPolicy) =>
      setNavigation(current => ({
        ...current,
        target: { kind: 'managePolicy', id: updated.id, snapshot: updated },
      })),
    overview: {
      data,
      tab,
      onTabChange: setTab,
      onAddPolicy,
      onManagePolicy,
      onAddSso,
      onAddDirectory,
      onManageSso,
      onManageDirectory,
    },
    policyHandlers: {
      onAddSso: onAddSsoFromPolicy,
      onManageSso: onManageSsoFromPolicy,
      onAddDirectory: onAddDirectoryFromPolicy,
      onManageDirectory: onManageDirectoryFromPolicy,
    },
  };
}

export type AccessPanelController = ReturnType<typeof useAccessPanelController>;
