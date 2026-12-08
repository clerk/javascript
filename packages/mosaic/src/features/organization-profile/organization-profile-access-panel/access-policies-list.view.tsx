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
import { InformationCircle } from '../../../icons/glyphs/information-circle';
import { Lock } from '../../../icons/glyphs/lock';
import { fill, useMessages } from '../../../localization';
import { AccessConnectionName } from './access-connection-name.view';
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
    (draftPolicies.items.length > 0 || draftPolicies.totalCount > 0 || Boolean(draftPolicies.isError));

  return (
    <div {...stylex.props(styles.stack)}>
      <PoliciesSection
        title={m.accessPolicies}
        description={m.description}
        action={
          canReadPolicies && onAddPolicy ? (
            <Section.Actions xstyle={styles.headerActions}>
              <Button onClick={onAddPolicy}>{m.addPolicy}</Button>
            </Section.Actions>
          ) : null
        }
        canReadPolicies={canReadPolicies}
        page={
          canReadPolicies
            ? activePolicies
            : { ...activePolicies, items: [], totalCount: 0, isFetching: false, isError: false }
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
    </div>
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
  const showPagination = canReadPolicies && !page.isError && Math.ceil(page.totalCount / page.pageSize) > 1;

  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          {description ? (
            <Section.Content>
              <Section.Title xstyle={styles.compactTitle}>{title}</Section.Title>
              <Section.Description xstyle={styles.compactDescription}>{description}</Section.Description>
            </Section.Content>
          ) : (
            <Section.Title xstyle={styles.compactTitle}>{title}</Section.Title>
          )}
          {action}
        </Section.Header>
        <div {...stylex.props(styles.tableStack)}>
          {page.isError ? (
            <PoliciesErrorRow onRetry={page.onRetry} />
          ) : (
            <>
              <AccessPoliciesTable
                label={title}
                page={page}
                canReadPolicies={canReadPolicies}
                connections={connections}
                onManagePolicy={onManagePolicy}
                registerTrigger={registerTrigger}
              />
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
            </>
          )}
        </div>
      </Section.Group>
    </Section.Root>
  );
}

function PoliciesErrorRow({ onRetry }: { onRetry?: () => void }) {
  const m = useMessages('organizationProfile').access;
  return (
    <div {...stylex.props(styles.errorRow)}>
      <Section.Error>{m.loadPoliciesError}</Section.Error>
      {onRetry ? (
        <Button
          size='sm'
          variant='outline'
          color='neutral'
          onClick={onRetry}
        >
          {m.retry}
        </Button>
      ) : null}
    </div>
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
        items={page.items}
        itemToStringValue={item => item.id}
        renderEmptyState={() =>
          canReadPolicies ? (
            m.noPolicies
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
                ) : (
                  <>
                    {targetName}
                    {policy.status === 'draft' ? (
                      <Badge
                        color='neutral'
                        xstyle={styles.policyStatusBadge}
                      >
                        {m.draft}
                      </Badge>
                    ) : null}
                  </>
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
