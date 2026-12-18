import * as stylex from '@stylexjs/stylex';
import type { ReactNode, Ref } from 'react';

import { ActionMenu } from '../../../components/action-menu';
import { Badge } from '../../../components/badge';
import { Button } from '../../../components/button';
import { EmptyState } from '../../../components/empty-state';
import { Icon } from '../../../components/icon';
import { Pagination } from '../../../components/pagination';
import { Section } from '../../../components/section';
import { Table } from '../../../components/table';
import { VisuallyHidden } from '../../../components/visually-hidden';
import { EnterpriseConnections } from '../../../icons/glyphs/enterprise-connections';
import { ExclamationCircle } from '../../../icons/glyphs/exclamation-circle';
import { Plus } from '../../../icons/glyphs/plus';
import { Users } from '../../../icons/glyphs/users';
import { fill, useMessages } from '../../../localization';
import { AccessConnectionName } from './access-connection-name.view';
import { AccessConnectionsTableSkeleton } from './organization-profile-access-panel.skeleton';
import { styles } from './organization-profile-access-panel.styles';
import type {
  AccessConnection,
  AccessDirectoryConnection,
  AccessDirectoryConnectionListPage,
  AccessSsoConnection,
  AccessSsoConnectionListPage,
} from './organization-profile-access-panel.types';

export interface AccessConnectionsSectionViewProps {
  ssoConnections: AccessSsoConnectionListPage;
  directories: AccessDirectoryConnectionListPage;
  onAddSso?: () => void;
  onManageSso?: (connectionId: string) => void;
  onAddDirectory?: () => void;
  onManageDirectory?: (directory: AccessDirectoryConnection) => void;
  registerTrigger?: (connectionId: string) => Ref<HTMLButtonElement>;
}

