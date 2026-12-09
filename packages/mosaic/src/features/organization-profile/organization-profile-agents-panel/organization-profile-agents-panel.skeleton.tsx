import { inertProps } from '@clerk/shared/inert';
import * as stylex from '@stylexjs/stylex';

import { ActionMenu } from '../../../components/action-menu';
import { Avatar } from '../../../components/avatar';
import { Button } from '../../../components/button';
import { Entity } from '../../../components/entity';
import { Icon } from '../../../components/icon';
import { Skeleton } from '../../../components/skeleton';
import { Table } from '../../../components/table';
import { VisuallyHidden } from '../../../components/visually-hidden';
import { Plus } from '../../../icons/glyphs/plus';
import { useMessages } from '../../../localization';
import { mergeStyleProps, themeProps } from '../../../props';
import { styles } from './organization-profile-agents-panel.styles';

const PLACEHOLDER_AGENTS = [
  {
    id: 'agent_placeholder_1',
    name: 'Support Bot',
    identifier: 'support-bot-a1b2c3@agents.example.com',
    createdAtLabel: 'Dec 9, 2026',
    roleLabel: 'Member',
  },
  {
    id: 'agent_placeholder_2',
    name: 'Deploy Assistant',
    identifier: 'deploy-assistant-d4e5f6@agents.example.com',
    createdAtLabel: 'Dec 9, 2026',
    roleLabel: 'Admin',
  },
];

export function AgentsTableSkeleton({ hasCreate, hasRemove }: { hasCreate: boolean; hasRemove: boolean }) {
  const m = useMessages('organizationProfile').agents;
  return (
    <div {...mergeStyleProps(themeProps('agents-table-tab'), stylex.props(styles.root))}>
      <VisuallyHidden role='status'>{m.loading}</VisuallyHidden>
      <Table.Toolbar>
        <Table.Search
          label={m.search}
          clearLabel={m.clearSearch}
          value=''
          onValueChange={() => undefined}
          disabled
        />
        {hasCreate ? (
          <Button disabled>
            <Icon glyph={Plus} />
            {m.createButton}
          </Button>
        ) : null}
      </Table.Toolbar>
      <Table.Root
        layout='fixed'
        minWidth='37rem'
        aria-label={m.title}
        aria-busy
      >
        <Table.Header>
          <Table.Column>{m.nameColumn}</Table.Column>
          <Table.Column width='6.5rem'>{m.createdColumn}</Table.Column>
          <Table.Column width='11rem'>{m.scopesColumn}</Table.Column>
          {hasRemove ? (
            <Table.Column
              align='end'
              width='3rem'
            >
              <VisuallyHidden>{m.actionsColumn}</VisuallyHidden>
            </Table.Column>
          ) : null}
        </Table.Header>
        <Table.Body
          aria-hidden
          {...inertProps(true)}
          items={PLACEHOLDER_AGENTS}
          itemToStringValue={agent => agent.id}
        >
          {agent => (
            <Table.Row disabled>
              <Table.Cell>
                <Entity.Root>
                  <Skeleton
                    show
                    shape='pill'
                  >
                    <Entity.Media>
                      <Avatar.Root
                        size='fit'
                        aria-hidden
                      >
                        <Avatar.Fallback />
                      </Avatar.Root>
                    </Entity.Media>
                  </Skeleton>
                  <Entity.Content>
                    <Entity.Label>
                      <Skeleton show>{agent.name}</Skeleton>
                    </Entity.Label>
                    <Entity.Description>
                      <Skeleton show>{agent.identifier}</Skeleton>
                    </Entity.Description>
                  </Entity.Content>
                </Entity.Root>
              </Table.Cell>
              <Table.Cell noWrap>
                <Skeleton show>{agent.createdAtLabel}</Skeleton>
              </Table.Cell>
              <Table.Cell>
                <Skeleton show>{agent.roleLabel}</Skeleton>
              </Table.Cell>
              {hasRemove ? (
                <Table.Cell align='end'>
                  <Skeleton
                    show
                    visible={false}
                  >
                    <ActionMenu
                      label={agent.name}
                      disabled
                      actions={[{ label: m.remove, color: 'negative', onClick: () => undefined }]}
                    />
                  </Skeleton>
                </Table.Cell>
              ) : null}
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
    </div>
  );
}
