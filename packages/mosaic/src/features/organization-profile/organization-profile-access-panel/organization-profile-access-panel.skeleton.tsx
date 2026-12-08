import { inertProps } from '@clerk/shared/inert';
import * as stylex from '@stylexjs/stylex';

import { Panel } from '../../../components/panel';
import { Section } from '../../../components/section';
import { Skeleton } from '../../../components/skeleton';
import { Table } from '../../../components/table';
import { VisuallyHidden } from '../../../components/visually-hidden';
import { useMessages } from '../../../localization';
import { themeProps } from '../../../props';
import { styles } from './organization-profile-access-panel.styles';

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
      <Panel.Title>{m.title}</Panel.Title>
      <VisuallyHidden role='status'>{m.loadingPolicies}</VisuallyHidden>
      <div
        aria-busy
        {...inertProps(true)}
        {...stylex.props(styles.stack)}
      >
        <Section.Root>
          <Section.Group>
            <Section.Header>
              <Section.Content>
                <Section.Title xstyle={styles.compactTitle}>{m.accessPolicies}</Section.Title>
                <Section.Description xstyle={styles.compactDescription}>{m.description}</Section.Description>
              </Section.Content>
            </Section.Header>
            <Table.Root aria-label={m.accessPolicies}>
              <Table.Header>
                <Table.Column>{m.target}</Table.Column>
                <Table.Column>{m.enrollment}</Table.Column>
                <Table.Column>{m.authentication}</Table.Column>
              </Table.Header>
              <Table.Body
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
                  </Table.Row>
                )}
              </Table.Body>
            </Table.Root>
          </Section.Group>
        </Section.Root>
      </div>
    </Panel.Root>
  );
}

export function AccessConnectionsTableSkeleton({ label }: { label: string }) {
  const m = useMessages('organizationProfile').access;
  return (
    <div
      aria-busy
      {...inertProps(true)}
    >
      <VisuallyHidden role='status'>{m.loadingConnections}</VisuallyHidden>
      <Table.Root aria-label={label}>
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
                <Skeleton>{item.status}</Skeleton>
              </Table.Cell>
              <Table.Cell align='end'>
                <Skeleton visible={false}>{m.actions}</Skeleton>
              </Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
    </div>
  );
}
