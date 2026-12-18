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
import { Tooltip } from '../../../components/tooltip';
import { VisuallyHidden } from '../../../components/visually-hidden';
import { ExclamationCircle } from '../../../icons/glyphs/exclamation-circle';
import { InformationCircle } from '../../../icons/glyphs/information-circle';
import { Lock } from '../../../icons/glyphs/lock';
import { fill, useMessages } from '../../../localization';
import { AccessConnectionName } from './access-connection-name.view';
import { AccessPoliciesTableSkeleton } from './organization-profile-access-panel.skeleton';
import { styles } from './organization-profile-access-panel.styles';
import type {
  AccessConnection,
  AccessDirectoryConnection,
  AccessPolicy,
  AccessPolicyEnrollmentMode,
  AccessPolicyListPage,
  AccessSsoConnection,
} from './organization-profile-access-panel.types';

export interface AccessPoliciesListViewProps {
  canReadPolicies?: boolean;
  activePolicies: AccessPolicyListPage;
  draftPolicies: AccessPolicyListPage;
  connections: AccessConnection[];
  onAddPolicy?: () => void;
  onManagePolicy?: (policy: AccessPolicy) => void;
  registerTrigger?: (policyId: string) => Ref<HTMLButtonElement>;
}

interface PaginationLabels {
  label: string;
  range: string;
  firstPage: string;
  previousPage: string;
  nextPage: string;
  lastPage: string;
}

export function AccessPoliciesListView({
  canReadPolicies = true,
  activePolicies,
  draftPolicies,
  connections,
  onAddPolicy,
  onManagePolicy,
  registerTrigger,
}: AccessPoliciesListViewProps) {
  const m = useMessages('organizationProfile').access;
  const showDraftSection =
    canReadPolicies &&
    !activePolicies.isLoading &&
    !draftPolicies.isLoading &&
    (draftPolicies.items.length > 0 || draftPolicies.totalCount > 0 || Boolean(draftPolicies.isError));

  return (
    <Section.Root>
      <PoliciesSection
        title={m.accessPolicies}
        description={m.description}
        action={
          canReadPolicies && onAddPolicy ? (
            <Section.Actions>
              <Button
                disabled={activePolicies.isLoading}
                onClick={onAddPolicy}
              >
                {m.addPolicy}
              </Button>
            </Section.Actions>
          ) : null
        }
        canReadPolicies={canReadPolicies}
        page={
          canReadPolicies
            ? activePolicies
            : { ...activePolicies, items: [], totalCount: 0, isLoading: false, isFetching: false, isError: false }
        }
        paginationLabels={m.activePoliciesPagination}
        connections={connections}
        onManagePolicy={onManagePolicy}
        registerTrigger={registerTrigger}
      />
      {showDraftSection ? (
        <PoliciesSection
          title={m.inactive}
          page={draftPolicies}
          paginationLabels={m.inactivePoliciesPagination}
          connections={connections}
          onManagePolicy={onManagePolicy}
          registerTrigger={registerTrigger}
        />
      ) : null}
    </Section.Root>
  );
}

