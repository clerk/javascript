import { ActionMenu } from '../../../components/action-menu';
import { Badge } from '../../../components/badge';
import { Button } from '../../../components/button';
import { EmptyState } from '../../../components/empty-state';
import { Icon } from '../../../components/icon';
import { Section } from '../../../components/section';
import { Table } from '../../../components/table';
import { VisuallyHidden } from '../../../components/visually-hidden';
import { EnterpriseConnections } from '../../../icons/glyphs/enterprise-connections';
import { Plus } from '../../../icons/glyphs/plus';
import { Users } from '../../../icons/glyphs/users';
import { useMessages } from '../../../localization';
import { ConnectionsTableSkeleton } from './access.skeleton';
import { styles } from './access.styles';
import type { AccessConnection, ConnectionKind } from './access.types';
import { AccessConnectionName } from './access-policies-table.view';

export function AccessConnectionsTable({
  kind,
  connections,
  canCreate,
  isLoading,
  isError,
  onRetry,
  onSetup,
  onManage,
}: {
  kind: ConnectionKind;
  connections: AccessConnection[];
  canCreate?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => Promise<void>;
  onSetup: (kind: ConnectionKind) => void;
  onManage: (id: string) => void;
}) {
  const m = useMessages('organizationProfile').access;
  const title = kind === 'sso' ? m.ssoShort : m.directorySync;
  const empty = kind === 'sso' ? m.emptySso : m.emptyDirectory;
  const items = connections.filter(item => item.kind === kind);

  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Title xstyle={styles.compactTitle}>{title}</Section.Title>
          {canCreate !== false ? (
            <Section.Actions xstyle={styles.headerActions}>
              <Button
                size='sm'
                variant='outline'
                color='neutral'
                aria-label={kind === 'sso' ? m.addConnection : m.addDirectory}
                onClick={() => onSetup(kind)}
              >
                <Icon glyph={Plus} />
                {m.add}
              </Button>
            </Section.Actions>
          ) : null}
        </Section.Header>
        {isError ? (
          <Section.Error>
            {m.loadConnectionsError}
            <Button onClick={() => void onRetry?.()}>{m.retry}</Button>
          </Section.Error>
        ) : null}
        {isLoading && items.length === 0 ? (
          <ConnectionsTableSkeleton label={title} />
        ) : (
          <Table.Root aria-label={title}>
            <Table.Header>
              <Table.Column width='50%'>{m.connection}</Table.Column>
              <Table.Column>{m.status}</Table.Column>
              <Table.Column
                width='3.5rem'
                align='end'
              >
                <VisuallyHidden>{m.actions}</VisuallyHidden>
              </Table.Column>
            </Table.Header>
            <Table.Body
              items={items}
              itemToStringValue={item => item.id}
              renderEmptyState={
                isLoading || isError
                  ? undefined
                  : () => (
                      <EmptyState.Root role='status'>
                        <EmptyState.Icon glyph={kind === 'sso' ? EnterpriseConnections : Users} />
                        <EmptyState.Label>{empty.label}</EmptyState.Label>
                        <EmptyState.Description>{empty.description}</EmptyState.Description>
                      </EmptyState.Root>
                    )
              }
            >
              {item => (
                <Table.Row key={item.id}>
                  <Table.Cell>
                    <AccessConnectionName connection={item} />
                  </Table.Cell>
                  <Table.Cell>
                    <Badge color={item.status === 'inactive' ? 'neutral' : 'positive'}>
                      {item.status === 'inactive' ? m.inactive : m.active}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell align='end'>
                    {item.canManage !== false ? (
                      <ActionMenu
                        label={m.actions}
                        actions={[{ label: m.manage, onClick: () => onManage(item.id) }]}
                      />
                    ) : null}
                  </Table.Cell>
                </Table.Row>
              )}
            </Table.Body>
          </Table.Root>
        )}
      </Section.Group>
    </Section.Root>
  );
}
