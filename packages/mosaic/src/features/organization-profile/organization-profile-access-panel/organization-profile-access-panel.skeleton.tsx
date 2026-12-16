import { inertProps } from '@clerk/shared/inert';

import { ActionMenu } from '../../../components/action-menu';
import { Badge } from '../../../components/badge';
import { Panel } from '../../../components/panel';
import { Section } from '../../../components/section';
import { Skeleton } from '../../../components/skeleton';
import { Table } from '../../../components/table';
import { Tabs } from '../../../components/tabs';
import { VisuallyHidden } from '../../../components/visually-hidden';
import { useMessages } from '../../../localization';
import { themeProps } from '../../../props';

const POLICY_PLACEHOLDERS = [
  { id: 'policy_placeholder_1', target: 'acme.example', enrollment: 'Invitation only', auth: 'Default' },
  { id: 'policy_placeholder_2', target: 'globex.example', enrollment: 'Join automatically', auth: 'Okta Workforce' },
  { id: 'policy_placeholder_3', target: 'Everyone else', enrollment: 'Invitation only', auth: 'Default' },
];

const CONNECTION_PLACEHOLDERS = [
  { id: 'connection_placeholder_1', name: 'Okta Workforce', type: 'SSO', status: 'Active' },
  { id: 'connection_placeholder_2', name: 'Engineering directory', type: 'Directory Sync', status: 'Active' },
];

export function AccessPanelSkeleton() {
  const m = useMessages('organizationProfile').access;
  return (
    <Panel.Root render={<div {...themeProps('organization-profile-access-panel')} />}>
      <Panel.Body>
        <Panel.Title>{m.title}</Panel.Title>
        <VisuallyHidden role='status'>{m.loadingPolicies}</VisuallyHidden>
        <Tabs.Root value='policies'>
          <Tabs.List
            aria-label={m.title}
            aria-hidden
            {...inertProps(true)}
          >
            <Tabs.Tab value='policies'>{m.policies}</Tabs.Tab>
            <Tabs.Tab value='connections'>{m.connections}</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value='policies'>
            <Panel.Sections>
              <Section.Root>
                <Section.Group>
                  <Section.Header>
                    <Section.Content>
                      <Section.Title>{m.accessPolicies}</Section.Title>
                      <Section.Description>{m.description}</Section.Description>
                    </Section.Content>
                  </Section.Header>
                  <Table.Root
                    aria-label={m.accessPolicies}
                    aria-busy
                  >
                    <Table.Header>
                      <Table.Column>{m.target}</Table.Column>
                      <Table.Column>{m.enrollment}</Table.Column>
                      <Table.Column>{m.authentication}</Table.Column>
                      <Table.Column
                        width='3.5rem'
                        align='end'
                      >
                        <VisuallyHidden>{m.actions}</VisuallyHidden>
                      </Table.Column>
                    </Table.Header>
                    <Table.Body
                      aria-hidden
                      {...inertProps(true)}
                      items={POLICY_PLACEHOLDERS}
                      itemToStringValue={item => item.id}
                    >
                      {item => (
                        <Table.Row key={item.id}>
                          <Table.Cell>
                            <Skeleton>{item.target}</Skeleton>
                          </Table.Cell>
                          <Table.Cell>
                            <Skeleton>{item.enrollment}</Skeleton>
                          </Table.Cell>
                          <Table.Cell>
                            <Skeleton>{item.auth}</Skeleton>
                          </Table.Cell>
                          <Table.Cell align='end'>
                            <Skeleton visible={false}>
                              <ActionMenu
                                label={m.actions}
                                actions={[]}
                                disabled
                              />
                            </Skeleton>
                          </Table.Cell>
                        </Table.Row>
                      )}
                    </Table.Body>
                  </Table.Root>
                </Section.Group>
              </Section.Root>
            </Panel.Sections>
          </Tabs.Panel>
        </Tabs.Root>
      </Panel.Body>
    </Panel.Root>
  );
}

export function AccessConnectionsTableSkeleton({ label }: { label: string }) {
  const m = useMessages('organizationProfile').access;
  return (
    <>
      <VisuallyHidden role='status'>{m.loadingConnections}</VisuallyHidden>
      <Table.Root
        aria-label={label}
        aria-busy
      >
        <Table.Header>
          <Table.Column width='45%'>{m.connection}</Table.Column>
          <Table.Column>{m.type}</Table.Column>
          <Table.Column>{m.status}</Table.Column>
          <Table.Column
            width='3.5rem'
            align='end'
          >
            <VisuallyHidden>{m.actions}</VisuallyHidden>
          </Table.Column>
        </Table.Header>
        <Table.Body
          aria-hidden
          {...inertProps(true)}
          items={CONNECTION_PLACEHOLDERS}
          itemToStringValue={item => item.id}
        >
          {item => (
            <Table.Row key={item.id}>
              <Table.Cell>
                <Skeleton>{item.name}</Skeleton>
              </Table.Cell>
              <Table.Cell>
                <Skeleton>{item.type}</Skeleton>
              </Table.Cell>
              <Table.Cell>
                <Skeleton shape='pill'>
                  <Badge>{item.status}</Badge>
                </Skeleton>
              </Table.Cell>
              <Table.Cell align='end'>
                <Skeleton visible={false}>
                  <ActionMenu
                    label={m.actions}
                    actions={[]}
                    disabled
                  />
                </Skeleton>
              </Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
    </>
  );
}
