import * as stylex from '@stylexjs/stylex';

import { Confirmation } from '../../../blocks/confirmation';
import { ActionMenu } from '../../../components/action-menu';
import { Avatar } from '../../../components/avatar';
import { Badge } from '../../../components/badge';
import { Button } from '../../../components/button';
import { EmptyState } from '../../../components/empty-state';
import { Entity } from '../../../components/entity';
import { Icon } from '../../../components/icon';
import { Pagination } from '../../../components/pagination';
import { Panel } from '../../../components/panel';
import { Table } from '../../../components/table';
import { Text } from '../../../components/text';
import { VisuallyHidden } from '../../../components/visually-hidden';
import { Bolt } from '../../../icons/glyphs/bolt';
import { ExclamationCircle } from '../../../icons/glyphs/exclamation-circle';
import { Plus } from '../../../icons/glyphs/plus';
import { fill, useMessages } from '../../../localization';
import { mergeStyleProps, themeProps } from '../../../props';
import { AgentsTableSkeleton } from './organization-profile-agents-panel.skeleton';
import { styles } from './organization-profile-agents-panel.styles';
import type { AgentsPanelViewProps, OrganizationProfileAgent } from './organization-profile-agents-panel.types';
import { OrganizationProfileCreateAgentDialog } from './organization-profile-create-agent.dialog';

const getRowId = (agent: OrganizationProfileAgent) => agent.id;

export function OrganizationProfileAgentsPanelView(props: AgentsPanelViewProps) {
  const m = useMessages('organizationProfile').agents;
  const query = props.searchValue.trim();
  const showPagination = Math.ceil(props.totalCount / props.pageSize) > 1;

  return (
    <Panel.Root render={<div {...themeProps('organization-profile-agents-panel')} />}>
      <Panel.Body>
        <Panel.Title>{m.title}</Panel.Title>
        {props.isLoading ? (
          <AgentsTableSkeleton
            hasCreate={Boolean(props.onCreate)}
            hasRemove={Boolean(props.remove)}
          />
        ) : (
          <div {...mergeStyleProps(themeProps('agents-table-tab'), stylex.props(styles.root))}>
            {props.isError ? null : <VisuallyHidden role='status'>{m.loaded}</VisuallyHidden>}
            <Table.Toolbar>
              <Table.Search
                ref={props.searchInputRef}
                label={m.search}
                clearLabel={m.clearSearch}
                value={props.searchValue}
                onValueChange={props.onSearchChange}
              />
              {props.onCreate ? (
                <Button
                  ref={props.createButtonRef}
                  onClick={props.onCreate}
                >
                  <Icon glyph={Plus} />
                  {m.createButton}
                </Button>
              ) : null}
            </Table.Toolbar>
            <Table.Root
              layout='fixed'
              minWidth='37rem'
              aria-label={m.title}
              aria-busy={props.isFetching}
            >
              <Table.Header>
                <Table.Column>{m.nameColumn}</Table.Column>
                <Table.Column width='6.5rem'>{m.createdColumn}</Table.Column>
                <Table.Column width='11rem'>{m.scopesColumn}</Table.Column>
                {props.remove ? (
                  <Table.Column
                    align='end'
                    width='3rem'
                  >
                    <VisuallyHidden>{m.actionsColumn}</VisuallyHidden>
                  </Table.Column>
                ) : null}
              </Table.Header>
              <Table.Body
                items={props.isError ? [] : props.agents}
                itemToStringValue={getRowId}
                renderEmptyState={() =>
                  props.isError ? (
                    <EmptyState.Root role='alert'>
                      <EmptyState.Icon glyph={ExclamationCircle} />
                      <EmptyState.Label>{m.error}</EmptyState.Label>
                      <EmptyState.Actions>
                        <Button
                          variant='outline'
                          color='neutral'
                          size='xs'
                          onClick={props.onRetry}
                        >
                          {m.retry}
                        </Button>
                      </EmptyState.Actions>
                    </EmptyState.Root>
                  ) : (
                    <EmptyState.Root role='status'>
                      <EmptyState.Icon glyph={Bolt} />
                      <EmptyState.Label>{query ? fill(m.emptySearch, { query }) : m.empty}</EmptyState.Label>
                    </EmptyState.Root>
                  )
                }
              >
                {agent => (
                  <Table.Row>
                    <Table.Cell>
                      <Entity.Root>
                        <Entity.Media>
                          <Avatar.Root
                            size='fit'
                            aria-hidden
                          >
                            <Avatar.Fallback>
                              <Icon glyph={Bolt} />
                            </Avatar.Fallback>
                          </Avatar.Root>
                        </Entity.Media>
                        <Entity.Content>
                          <Entity.Label>
                            {agent.name}
                            <Badge color='primary'>{m.agentBadge}</Badge>
                          </Entity.Label>
                          <Entity.Description>{agent.id}</Entity.Description>
                        </Entity.Content>
                      </Entity.Root>
                    </Table.Cell>
                    <Table.Cell noWrap>{agent.createdAtLabel}</Table.Cell>
                    <Table.Cell>
                      {agent.scopes.length > 0 ? (
                        <div {...stylex.props(styles.permissionList)}>
                          {agent.scopes.map(scope => (
                            <Badge
                              key={scope}
                              color='neutral'
                            >
                              {scope}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <Text
                          size='xs'
                          color='foreground-secondary'
                        >
                          {m.noScopes}
                        </Text>
                      )}
                    </Table.Cell>
                    {props.remove ? (
                      <Table.Cell align='end'>
                        <ActionMenu
                          triggerRef={props.registerTrigger?.(agent.id)}
                          label={agent.name}
                          actions={[
                            {
                              label: m.remove,
                              color: 'negative',
                              onClick: () => props.remove?.open(agent),
                            },
                          ]}
                        />
                      </Table.Cell>
                    ) : null}
                  </Table.Row>
                )}
              </Table.Body>
            </Table.Root>
            {showPagination ? (
              <Pagination
                page={props.page}
                pageSize={props.pageSize}
                totalItems={props.totalCount}
                disabled={props.isFetching}
                onChange={props.onPageChange}
                label={m.pagination}
                pageSizeLabel={m.pageSize}
                previousPageLabel={m.previousPage}
                nextPageLabel={m.nextPage}
              />
            ) : null}
          </div>
        )}
      </Panel.Body>
      {props.createDialog ? <OrganizationProfileCreateAgentDialog {...props.createDialog} /> : null}
      {props.remove ? (
        <Confirmation
          controller={props.remove}
          title={agent => fill(m.removeTitle, { name: agent.name })}
          description={m.removeDescription}
          actionLabel={m.remove}
          cancelLabel={m.cancel}
          finalFocus={props.finalFocus}
        />
      ) : null}
    </Panel.Root>
  );
}
