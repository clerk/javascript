import * as stylex from '@stylexjs/stylex';

import { Confirmation } from '../../../blocks/confirmation';
import { ActionMenu } from '../../../components/action-menu';
import { Badge } from '../../../components/badge';
import { Button } from '../../../components/button';
import { EmptyState } from '../../../components/empty-state';
import { Entity } from '../../../components/entity';
import { Icon } from '../../../components/icon';
import { Panel } from '../../../components/panel';
import { Profile } from '../../../components/profile';
import { Section } from '../../../components/section';
import { Table } from '../../../components/table';
import { Tabs } from '../../../components/tabs';
import { Text } from '../../../components/text';
import { Tooltip } from '../../../components/tooltip';
import { VisuallyHidden } from '../../../components/visually-hidden';
import { EnterpriseConnections } from '../../../icons/glyphs/enterprise-connections';
import { InformationCircle } from '../../../icons/glyphs/information-circle';
import { Plus } from '../../../icons/glyphs/plus';
import { fill, useMessages } from '../../../localization';
import { themeProps } from '../../../props';
import { AccessConnectionLogo } from './access-connection-logo';
import { AccessConnectionSetup } from './access-connection-setup';
import { AccessPolicyEditor } from './access-policy-editor';
import type {
  AccessConnectionRow,
  AccessPanelController,
  AccessPanelTab,
  AccessPolicyRow,
} from './organization-profile-access-panel.controller';
import { styles } from './organization-profile-access-panel.styles';
import type { EnterpriseConnectionKind } from './organization-profile-access-panel.types';
import { POLICY_SUB_PAGE } from './organization-profile-access-panel.utils';

export type OrganizationProfileAccessPanelViewProps = AccessPanelController;

const TABS: readonly AccessPanelTab[] = ['policies', 'connections'];

export function OrganizationProfileAccessPanelView(props: OrganizationProfileAccessPanelViewProps) {
  const pages = useMessages('organizationProfile').pages;
  const m = useMessages('organizationProfile').access;
  const { tab, onTabChange, editor, setup, effects, deletePolicy, deleteConnection } = props;
  return (
    <>
      <Profile.SubPage value={null}>
        <Panel.Root render={<div {...themeProps('organization-profile-access-panel')} />}>
          <Panel.Title>{pages.access}</Panel.Title>
          <Tabs.Root
            value={tab}
            onValueChange={value => {
              const next = TABS.find(id => id === value);
              if (next) {
                onTabChange(next);
              }
            }}
          >
            <Tabs.List aria-label={m.tabsLabel}>
              {TABS.map(id => (
                <Tabs.Tab
                  key={id}
                  value={id}
                >
                  {m.tabs[id]}
                </Tabs.Tab>
              ))}
            </Tabs.List>
            <Tabs.Panel value='policies'>
              <PoliciesTab {...props} />
            </Tabs.Panel>
            <Tabs.Panel value='connections'>
              <ConnectionsTab {...props} />
            </Tabs.Panel>
          </Tabs.Root>
        </Panel.Root>
      </Profile.SubPage>
      <Profile.SubPage value={POLICY_SUB_PAGE}>
        <AccessPolicyEditor
          key={editor.session}
          policy={editor.policy}
          data={editor.data}
          effects={editor.effects}
          onSaved={editor.onSaved}
        />
      </Profile.SubPage>
      <AccessConnectionSetup
        key={setup.session}
        open={setup.open}
        kind={setup.kind}
        providers={setup.providers}
        effects={effects}
        onSaved={setup.onSaved}
        onClose={setup.onClose}
      />
      {deletePolicy ? (
        <Confirmation
          controller={deletePolicy}
          title={m.policies.deleteDialog.title}
          description={row => fill(m.policies.deleteDialog.description, { target: row.targetLabel })}
          actionLabel={m.policies.deleteDialog.confirm}
          cancelLabel={m.policies.deleteDialog.cancel}
        />
      ) : null}
      {deleteConnection ? (
        <Confirmation
          controller={deleteConnection}
          title={m.connections.deleteDialog.title}
          description={row => fill(m.connections.deleteDialog.description, { name: row.name })}
          actionLabel={m.connections.deleteDialog.confirm}
          cancelLabel={m.connections.deleteDialog.cancel}
        />
      ) : null}
    </>
  );
}

