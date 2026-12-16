import { useState } from 'react';

import { Panel } from '../../../components/panel';
import { Tabs } from '../../../components/tabs';
import { useMessages } from '../../../localization';
import { themeProps } from '../../../props';
import { AccessConnectionsSectionView } from './access-connections-section.view';
import { AccessDirectorySetupDialog } from './access-directory-setup.view';
import { AccessManageDirectoryView, AccessManageSsoView } from './access-manage-connection.view';
import { AccessPoliciesListView } from './access-policies-list.view';
import { AccessPolicyFormView } from './access-policy-form.view';
import { AccessSsoSetupDialog } from './access-sso-setup.view';
import type {
  AccessDirectoryConnection,
  AccessPanelData,
  AccessPolicy,
  AccessPolicyFormValues,
} from './organization-profile-access-panel.types';

export interface OrganizationProfileAccessPanelViewProps {
  data: AccessPanelData;
  defaultTab?: 'policies' | 'connections';
}

type PolicyTarget =
  | { kind: 'addPolicy'; draft?: AccessPolicyFormValues }
  | { kind: 'managePolicy'; id: string; snapshot?: AccessPolicy; draft?: AccessPolicyFormValues };

type ManagedTarget =
  | PolicyTarget
  | { kind: 'sso'; id: string; returnTo?: PolicyTarget }
  | { kind: 'directory'; enterpriseConnectionId: string; returnTo?: PolicyTarget };

function AccessOverviewPanel({
  data,
  tab,
  onTabChange,
  onAddPolicy,
  onManagePolicy,
  onAddSso,
  onAddDirectory,
  onManageSso,
  onManageDirectory,
}: {
  data: AccessPanelData;
  tab: 'policies' | 'connections';
  onTabChange: (tab: 'policies' | 'connections') => void;
  onAddPolicy?: () => void;
  onManagePolicy?: (policy: AccessPolicy) => void;
  onAddSso?: () => void;
  onAddDirectory?: () => void;
  onManageSso?: (connectionId: string) => void;
  onManageDirectory?: (directory: AccessDirectoryConnection) => void;
}) {
  const m = useMessages('organizationProfile').access;

  return (
    <Panel.Root render={<div {...themeProps('organization-profile-access-panel')} />}>
      <Panel.Body>
        <Panel.Title>{m.title}</Panel.Title>
        <Tabs.Root
          value={tab}
          onValueChange={next => {
            if (next === 'policies' || next === 'connections') {
              onTabChange(next);
            }
          }}
        >
          <Tabs.List aria-label={m.title}>
            <Tabs.Tab value='policies'>{m.policies}</Tabs.Tab>
            <Tabs.Tab value='connections'>{m.connections}</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value='policies'>
            <Panel.Sections>
              <AccessPoliciesListView
                canReadPolicies={data.canReadPolicies}
                activePolicies={data.activePolicies}
                draftPolicies={data.draftPolicies}
                connections={data.connections.items}
                onAddPolicy={onAddPolicy}
                onManagePolicy={onManagePolicy}
              />
            </Panel.Sections>
          </Tabs.Panel>
          <Tabs.Panel value='connections'>
            <Panel.Sections>
              <AccessConnectionsSectionView
                connections={data.connections}
                onAddSso={onAddSso}
                onManageSso={onManageSso}
                onAddDirectory={onAddDirectory}
                onManageDirectory={onManageDirectory}
              />
            </Panel.Sections>
          </Tabs.Panel>
        </Tabs.Root>
      </Panel.Body>
    </Panel.Root>
  );
}

