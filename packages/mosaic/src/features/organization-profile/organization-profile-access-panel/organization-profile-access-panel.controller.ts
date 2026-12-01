import { useState } from 'react';

import type { ConfirmController } from '../../../blocks/confirm';
import { useConfirmController } from '../../../blocks/confirm';
import { usePendingAction } from '../../../hooks/use-pending-action';
import { useMessages } from '../../../localization';
import type { PolicyEditorData, PolicyEditorEffects } from './access-policy-editor.controller';
import type {
  EnterpriseConnectionKind,
  EnterpriseConnectionProviderOption,
  OrganizationAccessPolicy,
  OrganizationAccessReadyModel,
  OrganizationEnterpriseConnection,
} from './organization-profile-access-panel.types';
import { POLICY_SUB_PAGE, policyDomainNames, splitPolicies } from './organization-profile-access-panel.utils';

export type AccessPanelTab = 'policies' | 'connections';

export type AccessPolicyTarget = { kind: 'everyone' } | { kind: 'everyoneElse' } | { kind: 'domains'; names: string[] };

export interface AccessPolicyRow {
  policy: OrganizationAccessPolicy;
  target: AccessPolicyTarget;
  targetLabel: string;
  connections: OrganizationEnterpriseConnection[];
}

export interface AccessConnectionRow {
  id: string;
  kind: EnterpriseConnectionKind;
  name: string;
  provider: string;
  active: boolean;
  logoPublicUrl: string | null;
  isPending: boolean;
  error: string | undefined;
}

export interface AccessConnectionSetupState {
  open: boolean;
  session: number;
  kind: EnterpriseConnectionKind;
  providers: readonly EnterpriseConnectionProviderOption[];
  onSaved: (connectionId: string) => void;
  onClose: () => void;
}

export interface AccessPanelSubPages {
  subPage: string | null;
  onSubPageChange: (subPage: string | null) => void;
}

export interface AccessPanelController {
  tab: AccessPanelTab;
  onTabChange: (tab: AccessPanelTab) => void;
  activePolicies: AccessPolicyRow[];
  inactivePolicies: AccessPolicyRow[];
  ssoConnections: AccessConnectionRow[];
  directoryConnections: AccessConnectionRow[];
  isConnectionActionPending: boolean;
  editor: {
    session: number;
    policy: OrganizationAccessPolicy | null;
    data: PolicyEditorData;
    effects: PolicyEditorEffects;
    onSaved: () => void;
  };
  setup: AccessConnectionSetupState;
  effects: PolicyEditorEffects;
  deletePolicy: ConfirmController<AccessPolicyRow> | undefined;
  deleteConnection: ConfirmController<AccessConnectionRow> | undefined;
  onAddPolicy: () => void;
  onManagePolicy: (policy: OrganizationAccessPolicy) => void;
  onAddConnection: (kind: EnterpriseConnectionKind) => void;
  onSetConnectionActive: ((row: AccessConnectionRow, active: boolean) => void) | undefined;
}

export interface AccessPanelControllerOptions {
  model: OrganizationAccessReadyModel;
  subPages: AccessPanelSubPages;
}