function HintIcon({ hint }: { hint: string }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={
          <Button
            type='button'
            variant='ghost'
            color='neutral'
            size='xs'
            shape='circle'
            aria-label={hint}
          />
        }
      >
        <Icon glyph={InformationCircle} />
      </Tooltip.Trigger>
      <Tooltip.Popup>{hint}</Tooltip.Popup>
    </Tooltip.Root>
  );
}

function PoliciesTab({
  activePolicies,
  inactivePolicies,
  onAddPolicy,
  ...props
}: OrganizationProfileAccessPanelViewProps) {
  const m = useMessages('organizationProfile').access.policies;
  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Content>
            <Section.Title>{m.title}</Section.Title>
            <Section.Description>{m.description}</Section.Description>
          </Section.Content>
          <Section.Actions>
            <Button onClick={onAddPolicy}>{m.add}</Button>
          </Section.Actions>
        </Section.Header>
        <PoliciesTable
          label={m.activeLabel}
          rows={activePolicies}
          {...props}
        />
      </Section.Group>
      {inactivePolicies.length > 0 ? (
        <Section.Group>
          <Section.Header>
            <Section.Title>{m.inactiveTitle}</Section.Title>
          </Section.Header>
          <PoliciesTable
            label={m.inactiveLabel}
            rows={inactivePolicies}
            {...props}
          />
        </Section.Group>
      ) : null}
    </Section.Root>
  );
}

function PoliciesTable({
  label,
  rows,
  onManagePolicy,
  deletePolicy,
}: Pick<OrganizationProfileAccessPanelViewProps, 'onManagePolicy' | 'deletePolicy'> & {
  label: string;
  rows: AccessPolicyRow[];
}) {
  const access = useMessages('organizationProfile').access;
  const m = access.policies;
  return (
    <Table.Root
      layout='fixed'
      minWidth='35rem'
      aria-label={label}
    >
      <Table.Header>
        <Table.Column>{m.target}</Table.Column>
        <Table.Column>{m.enrollment}</Table.Column>
        <Table.Column>{m.authentication}</Table.Column>
        <Table.Column
          align='end'
          width='4rem'
        >
          <VisuallyHidden>{m.actions}</VisuallyHidden>
        </Table.Column>
      </Table.Header>
      <Table.Body
        items={rows}
        itemToStringValue={row => row.policy.id}
      >
        {row => (
          <Table.Row>
            <Table.Cell>
              <span {...stylex.props(styles.inline)}>
                <Text render={<span />}>{row.targetLabel}</Text>
                {row.target.kind === 'domains' ? null : <HintIcon hint={m.everyoneHint} />}
                {row.policy.status === 'active' ? null : (
                  <Badge>{row.policy.status === 'draft' ? m.draft : m.inactive}</Badge>
                )}
              </span>
            </Table.Cell>
            <Table.Cell>{access.enrollment.modes[row.policy.enrollmentMode].label}</Table.Cell>
            <Table.Cell>
              {row.connections.length === 0 ? (
                <span {...stylex.props(styles.inline)}>
                  <Text render={<span />}>{m.defaultAuthentication}</Text>
                  <HintIcon hint={m.defaultAuthenticationHint} />
                </span>
              ) : (
                <ConnectionSummary row={row} />
              )}
            </Table.Cell>
            <Table.Cell align='end'>
              <ActionMenu
                label={fill(m.manageLabel, { target: row.targetLabel })}
                actions={[
                  { label: m.manage, onClick: () => onManagePolicy(row.policy) },
                  ...(deletePolicy && !row.policy.isDefault
                    ? [{ label: m.delete, color: 'negative' as const, onClick: () => deletePolicy.open(row) }]
                    : []),
                ]}
              />
            </Table.Cell>
          </Table.Row>
        )}
      </Table.Body>
    </Table.Root>
  );
}

function ConnectionSummary({ row }: { row: AccessPolicyRow }) {
  const m = useMessages('organizationProfile').access.policies;
  const [first, ...rest] = row.connections;
  if (!first) {
    return null;
  }
  return (
    <Entity.Root>
      <Entity.Media>
        <AccessConnectionLogo
          name={first.name}
          logoPublicUrl={first.logoPublicUrl}
          size='sm'
        />
      </Entity.Media>
      <Entity.Content>
        <Entity.Label>
          {first.name}
          {rest.length > 0 ? (
            <Text
              render={<span />}
              color='foreground-secondary'
            >
              {fill(m.moreConnections, { count: rest.length })}
            </Text>
          ) : null}
        </Entity.Label>
      </Entity.Content>
    </Entity.Root>
  );
}

