import * as stylex from '@stylexjs/stylex';

import { ActionMenu } from '../../../components/action-menu';
import { Badge } from '../../../components/badge';
import { Button } from '../../../components/button';
import { Icon } from '../../../components/icon';
import { Table } from '../../../components/table';
import { Tooltip } from '../../../components/tooltip';
import { VisuallyHidden } from '../../../components/visually-hidden';
import { InformationCircle } from '../../../icons/glyphs/information-circle';
import { useMessages } from '../../../localization';
import { styles } from './access.styles';
import type { AccessConnection, AccessPoliciesTableData, AccessPolicy } from './access.types';
import { AccessProviderIcon } from './access-fields.view';

export function AccessConnectionName({ connection }: { connection: AccessConnection }) {
  return (
    <span {...stylex.props(styles.connectionName)}>
      <AccessProviderIcon provider={connection.configuration.provider} />
      {connection.configuration.name}
    </span>
  );
}

export function AccessPoliciesTable({
  data,
  policies,
  includeDefault = false,
  isPolicyLoadPending,
  onEdit,
}: {
  data: AccessPoliciesTableData;
  policies: AccessPolicy[];
  includeDefault?: boolean;
  isPolicyLoadPending: boolean;
  onEdit: (policy: AccessPolicy) => void;
}) {
  const m = useMessages('organizationProfile').access;
  const rows = policies.map(policy => ({ id: policy.id, policy }));
  const items: { id: string; policy?: AccessPolicy }[] =
    includeDefault && data.defaultPolicy ? [...rows, { id: data.defaultPolicy.id }] : rows;

  return (
    <Table.Root aria-label={m.policies}>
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
        items={items}
        itemToStringValue={item => item.id}
        renderEmptyState={() => m.noPolicies}
      >
        {item => {
          const policyItem = item.policy;
          return (
            <Table.Row key={item.id}>
              <Table.Cell>
                {policyItem ? (
                  policyItem.domains.map(domain => domain.name).join(', ') || m.draft
                ) : (
                  <PolicyLabelWithHelp
                    label={policies.length ? m.everyoneElse : m.everyone}
                    description={m.everyoneDescription}
                  />
                )}
                {policyItem && policyItem.status !== 'active' ? (
                  <Badge
                    color='neutral'
                    xstyle={styles.policyStatusBadge}
                  >
                    {m[policyItem.status]}
                  </Badge>
                ) : null}
              </Table.Cell>
              <Table.Cell>
                <PolicyConnections
                  connections={data.connections.filter(
                    connection =>
                      policyItem?.enrollment === 'directory' && policyItem.directoryConnectionId === connection.id,
                  )}
                  fallback={
                    (policyItem?.directoryConnectionId &&
                      policyItem.connectionNames?.[policyItem.directoryConnectionId]) ||
                    m[policyItem?.enrollment ?? data.defaultPolicy?.enrollment ?? 'invitation']
                  }
                />
              </Table.Cell>
              <Table.Cell>
                {policyItem?.authentication === 'sso' ? (
                  <PolicyConnections
                    connections={data.connections.filter(connection =>
                      policyItem.ssoConnectionIds.includes(connection.id),
                    )}
                    fallback={
                      policyItem.ssoConnectionIds
                        .map(id => policyItem.connectionNames?.[id])
                        .filter(Boolean)
                        .join(', ') || m.sso
                    }
                  />
                ) : (
                  <PolicyLabelWithHelp
                    label={m.defaultAuthentication}
                    description={m.defaultDescription}
                  />
                )}
              </Table.Cell>
              <Table.Cell align='end'>
                {policyItem && policyItem.canEdit !== false ? (
                  <ActionMenu
                    label={m.actions}
                    disabled={isPolicyLoadPending}
                    actions={[{ label: m.manage, onClick: () => onEdit(policyItem) }]}
                  />
                ) : null}
              </Table.Cell>
            </Table.Row>
          );
        }}
      </Table.Body>
    </Table.Root>
  );
}

function PolicyLabelWithHelp({ label, description }: { label: string; description: string }) {
  return (
    <span {...stylex.props(styles.policyLabel)}>
      {label}
      <Tooltip.Root>
        <Tooltip.Trigger
          aria-label={description}
          render={
            <Button
              variant='link'
              color='neutral'
              size='xs'
            />
          }
        >
          <Icon
            glyph={InformationCircle}
            size='sm'
          />
        </Tooltip.Trigger>
        <Tooltip.Popup>{description}</Tooltip.Popup>
      </Tooltip.Root>
    </span>
  );
}

function PolicyConnections({ connections, fallback }: { connections: AccessConnection[]; fallback: string }) {
  return connections.length ? (
    <div {...stylex.props(styles.policyConnections)}>
      {connections.map(connection => (
        <AccessConnectionName
          key={connection.id}
          connection={connection}
        />
      ))}
    </div>
  ) : (
    fallback
  );
}
