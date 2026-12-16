import type { Ref } from 'react';

import { ActionMenu } from '../../../components/action-menu';
import { Badge } from '../../../components/badge';
import { Button } from '../../../components/button';
import { EmptyState } from '../../../components/empty-state';
import { Icon } from '../../../components/icon';
import { Menu } from '../../../components/menu';
import { Section } from '../../../components/section';
import { Table } from '../../../components/table';
import { VisuallyHidden } from '../../../components/visually-hidden';
import { ArrowReturnRight } from '../../../icons/glyphs/arrow-return-right';
import { ChevronDown } from '../../../icons/glyphs/chevron-down';
import { EnterpriseConnections } from '../../../icons/glyphs/enterprise-connections';
import { ExclamationCircle } from '../../../icons/glyphs/exclamation-circle';
import { Plus } from '../../../icons/glyphs/plus';
import { Users } from '../../../icons/glyphs/users';
import { fill, useMessages } from '../../../localization';
import { rtl } from '../../../styles/rtl.styles';
import { colors } from '../../../styles/typography.styles';
import { AccessConnectionName } from './access-connection-name.view';
import { AccessConnectionsTableSkeleton } from './organization-profile-access-panel.skeleton';
import { styles } from './organization-profile-access-panel.styles';
import type {
  AccessConnection,
  AccessConnectionsList,
  AccessDirectoryConnection,
} from './organization-profile-access-panel.types';

export interface AccessConnectionsSectionViewProps {
  connections: AccessConnectionsList;
  onAddSso?: () => void;
  onManageSso?: (connectionId: string) => void;
  onAddDirectory?: () => void;
  onManageDirectory?: (directory: AccessDirectoryConnection) => void;
  registerTrigger?: (connectionId: string) => Ref<HTMLButtonElement>;
}

function getConnectionStatus(
  item: AccessConnection,
  m: { active: string; paused: string; inactive: string },
): { color: 'positive' | 'warning' | 'neutral'; label: string } {
  if (item.kind === 'sso') {
    return item.active ? { color: 'positive', label: m.active } : { color: 'neutral', label: m.inactive };
  }
  if (!item.enabled) {
    return { color: 'neutral', label: m.inactive };
  }
  if (item.paused) {
    return { color: 'warning', label: m.paused };
  }
  return { color: 'positive', label: m.active };
}

function AddConnectionMenu({ onAddSso, onAddDirectory }: { onAddSso?: () => void; onAddDirectory?: () => void }) {
  const m = useMessages('organizationProfile').access;
  if (!onAddSso && !onAddDirectory) {
    return null;
  }

  return (
    <Section.Actions>
      <Menu.Root>
        <Menu.Trigger
          render={
            <Button
              size='sm'
              variant='outline'
              color='neutral'
            />
          }
        >
          <Icon glyph={Plus} />
          {m.add}
          <Icon glyph={ChevronDown} />
        </Menu.Trigger>
        <Menu.Popup>
          {onAddSso ? (
            <Menu.Item
              label={m.addSsoConnection}
              onClick={onAddSso}
            >
              <Menu.Media>
                <Icon glyph={EnterpriseConnections} />
              </Menu.Media>
              <Menu.Label>{m.addSsoConnection}</Menu.Label>
            </Menu.Item>
          ) : null}
          {onAddDirectory ? (
            <Menu.Item
              label={m.addDirectorySync}
              onClick={onAddDirectory}
            >
              <Menu.Media>
                <Icon glyph={Users} />
              </Menu.Media>
              <Menu.Label>{m.addDirectorySync}</Menu.Label>
            </Menu.Item>
          ) : null}
        </Menu.Popup>
      </Menu.Root>
    </Section.Actions>
  );
}

function ConnectionRowAction({
  item,
  onManageSso,
  onManageDirectory,
  registerTrigger,
}: {
  item: AccessConnection;
  onManageSso?: (connectionId: string) => void;
  onManageDirectory?: (directory: AccessDirectoryConnection) => void;
  registerTrigger?: (connectionId: string) => Ref<HTMLButtonElement>;
}) {
  const m = useMessages('organizationProfile').access;
  if (item.canManage === false) {
    return null;
  }

  const onManage =
    item.kind === 'sso'
      ? onManageSso
        ? () => onManageSso(item.id)
        : undefined
      : onManageDirectory
        ? () => onManageDirectory(item)
        : undefined;

  if (!onManage) {
    return null;
  }

  return (
    <ActionMenu
      label={fill(m.manageLabel, { name: item.name })}
      triggerRef={registerTrigger?.(item.id)}
      actions={[{ label: m.manage, onClick: onManage }]}
    />
  );
}

export function AccessConnectionsSectionView({
  connections,
  onAddSso,
  onManageSso,
  onAddDirectory,
  onManageDirectory,
  registerTrigger,
}: AccessConnectionsSectionViewProps) {
  const m = useMessages('organizationProfile').access;
  const { items, isLoading, isError, onRetry } = connections;

  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Content>
            <Section.Title>{m.connections}</Section.Title>
          </Section.Content>
          <AddConnectionMenu
            onAddSso={onAddSso}
            onAddDirectory={onAddDirectory}
          />
        </Section.Header>
        {isLoading && items.length === 0 ? (
          <AccessConnectionsTableSkeleton label={m.connections} />
        ) : (
          <Table.Root aria-label={m.connections}>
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
              items={isError ? [] : items}
              itemToStringValue={item => item.id}
              renderEmptyState={
                isLoading
                  ? undefined
                  : () =>
                      isError ? (
                        <EmptyState.Root role='alert'>
                          <EmptyState.Icon glyph={ExclamationCircle} />
                          <EmptyState.Label>{m.loadConnectionsError}</EmptyState.Label>
                          {onRetry ? (
                            <EmptyState.Actions>
                              <Button onClick={onRetry}>{m.retry}</Button>
                            </EmptyState.Actions>
                          ) : null}
                        </EmptyState.Root>
                      ) : (
                        <EmptyState.Root role='status'>
                          <EmptyState.Icon glyph={EnterpriseConnections} />
                          <EmptyState.Label>{m.emptyConnections.label}</EmptyState.Label>
                          <EmptyState.Description>{m.emptyConnections.description}</EmptyState.Description>
                        </EmptyState.Root>
                      )
              }
            >
              {item => {
                const status = getConnectionStatus(item, m);
                const isDirectory = item.kind === 'directory';
                return (
                  <Table.Row
                    key={item.id}
                    xstyle={isDirectory ? styles.subtleRow : undefined}
                  >
                    <Table.Cell>
                      <AccessConnectionName
                        connection={item}
                        prefix={
                          isDirectory ? (
                            <Icon
                              glyph={ArrowReturnRight}
                              xstyle={[colors['foreground-secondary'], rtl.mirror]}
                            />
                          ) : undefined
                        }
                      />
                    </Table.Cell>
                    <Table.Cell>{item.kind === 'sso' ? m.ssoShort : m.directorySync}</Table.Cell>
                    <Table.Cell>
                      <Badge color={status.color}>{status.label}</Badge>
                    </Table.Cell>
                    <Table.Cell align='end'>
                      <ConnectionRowAction
                        item={item}
                        onManageSso={onManageSso}
                        onManageDirectory={onManageDirectory}
                        registerTrigger={registerTrigger}
                      />
                    </Table.Cell>
                  </Table.Row>
                );
              }}
            </Table.Body>
          </Table.Root>
        )}
      </Section.Group>
    </Section.Root>
  );
}