function ConnectionsTab({ ssoConnections, directoryConnections, ...props }: OrganizationProfileAccessPanelViewProps) {
  const m = useMessages('organizationProfile').access.connections;
  return (
    <Section.Root>
      <ConnectionsGroup
        kind='sso'
        title={m.ssoTitle}
        label={m.ssoLabel}
        addLabel={m.addSsoLabel}
        empty={m.ssoEmpty}
        rows={ssoConnections}
        {...props}
      />
      <ConnectionsGroup
        kind='directory'
        title={m.directoryTitle}
        label={m.directoryLabel}
        addLabel={m.addDirectoryLabel}
        empty={m.directoryEmpty}
        rows={directoryConnections}
        {...props}
      />
    </Section.Root>
  );
}

function ConnectionsGroup({
  kind,
  title,
  label,
  addLabel,
  empty,
  rows,
  isConnectionActionPending,
  onAddConnection,
  onSetConnectionActive,
  deleteConnection,
}: Pick<
  OrganizationProfileAccessPanelViewProps,
  'isConnectionActionPending' | 'onAddConnection' | 'onSetConnectionActive' | 'deleteConnection'
> & {
  kind: EnterpriseConnectionKind;
  title: string;
  label: string;
  addLabel: string;
  empty: string;
  rows: AccessConnectionRow[];
}) {
  const m = useMessages('organizationProfile').access.connections;
  const hasActions = Boolean(onSetConnectionActive || deleteConnection);
  return (
    <Section.Group>
      <Section.Header>
        <Section.Title>{title}</Section.Title>
        <Section.Actions>
          <Button
            aria-label={addLabel}
            color='neutral'
            size='sm'
            variant='outline'
            onClick={() => onAddConnection(kind)}
          >
            <Icon glyph={Plus} />
            {m.add}
          </Button>
        </Section.Actions>
      </Section.Header>
      <Table.Root
        layout='fixed'
        minWidth='30rem'
        aria-label={label}
      >
        <Table.Header>
          <Table.Column>{m.connection}</Table.Column>
          <Table.Column width='8rem'>{m.status}</Table.Column>
          {hasActions ? (
            <Table.Column
              align='end'
              width='4rem'
            >
              <VisuallyHidden>{m.actions}</VisuallyHidden>
            </Table.Column>
          ) : null}
        </Table.Header>
        <Table.Body
          items={rows}
          itemToStringValue={row => row.id}
          renderEmptyState={() => (
            <EmptyState.Root role='status'>
              <EmptyState.Icon glyph={EnterpriseConnections} />
              <EmptyState.Label>{empty}</EmptyState.Label>
            </EmptyState.Root>
          )}
        >
          {row => (
            <Table.Row>
              <Table.Cell>
                <Entity.Root>
                  <Entity.Media>
                    <AccessConnectionLogo
                      name={row.name}
                      logoPublicUrl={row.logoPublicUrl}
                      size='sm'
                    />
                  </Entity.Media>
                  <Entity.Content>
                    <Entity.Label>{row.name}</Entity.Label>
                    {row.error ? (
                      <Entity.Description>
                        <Text
                          render={<span />}
                          size='xs'
                          color='negative'
                          role='alert'
                        >
                          {row.error}
                        </Text>
                      </Entity.Description>
                    ) : null}
                  </Entity.Content>
                </Entity.Root>
              </Table.Cell>
              <Table.Cell>
                <Badge color={row.active ? 'positive' : 'neutral'}>{row.active ? m.active : m.inactive}</Badge>
              </Table.Cell>
              {hasActions ? (
                <Table.Cell align='end'>
                  <ActionMenu
                    label={fill(m.manageLabel, { name: row.name })}
                    disabled={isConnectionActionPending && !row.isPending}
                    actions={[
                      ...(onSetConnectionActive
                        ? [
                            {
                              label: row.active ? m.deactivate : m.activate,
                              status: row.isPending ? ('pending' as const) : ('idle' as const),
                              onClick: () => onSetConnectionActive(row, !row.active),
                            },
                          ]
                        : []),
                      ...(deleteConnection
                        ? [{ label: m.delete, color: 'negative' as const, onClick: () => deleteConnection.open(row) }]
                        : []),
                    ]}
                  />
                </Table.Cell>
              ) : null}
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
    </Section.Group>
  );
}