function PoliciesSection({
  title,
  description,
  action,
  canReadPolicies = true,
  page,
  paginationLabels,
  connections,
  onManagePolicy,
  registerTrigger,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  canReadPolicies?: boolean;
  page: AccessPolicyListPage;
  paginationLabels: PaginationLabels;
  connections: AccessConnection[];
  onManagePolicy?: (policy: AccessPolicy) => void;
  registerTrigger?: (policyId: string) => Ref<HTMLButtonElement>;
}) {
  const m = useMessages('organizationProfile').access;
  const showPagination =
    canReadPolicies && !page.isLoading && !page.isError && Math.ceil(page.totalCount / page.pageSize) > 1;

  return (
    <Section.Group>
      <Section.Header>
        <Section.Content>
          <Section.Title>{title}</Section.Title>
          {description ? <Section.Description>{description}</Section.Description> : null}
        </Section.Content>
        {action}
      </Section.Header>
      <div {...stylex.props(styles.stepStack)}>
        {canReadPolicies && page.isLoading ? (
          <AccessPoliciesTableSkeleton
            label={title}
            loadingMessage={m.loadingPolicies}
          />
        ) : (
          <AccessPoliciesTable
            label={title}
            page={page}
            canReadPolicies={canReadPolicies}
            connections={connections}
            onManagePolicy={onManagePolicy}
            registerTrigger={registerTrigger}
          />
        )}
        {showPagination ? (
          <Pagination
            page={page.page}
            pageSize={page.pageSize}
            totalItems={page.totalCount}
            disabled={page.isFetching}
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

function enrollmentModeLabel(
  mode: AccessPolicyEnrollmentMode,
  m: {
    invitationOnly: string;
    inviteAutomatically: string;
    requestAccess: string;
    joinAutomatically: string;
    blocked: string;
  },
): string {
  switch (mode) {
    case 'invitation_only':
      return m.invitationOnly;
    case 'invite_automatically':
      return m.inviteAutomatically;
    case 'request_access':
      return m.requestAccess;
    case 'join_automatically':
    case 'sso':
      return m.joinAutomatically;
    case 'blocked':
      return m.blocked;
  }
}

function AccessPoliciesTable({
  label,
  page,
  canReadPolicies = true,
  connections,
  onManagePolicy,
  registerTrigger,
}: {
  label: string;
  page: AccessPolicyListPage;
  canReadPolicies?: boolean;
  connections: AccessConnection[];
  onManagePolicy?: (policy: AccessPolicy) => void;
  registerTrigger?: (policyId: string) => Ref<HTMLButtonElement>;
}) {
  const m = useMessages('organizationProfile').access;
  const hasOtherPolicies = page.totalCount > 1 || page.items.some(item => !item.isDefault);
  const ssoById = new Map<string, AccessSsoConnection>();
  const directoryById = new Map<string, AccessDirectoryConnection>();
  for (const connection of connections) {
    if (connection.kind === 'sso') {
      ssoById.set(connection.id, connection);
    } else {
      directoryById.set(connection.id, connection);
    }
  }

  return (
    <Table.Root
      aria-label={label}
      aria-busy={page.isFetching}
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
        items={page.isError ? [] : page.items}
        itemToStringValue={item => item.id}
        renderEmptyState={() =>
          page.isError ? (
            <EmptyState.Root role='alert'>
              <EmptyState.Icon glyph={ExclamationCircle} />
              <EmptyState.Label>{m.loadPoliciesError}</EmptyState.Label>
              {page.onRetry ? (
                <EmptyState.Actions>
                  <Button onClick={page.onRetry}>{m.retry}</Button>
                </EmptyState.Actions>
              ) : null}
            </EmptyState.Root>
          ) : canReadPolicies ? (
            <EmptyState.Root role='status'>
              <EmptyState.Label>{m.noPolicies}</EmptyState.Label>
            </EmptyState.Root>
          ) : (
            <EmptyState.Root role='status'>
              <EmptyState.Icon glyph={Lock} />
              <EmptyState.Label>{m.noPoliciesPermission.label}</EmptyState.Label>
              <EmptyState.Description>{m.noPoliciesPermission.description}</EmptyState.Description>
            </EmptyState.Root>
          )
        }
      >
        {policy => {
          const targetName = policy.domains.map(domain => domain.name).join(', ') || m.draft;
          const policyDirectories = policy.authentication?.directories ?? [];
          const matchedDirectories = policyDirectories
            .map(directory => directoryById.get(directory.id))
            .filter((directory): directory is AccessDirectoryConnection => Boolean(directory));
          const policySsoConnections = policy.authentication?.connections ?? [];
          const matchedSsoConnections = policySsoConnections
            .map(connection => ssoById.get(connection.id))
            .filter((connection): connection is AccessSsoConnection => Boolean(connection));

          const enrollmentFallback =
            policyDirectories
              .map(directory => directory.name)
              .filter(Boolean)
              .join(', ') ||
            (policy.authentication?.provisioning === 'directory'
              ? m.directory
              : enrollmentModeLabel(policy.enrollmentMode, m));

          const authFallback =
            policySsoConnections
              .map(connection => connection.name)
              .filter(Boolean)
              .join(', ') || m.sso;

          return (
            <Table.Row key={policy.id}>
              <Table.Cell>
                {policy.isDefault ? (
                  <PolicyLabelWithHelp
                    label={hasOtherPolicies ? m.everyoneElse : m.everyone}
                    description={m.everyoneDescription}
                  />
                ) : policy.status === 'draft' ? (
                  <span {...stylex.props(styles.row)}>
                    {targetName}
                    <Badge color='neutral'>{m.draft}</Badge>
                  </span>
                ) : (
                  targetName
                )}
              </Table.Cell>
              <Table.Cell>
                {!policy.isDefault && policy.enrollmentMode === 'sso' ? (
                  <PolicyConnections
                    connections={matchedDirectories}
                    fallback={enrollmentFallback}
                  />
                ) : (
                  enrollmentModeLabel(policy.enrollmentMode, m)
                )}
              </Table.Cell>
              <Table.Cell>
                {!policy.isDefault && policy.authentication ? (
                  <PolicyConnections
                    connections={matchedSsoConnections}
                    fallback={authFallback}
                  />
                ) : (
                  <PolicyLabelWithHelp
                    label={m.defaultAuthentication}
                    description={m.defaultDescription}
                  />
                )}
              </Table.Cell>
              <Table.Cell align='end'>
                {!policy.isDefault && policy.canEdit !== false && onManagePolicy ? (
                  <ActionMenu
                    label={fill(m.manageLabel, { name: targetName })}
                    triggerRef={registerTrigger?.(policy.id)}
                    actions={[{ label: m.manage, onClick: () => onManagePolicy(policy) }]}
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

function PolicyConnections({
  connections,
  fallback,
}: {
  connections: Array<{ id: string; name: string; provider: string; logoPublicUrl?: string | null }>;
  fallback: string;
}) {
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
