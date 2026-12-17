import type { ReactNode } from 'react';

import type { FlowDirection } from '../../../components/flow';
import { Panel } from '../../../components/panel';
import { Tabs } from '../../../components/tabs';
import { useMessages } from '../../../localization';
import { themeProps } from '../../../props';
import { AccessConnectionsSectionView } from './access-connections-section.view';
import { AccessPoliciesListView } from './access-policies-list.view';
import type { AccessPanelStep } from './organization-profile-access-panel.controller';
import type {
  AccessDirectoryConnection,
  AccessPanelOverviewData,
  AccessPolicy,
} from './organization-profile-access-panel.types';

export interface OrganizationProfileAccessPanelViewProps {
  step: AccessPanelStep;
  direction: FlowDirection;
  data: AccessPanelOverviewData;
  connectionsOnly?: boolean;
  tab: 'policies' | 'connections';
  onTabChange: (tab: 'policies' | 'connections') => void;
  onAddPolicy?: () => void;
  onManagePolicy?: (policy: AccessPolicy) => void;
  onAddSso?: () => void;
  onAddDirectory?: () => void;
  onManageSso?: (connectionId: string) => void;
  onManageDirectory?: (directory: AccessDirectoryConnection) => void;
  addPolicySlot?: ReactNode;
  managePolicySlot?: ReactNode;
  manageSsoSlot?: ReactNode;
  manageDirectorySlot?: ReactNode;
  setupDialogSlot?: ReactNode;
}

export function OrganizationProfileAccessPanelView({
  step,
  direction,
  data,
  connectionsOnly,
  tab,
  onTabChange,
  onAddPolicy,
  onManagePolicy,
  onAddSso,
  onAddDirectory,
  onManageSso,
  onManageDirectory,
  addPolicySlot,
  managePolicySlot,
  manageSsoSlot,
  manageDirectorySlot,
  setupDialogSlot,
}: OrganizationProfileAccessPanelViewProps) {
  const m = useMessages('organizationProfile').access;

  return (
    <>
      <Panel.Steps
        value={step}
        direction={direction}
      >
        <Panel.Step ids={['overview']}>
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
                      connectionsOnly={connectionsOnly}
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
        </Panel.Step>
        <Panel.Step ids={['addPolicy']}>{addPolicySlot}</Panel.Step>
        <Panel.Step ids={['managePolicy']}>{managePolicySlot}</Panel.Step>
        <Panel.Step ids={['manageSso']}>{manageSsoSlot}</Panel.Step>
        <Panel.Step ids={['manageDirectory']}>{manageDirectorySlot}</Panel.Step>
      </Panel.Steps>
      {setupDialogSlot}
    </>
  );
}