export function useAccessPanelController({ model, subPages }: AccessPanelControllerOptions): AccessPanelController {
  const access = useMessages('organizationProfile').access;
  const m = access.policies;
  const [tab, setTab] = useState<AccessPanelTab>('policies');
  const [editor, setEditor] = useState<{ session: number; policyId: string | null }>({ session: 0, policyId: null });
  const [setup, setSetup] = useState<{ open: boolean; session: number; kind: EnterpriseConnectionKind }>({
    open: false,
    session: 0,
    kind: 'sso',
  });
  const connectionActions = usePendingAction({ errorFallback: access.errorFallback });
  const deletePolicy = useConfirmController<AccessPolicyRow>({
    onConfirm: row => model.onDeletePolicy?.(row.policy.id),
    errorFallback: access.errorFallback,
  });
  const deleteConnection = useConfirmController<AccessConnectionRow>({
    onConfirm: row => model.onDeleteConnection?.(row.kind, row.id),
    errorFallback: access.errorFallback,
  });

  const { active, inactive } = splitPolicies(model.policies);
  const hasTargetedActive = active.some(policy => !policy.isDefault);
  const targetLabel = (target: AccessPolicyTarget) => {
    switch (target.kind) {
      case 'everyone':
        return m.everyone;
      case 'everyoneElse':
        return m.everyoneElse;
      case 'domains':
        return target.names.length > 0 ? target.names.join(', ') : m.noDomains;
    }
  };
  const toRow = (policy: OrganizationAccessPolicy): AccessPolicyRow => {
    const names = policyDomainNames(policy, model.domains);
    const target: AccessPolicyTarget = policy.isDefault
      ? { kind: hasTargetedActive ? 'everyoneElse' : 'everyone' }
      : { kind: 'domains', names };
    return {
      policy,
      target,
      targetLabel: targetLabel(target),
      connections:
        policy.authentication === 'sso'
          ? policy.ssoConnectionIds.flatMap(id => model.ssoConnections.find(connection => connection.id === id) ?? [])
          : [],
    };
  };
  const toConnectionRow =
    (kind: EnterpriseConnectionKind) =>
    (
      connection: Omit<AccessConnectionRow, 'kind' | 'isPending' | 'error' | 'logoPublicUrl'> & {
        logoPublicUrl: string | null;
      },
    ): AccessConnectionRow => {
      const key = `${kind}:${connection.id}`;
      return {
        id: connection.id,
        kind,
        name: connection.name,
        provider: connection.provider,
        active: connection.active,
        logoPublicUrl: connection.logoPublicUrl,
        isPending: connectionActions.pendingKey === key,
        error: connectionActions.errorKey === key ? connectionActions.error : undefined,
      };
    };

  const effects: PolicyEditorEffects = {
    onSavePolicy: model.onSavePolicy,
    onAddDomain: model.onAddDomain,
    onVerifyDomainOwnership: model.onVerifyDomainOwnership,
    onStartConnection: model.onStartConnection,
    onConfigureConnection: model.onConfigureConnection,
    onTestConnection: model.onTestConnection,
    onFinishConnection: model.onFinishConnection,
  };
  const openEditor = (policyId: string | null) => {
    setEditor(current => ({ session: current.session + 1, policyId }));
    subPages.onSubPageChange(POLICY_SUB_PAGE);
  };
  const { onSetConnectionActive } = model;

  return {
    tab,
    onTabChange: setTab,
    activePolicies: active.map(toRow),
    inactivePolicies: inactive.map(toRow),
    ssoConnections: model.ssoConnections.map(toConnectionRow('sso')),
    directoryConnections: model.directoryConnections.map(toConnectionRow('directory')),
    isConnectionActionPending: connectionActions.isPending || deleteConnection.isPending,
    editor: {
      session: editor.session,
      policy: model.policies.find(policy => policy.id === editor.policyId) ?? null,
      data: model,
      effects,
      onSaved: () => subPages.onSubPageChange(null),
    },
    setup: {
      ...setup,
      providers: setup.kind === 'sso' ? model.ssoProviders : model.directoryProviders,
      onSaved: () => setTab('connections'),
      onClose: () => setSetup(current => ({ ...current, open: false })),
    },
    effects,
    deletePolicy: model.onDeletePolicy ? deletePolicy : undefined,
    deleteConnection: model.onDeleteConnection ? deleteConnection : undefined,
    onAddPolicy: () => openEditor(null),
    onManagePolicy: policy => openEditor(policy.id),
    onAddConnection: kind => setSetup(current => ({ open: true, session: current.session + 1, kind })),
    onSetConnectionActive: onSetConnectionActive
      ? (row, nextActive) =>
          void connectionActions.run(`${row.kind}:${row.id}`, () => onSetConnectionActive(row.kind, row.id, nextActive))
      : undefined,
  };
}