interface PaginationLabels {
  label: string;
  range: string;
  firstPage: string;
  previousPage: string;
  nextPage: string;
  lastPage: string;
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

function ConnectionRowAction<T extends AccessConnection>({
  item,
  onManage,
  registerTrigger,
}: {
  item: T;
  onManage?: (item: T) => void;
  registerTrigger?: (connectionId: string) => Ref<HTMLButtonElement>;
}) {
  const m = useMessages('organizationProfile').access;
  if (item.canManage === false || !onManage) {
    return null;
  }

  return (
    <ActionMenu
      label={fill(m.manageLabel, { name: item.name })}
      triggerRef={registerTrigger?.(item.id)}
      actions={[{ label: m.manage, onClick: () => onManage(item) }]}
    />
  );
}

function ConnectionsTableSection<T extends AccessConnection>({
  title,
  addLabel,
  onAdd,
  page,
  loadingMessage,
  loadErrorMessage,
  emptyIcon,
  emptyLabel,
  emptyDescription,
  paginationLabels,
  onManage,
  registerTrigger,
}: {
  title: string;
  addLabel: string;
  onAdd?: () => void;
  page: {
    items: T[];
    page: number;
    pageSize: number;
    totalCount: number;
    isLoading?: boolean;
    isFetching?: boolean;
    isError?: boolean;
    onPageChange?: (page: number) => void;
    onRetry?: () => void;
  };
  loadingMessage: string;
  loadErrorMessage: string;
  emptyIcon: ReactNode;
  emptyLabel: string;
  emptyDescription: string;
  paginationLabels: PaginationLabels;
  onManage?: (item: T) => void;
  registerTrigger?: (connectionId: string) => Ref<HTMLButtonElement>;
}) {
  const m = useMessages('organizationProfile').access;
  const { items, isLoading, isFetching, isError, onRetry } = page;
  const showPagination = !isLoading && !isError && Math.ceil(page.totalCount / page.pageSize) > 1;

  return (
    <Section.Group>
      <Section.Header>
        <Section.Content>
          <Section.Title>{title}</Section.Title>
        </Section.Content>
        {onAdd ? (
          <Section.Actions>
            <Button
              size='sm'
              variant='outline'
              color='neutral'
              aria-label={addLabel}
              disabled={isLoading}
              onClick={onAdd}
            >
              <Icon glyph={Plus} />
              {m.add}
            </Button>
          </Section.Actions>
        ) : null}
      </Section.Header>
      <div {...stylex.props(styles.stepStack)}>
        {isLoading ? (
          <AccessConnectionsTableSkeleton
            label={title}
            loadingMessage={loadingMessage}
          />
        ) : (
          <Table.Root aria-label={title}>
            <Table.Header>
              <Table.Column width='55%'>{m.connection}</Table.Column>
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
                          <EmptyState.Label>{loadErrorMessage}</EmptyState.Label>
                          {onRetry ? (
                            <EmptyState.Actions>
                              <Button onClick={onRetry}>{m.retry}</Button>
                            </EmptyState.Actions>
                          ) : null}
                        </EmptyState.Root>
                      ) : (
                        <EmptyState.Root role='status'>
                          {emptyIcon}
                          <EmptyState.Label>{emptyLabel}</EmptyState.Label>
                          <EmptyState.Description>{emptyDescription}</EmptyState.Description>
                        </EmptyState.Root>
                      )
              }
            >
              {item => {
                const status = getConnectionStatus(item, m);
                return (
                  <Table.Row key={item.id}>
                    <Table.Cell>
                      <AccessConnectionName connection={item} />
                    </Table.Cell>
                    <Table.Cell>
                      <Badge color={status.color}>{status.label}</Badge>
                    </Table.Cell>
                    <Table.Cell align='end'>
                      <ConnectionRowAction
                        item={item}
                        onManage={onManage}
                        registerTrigger={registerTrigger}
                      />
                    </Table.Cell>
                  </Table.Row>
                );
              }}
            </Table.Body>
          </Table.Root>
        )}
        {showPagination ? (
          <Pagination
            page={page.page}
            pageSize={page.pageSize}
            totalItems={page.totalCount}
            disabled={isFetching}
            onChange={page.onPageChange}
            label={paginationLabels.label}
            rangeLabel={paginationLabels.range}
            firstPageLabel={paginationLabels.firstPage}
            previousPageLabel={paginationLabels.previousPage}
            nextPageLabel={paginationLabels.nextPage}
            lastPageLabel={paginationLabels.lastPage}
          />
        ) : null}
      </div>
    </Section.Group>
  );
}

export function AccessConnectionsSectionView({
  ssoConnections,
  directories,
  onAddSso,
  onManageSso,
  onAddDirectory,
  onManageDirectory,
  registerTrigger,
}: AccessConnectionsSectionViewProps) {
  const m = useMessages('organizationProfile').access;

  return (
    <Section.Root>
      <ConnectionsTableSection<AccessSsoConnection>
        title={m.ssoShort}
        addLabel={m.addSsoConnection}
        onAdd={onAddSso}
        page={ssoConnections}
        loadingMessage={m.loadingSsoConnections}
        loadErrorMessage={m.loadSsoConnectionsError}
        emptyIcon={<EmptyState.Icon glyph={EnterpriseConnections} />}
        emptyLabel={m.emptySsoConnections.label}
        emptyDescription={m.emptySsoConnections.description}
        paginationLabels={m.ssoConnectionsPagination}
        onManage={onManageSso ? item => onManageSso(item.id) : undefined}
        registerTrigger={registerTrigger}
      />
      <ConnectionsTableSection<AccessDirectoryConnection>
        title={m.directorySync}
        addLabel={m.addDirectorySync}
        onAdd={onAddDirectory}
        page={directories}
        loadingMessage={m.loadingDirectories}
        loadErrorMessage={m.loadDirectoriesError}
        emptyIcon={<EmptyState.Icon glyph={Users} />}
        emptyLabel={m.emptyDirectories.label}
        emptyDescription={m.emptyDirectories.description}
        paginationLabels={m.directoriesPagination}
        onManage={onManageDirectory}
        registerTrigger={registerTrigger}
      />
    </Section.Root>
  );
}