function resolveStep(managed: ManagedTarget | null, data: AccessPanelData, allPolicies: AccessPolicy[]) {
  if (managed?.kind === 'addPolicy' && data.policyManage) {
    return {
      step: 'addPolicy' as const,
      managedSso: undefined,
      managedPolicy: undefined,
      policyDraft: managed.draft,
    };
  }
  if (managed?.kind === 'managePolicy' && data.policyManage) {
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
  if (managed?.kind === 'sso') {
    const connection = data.ssoManage?.connections.find(item => item.id === managed.id);
    if (connection) {
      return {
        step: 'manageSso' as const,
        managedSso: connection,
        managedPolicy: undefined,
        policyDraft: undefined,
      };
    }
    if (managed.returnTo) {
      return resolveStep(managed.returnTo, data, allPolicies);
    }
  }
  if (managed?.kind === 'directory' && data.directoryManage) {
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
  enabled: unknown,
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

type CreatedDirectoryTarget = { id: string; enterpriseConnectionId: string };

type ActiveModal =
  | { kind: 'sso'; onCreated?: (connectionId: string) => void }
  | { kind: 'directory'; onCreated?: (directory: CreatedDirectoryTarget) => void };

function AccessSetupModals({
  data,
  sessionOwnedDomains,
  activeModal,
  onClose,
}: {
  data: AccessPanelData;
  sessionOwnedDomains: string[];
  activeModal: ActiveModal | null;
  onClose: () => void;
}) {
  const takenConnectionDomains = new Set(
    (data.ssoManage?.connections ?? []).flatMap(connection => connection.domains.map(domain => domain.toLowerCase())),
  );
  const baseSsoSetup = data.ssoSetup;
  const onSsoCreated = activeModal?.kind === 'sso' ? activeModal.onCreated : undefined;
  const ssoSetup = baseSsoSetup
    ? {
        ...baseSsoSetup,
        eligibleDomains: Array.from(
          new Set([
            ...baseSsoSetup.eligibleDomains,
            ...sessionOwnedDomains.filter(domain => !takenConnectionDomains.has(domain)),
          ]),
        ),
        onCreate: async (values: Parameters<typeof baseSsoSetup.onCreate>[0]) => {
          const created = await baseSsoSetup.onCreate(values);
          onSsoCreated?.(created.id);
          return created;
        },
      }
    : undefined;
  const baseDirectorySetup = data.directorySetup;
  const onDirectoryCreated = activeModal?.kind === 'directory' ? activeModal.onCreated : undefined;
  const directorySetup = baseDirectorySetup
    ? {
        ...baseDirectorySetup,
        onConfigure: async (values: Parameters<typeof baseDirectorySetup.onConfigure>[0]) => {
          const created = await baseDirectorySetup.onConfigure(values);
          onDirectoryCreated?.({ id: created.id, enterpriseConnectionId: created.enterpriseConnectionId });
          return created;
        },
      }
    : undefined;

  return (
    <>
      {ssoSetup ? (
        <AccessSsoSetupDialog
          open={activeModal?.kind === 'sso'}
          model={ssoSetup}
          onClose={onClose}
        />
      ) : null}
      {directorySetup ? (
        <AccessDirectorySetupDialog
          open={activeModal?.kind === 'directory'}
          model={directorySetup}
          connections={data.connections.items}
          onClose={onClose}
        />
      ) : null}
    </>
  );
}

function getConnectionBackLabel(
  backTarget: ManagedTarget | null,
  access: ReturnType<typeof useMessages<'organizationProfile'>>['access'],
): string {
  if (backTarget?.kind === 'addPolicy') {
    return access.policy.addTitle;
  }
  if (backTarget?.kind === 'managePolicy') {
    return access.policy.manageTitle;
  }
  return access.connections;
}

function withPolicyDraft(returnTo: PolicyTarget | undefined, draft: AccessPolicyFormValues): PolicyTarget | undefined {
  return returnTo ? { ...returnTo, draft } : undefined;
}

function getPolicyConnectionHandlers(
  data: AccessPanelData,
  returnTo: PolicyTarget | undefined,
  setManaged: (next: ManagedTarget | null) => void,
  setActiveModal: (next: ActiveModal | null) => void,
) {
  const onAddSso = fallbackHandler<[onCreated: (connectionId: string) => void]>(
    data.onAddSsoConnection,
    data.ssoSetup,
    onCreated => setActiveModal({ kind: 'sso', onCreated }),
  );
  const onManageSso = fallbackHandler<[id: string, draft: AccessPolicyFormValues]>(
    data.onManageSsoConnection,
    data.ssoManage,
    (id, draft) => setManaged({ kind: 'sso', id, returnTo: withPolicyDraft(returnTo, draft) }),
  );
  const onAddDirectory = fallbackHandler<[onCreated: (directory: CreatedDirectoryTarget) => void]>(
    data.onAddDirectoryConnection,
    data.directorySetup,
    onCreated => setActiveModal({ kind: 'directory', onCreated }),
  );
  const onManageDirectory = fallbackHandler<[directory: AccessDirectoryConnection, draft: AccessPolicyFormValues]>(
    data.onManageDirectoryConnection,
    data.directoryManage,
    (directory, draft) =>
      setManaged({
        kind: 'directory',
        enterpriseConnectionId: directory.enterpriseConnectionId,
        returnTo: withPolicyDraft(returnTo, draft),
      }),
  );
  return { onAddSso, onManageSso, onAddDirectory, onManageDirectory };
}

export function OrganizationProfileAccessPanelView({
  data,
  defaultTab = 'policies',
}: OrganizationProfileAccessPanelViewProps) {
  const access = useMessages('organizationProfile').access;
  const [tab, setTab] = useState<'policies' | 'connections'>(defaultTab);
  const [activeModal, setActiveModal] = useState<ActiveModal | null>(null);
  const [managed, setManaged] = useState<ManagedTarget | null>(null);
  const [sessionOwnedDomains, setSessionOwnedDomains] = useState<string[]>([]);

  const handleDomainOwned = (domain: string) => {
    const normalized = domain.trim().toLowerCase();
    if (normalized) {
      setSessionOwnedDomains(prev => (prev.includes(normalized) ? prev : [...prev, normalized]));
    }
  };

  const allPolicies = [...data.activePolicies.items, ...data.draftPolicies.items];
  const { step, managedSso, managedPolicy, policyDraft } = resolveStep(managed, data, allPolicies);
  const managedDirectoryId = managed?.kind === 'directory' ? managed.enterpriseConnectionId : null;
  const returnTo = getPolicyReturnTarget(managed);
  const connectionBackTarget = getConnectionBackTarget(managed);
  const connectionBackLabel = getConnectionBackLabel(connectionBackTarget, access);

  const onAddPolicy = fallbackHandler(data.onAddPolicy, data.policyManage, () => setManaged({ kind: 'addPolicy' }));
  const onManagePolicy = fallbackHandler(data.onManagePolicy, data.policyManage, (policy: AccessPolicy) =>
    setManaged({ kind: 'managePolicy', id: policy.id, snapshot: policy }),
  );
  const onAddSso = fallbackHandler(data.onAddSsoConnection, data.ssoSetup, () => setActiveModal({ kind: 'sso' }));
  const onAddDirectory = fallbackHandler(data.onAddDirectoryConnection, data.directorySetup, () =>
    setActiveModal({ kind: 'directory' }),
  );
  const onManageSso = fallbackHandler(data.onManageSsoConnection, data.ssoManage, (id: string) =>
    setManaged({ kind: 'sso', id }),
  );
  const onManageDirectory = fallbackHandler(
    data.onManageDirectoryConnection,
    data.directoryManage,
    (directory: AccessDirectoryConnection) =>
      setManaged({ kind: 'directory', enterpriseConnectionId: directory.enterpriseConnectionId }),
  );
  const {
    onAddSso: onAddSsoFromPolicy,
    onManageSso: onManageSsoFromPolicy,
    onAddDirectory: onAddDirectoryFromPolicy,
    onManageDirectory: onManageDirectoryFromPolicy,
  } = getPolicyConnectionHandlers(data, returnTo, setManaged, setActiveModal);

  return (
    <>
      <Panel.Steps
        value={step}
        direction={step === 'overview' ? -1 : 1}
      >
        <Panel.Step ids={['overview']}>
          <AccessOverviewPanel
            data={data}
            tab={tab}
            onTabChange={setTab}
            onAddPolicy={onAddPolicy}
            onManagePolicy={onManagePolicy}
            onAddSso={onAddSso}
            onAddDirectory={onAddDirectory}
            onManageSso={onManageSso}
            onManageDirectory={onManageDirectory}
          />
        </Panel.Step>
        <Panel.Step ids={['addPolicy']}>
          {data.policyManage ? (
            <AccessPolicyFormView
              mode='add'
              draft={policyDraft}
              allPolicies={allPolicies}
              connections={data.connections.items}
              model={data.policyManage}
              verifiedOwnedDomains={sessionOwnedDomains}
              onDomainOwned={handleDomainOwned}
              onBack={() => setManaged(null)}
              onAddSso={onAddSsoFromPolicy}
              onManageSso={onManageSsoFromPolicy}
              onAddDirectory={onAddDirectoryFromPolicy}
              onManageDirectory={onManageDirectoryFromPolicy}
            />
          ) : null}
        </Panel.Step>
        <Panel.Step ids={['managePolicy']}>
          {managedPolicy && data.policyManage ? (
            <AccessPolicyFormView
              key={managedPolicy.id}
              mode='manage'
              policy={managedPolicy}
              draft={policyDraft}
              allPolicies={allPolicies}
              connections={data.connections.items}
              model={data.policyManage}
              verifiedOwnedDomains={sessionOwnedDomains}
              onDomainOwned={handleDomainOwned}
              onBack={() => setManaged(null)}
              onPolicyUpdated={updated => setManaged({ kind: 'managePolicy', id: updated.id, snapshot: updated })}
              onAddSso={onAddSsoFromPolicy}
              onManageSso={onManageSsoFromPolicy}
              onAddDirectory={onAddDirectoryFromPolicy}
              onManageDirectory={onManageDirectoryFromPolicy}
            />
          ) : null}
        </Panel.Step>
        <Panel.Step ids={['manageSso']}>
          {managedSso && data.ssoManage ? (
            <AccessManageSsoView
              key={managedSso.id}
              connection={managedSso}
              model={data.ssoManage}
              backLabel={connectionBackLabel}
              onBack={() => setManaged(connectionBackTarget)}
            />
          ) : null}
        </Panel.Step>
        <Panel.Step ids={['manageDirectory']}>
          {managedDirectoryId && data.directoryManage ? (
            <AccessManageDirectoryView
              key={managedDirectoryId}
              enterpriseConnectionId={managedDirectoryId}
              model={data.directoryManage}
              backLabel={connectionBackLabel}
              onBack={() => setManaged(connectionBackTarget)}
            />
          ) : null}
        </Panel.Step>
      </Panel.Steps>
      <AccessSetupModals
        data={data}
        sessionOwnedDomains={sessionOwnedDomains}
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
      />
    </>
  );
}
