import { Button, SubmitButton } from '../../../components/button';
import { Panel } from '../../../components/panel';
import { Section } from '../../../components/section';
import { Tabs } from '../../../components/tabs';
import { useMessages } from '../../../localization';
import { themeProps } from '../../../props';
import type { AccessController } from './access.controller';
import { styles } from './access.styles';
import { AccessConnectionsTable } from './access-connections-table.view';
import { AccessPoliciesTable } from './access-policies-table.view';

export function AccessOverview({ controller }: { controller: AccessController }) {
  const m = useMessages('organizationProfile').access;
  const activePolicies = controller.data.policies.filter(policy => policy.status === 'active');
  const inactivePolicies = controller.data.policies.filter(policy => policy.status !== 'active');

  return (
    <Panel.Root render={<div {...themeProps('organization-profile-access-panel')} />}>
      <Panel.Title>{m.title}</Panel.Title>
      <Tabs.Root
        value={controller.tab}
        onValueChange={controller.onTabChange}
      >
        <Tabs.List aria-label={m.title}>
          <Tabs.Tab value='policies'>{m.policies}</Tabs.Tab>
          <Tabs.Tab value='connections'>{m.connections}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel
          value='policies'
          xstyle={styles.stack}
        >
          {controller.policyLoad.isPending ? <div role='status'>{m.loadingPolicy}</div> : null}
          <Section.Error>{controller.policyLoad.error}</Section.Error>
          <Section.Root>
            <Section.Group>
              <Section.Header>
                <Section.Content>
                  <Section.Title xstyle={styles.compactTitle}>{m.accessPolicies}</Section.Title>
                  <Section.Description xstyle={styles.compactDescription}>{m.description}</Section.Description>
                </Section.Content>
                <Section.Actions xstyle={styles.headerActions}>
                  {controller.data.canCreatePolicy !== false ? (
                    <Button
                      disabled={controller.policyLoad.isPending}
                      onClick={() => controller.onEdit()}
                    >
                      {m.addPolicy}
                    </Button>
                  ) : null}
                </Section.Actions>
              </Section.Header>
              <AccessPoliciesTable
                data={controller.data}
                policies={activePolicies}
                includeDefault
                isPolicyLoadPending={controller.policyLoad.isPending}
                onEdit={policy => controller.onEdit(policy)}
              />
            </Section.Group>
          </Section.Root>
          {inactivePolicies.length > 0 ? (
            <Section.Root>
              <Section.Group>
                <Section.Header>
                  <Section.Title>{m.inactive}</Section.Title>
                </Section.Header>
                <AccessPoliciesTable
                  data={controller.data}
                  policies={inactivePolicies}
                  isPolicyLoadPending={controller.policyLoad.isPending}
                  onEdit={policy => controller.onEdit(policy)}
                />
              </Section.Group>
            </Section.Root>
          ) : null}
          {controller.data.policyListError ? (
            <div>
              <Section.Error>{m.loadPoliciesError}</Section.Error>
              <Button onClick={() => void controller.data.retryPolicies?.()}>{m.retry}</Button>
            </div>
          ) : controller.data.loadMorePolicies ? (
            <SubmitButton
              type='button'
              isPending={Boolean(controller.data.isLoadingMorePolicies)}
              onClick={controller.data.loadMorePolicies}
            >
              {m.loadMorePolicies}
            </SubmitButton>
          ) : null}
        </Tabs.Panel>
        <Tabs.Panel
          value='connections'
          xstyle={styles.stack}
        >
          <AccessConnectionsTable
            kind='sso'
            connections={controller.data.connections}
            canCreate={controller.data.canCreateSso}
            isLoading={controller.data.isLoadingConnections}
            isError={controller.data.connectionLoadError}
            onRetry={controller.data.retryConnections}
            onSetup={controller.onSetup}
            onManage={controller.onManage}
          />
          <AccessConnectionsTable
            kind='directory'
            connections={controller.data.connections}
            canCreate={controller.data.canCreateDirectory}
            isLoading={controller.data.isLoadingConnections}
            isError={controller.data.connectionLoadError}
            onRetry={controller.data.retryConnections}
            onSetup={controller.onSetup}
            onManage={controller.onManage}
          />
        </Tabs.Panel>
      </Tabs.Root>
    </Panel.Root>
  );
}
