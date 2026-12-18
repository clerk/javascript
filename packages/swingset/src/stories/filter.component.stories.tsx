import { Avatar } from '@clerk/mosaic/components/avatar';
import { Badge } from '@clerk/mosaic/components/badge';
import { Button } from '@clerk/mosaic/components/button';
import { Card } from '@clerk/mosaic/components/card';
import { DataList } from '@clerk/mosaic/components/data-list';
import { Dialog } from '@clerk/mosaic/components/dialog';
import { EmptyState } from '@clerk/mosaic/components/empty-state';
import { Entity } from '@clerk/mosaic/components/entity';
import type { FilterCondition, FilterField } from '@clerk/mosaic/components/filter';
import { Filter } from '@clerk/mosaic/components/filter';
import { Table } from '@clerk/mosaic/components/table';
import { Text } from '@clerk/mosaic/components/text';
import { Bolt } from '@clerk/mosaic/icons/glyphs/bolt';
import { Calendar } from '@clerk/mosaic/icons/glyphs/calendar';
import { CheckmarkCircle } from '@clerk/mosaic/icons/glyphs/checkmark-circle';
import { Envelope } from '@clerk/mosaic/icons/glyphs/envelope';
import { Globe } from '@clerk/mosaic/icons/glyphs/globe';
import { MagnifyingGlass } from '@clerk/mosaic/icons/glyphs/magnifying-glass';
import { Numbers } from '@clerk/mosaic/icons/glyphs/numbers';
import { Shield } from '@clerk/mosaic/icons/glyphs/shield';
import { UserCircle } from '@clerk/mosaic/icons/glyphs/user-circle';
import * as React from 'react';

import { useChaosFixture } from '@/components/ChaosProvider';
import { chaosEmail, chaosName, chaosPlace, chaosRows } from '@/lib/chaos';
import type { StoryMeta } from '@/lib/types';

export { default as __source } from './filter.component.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  title: 'Filter',
  status: 'wip',
  layout: 'wide',
  source: 'packages/mosaic/src/components/filter/filter.tsx',
};

type Member = {
  id: string;
  name: string;
  email: string;
  role: string;
  sessions: number;
  joined: string;
  verified: boolean;
};

const members: Member[] = [
  {
    id: 'm1',
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    role: 'admin',
    sessions: 12,
    joined: '2025-01-14',
    verified: true,
  },
  {
    id: 'm2',
    name: 'Grace Hopper',
    email: 'grace@example.com',
    role: 'admin',
    sessions: 4,
    joined: '2025-03-02',
    verified: true,
  },
  {
    id: 'm3',
    name: 'Alan Turing',
    email: 'alan@example.org',
    role: 'member',
    sessions: 7,
    joined: '2025-06-21',
    verified: false,
  },
  {
    id: 'm4',
    name: 'Katherine Johnson',
    email: 'katherine@example.com',
    role: 'member',
    sessions: 1,
    joined: '2025-09-09',
    verified: true,
  },
  {
    id: 'm5',
    name: 'Linus Torvalds',
    email: 'linus@example.org',
    role: 'guest',
    sessions: 0,
    joined: '2026-02-17',
    verified: false,
  },
];

const roleLabels: Record<string, string> = { admin: 'Admin', member: 'Member', guest: 'Guest' };

const fields: FilterField[] = [
  {
    id: 'role',
    label: 'Role',
    type: 'option',
    icon: Shield,
    options: Object.entries(roleLabels).map(([value, label]) => ({ value, label })),
  },
  { id: 'email', label: 'Email', type: 'text', icon: Envelope, placeholder: 'example.com' },
  { id: 'sessions', label: 'Sessions', type: 'number', icon: Numbers, min: 0 },
  { id: 'joined', label: 'Joined', type: 'date', icon: Calendar },
  { id: 'verified', label: 'Verified', type: 'boolean', icon: CheckmarkCircle },
];

function MembersTable({ rows }: { rows: Member[] }) {
  return (
    <Table.Root aria-label='Members'>
      <Table.Header>
        <Table.Column rowHeader>Name</Table.Column>
        <Table.Column>Email</Table.Column>
        <Table.Column>Role</Table.Column>
        <Table.Column align='end'>Sessions</Table.Column>
        <Table.Column>Joined</Table.Column>
      </Table.Header>
      <Table.Body
        items={rows}
        itemToStringValue={member => member.id}
        renderEmptyState={() => (
          <EmptyState.Root role='status'>
            <EmptyState.Icon glyph={MagnifyingGlass} />
            <EmptyState.Label>No matching members</EmptyState.Label>
            <EmptyState.Description>Change or clear the filters to see more members.</EmptyState.Description>
          </EmptyState.Root>
        )}
      >
        {member => (
          <Table.Row>
            <Table.Cell>{member.name}</Table.Cell>
            <Table.Cell>{member.email}</Table.Cell>
            <Table.Cell>
              <Badge color={member.role === 'admin' ? 'positive' : 'neutral'}>{roleLabels[member.role]}</Badge>
            </Table.Cell>
            <Table.Cell>{member.sessions}</Table.Cell>
            <Table.Cell>{member.joined}</Table.Cell>
          </Table.Row>
        )}
      </Table.Body>
    </Table.Root>
  );
}

function chaosMembers(items: Member[]) {
  return chaosRows(items).map((member, index) => ({ ...member, name: chaosName(index), email: chaosEmail(index) }));
}

function useFilteredMembers(filters: FilterCondition[]) {
  const [seed] = React.useState(useChaosFixture(members, chaosMembers));
  return React.useMemo(
    () => seed.filter(member => Filter.matches(filters, { fields, getValue: field => member[field as keyof Member] })),
    [seed, filters],
  );
}

export function Default() {
  const [filters, setFilters] = React.useState<FilterCondition[]>([
    { id: 'initial-role', field: 'role', operator: 'isAnyOf', value: ['admin', 'member'] },
  ]);
  const rows = useFilteredMembers(filters);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', maxWidth: 960 }}>
      <Filter.Root
        fields={fields}
        value={filters}
        onValueChange={setFilters}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Filter.Add />
          <Filter.Bar />
        </div>
      </Filter.Root>
      <MembersTable rows={rows} />
    </div>
  );
}

export function CustomChip() {
  const [filters, setFilters] = React.useState<FilterCondition[]>([
    { id: 'initial-sessions', field: 'sessions', operator: 'greaterThan', value: [3] },
  ]);
  const rows = useFilteredMembers(filters);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', maxWidth: 960 }}>
      <Filter.Root
        fields={fields}
        value={filters}
        onValueChange={setFilters}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Filter.List>
            {() => (
              <Filter.Chip>
                <Filter.ChipField />
                <Filter.ChipValue />
                <Filter.ChipRemove />
              </Filter.Chip>
            )}
          </Filter.List>
          <Filter.Add>Filter</Filter.Add>
        </div>
      </Filter.Root>
      <MembersTable rows={rows} />
    </div>
  );
}

function QuickFilters() {
  const { fields, value, add } = Filter.useFilter();
  const unused = fields.filter(field => !value.some(condition => condition.field === field.id));

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {unused.map(field => (
        <Button
          key={field.id}
          size='sm'
          variant='outline'
          onClick={() => add(field.id)}
        >
          {field.label}
        </Button>
      ))}
    </div>
  );
}

export function UseFilter() {
  const [filters, setFilters] = React.useState<FilterCondition[]>([]);
  const rows = useFilteredMembers(filters);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', maxWidth: 960 }}>
      <Filter.Root
        fields={fields}
        value={filters}
        onValueChange={setFilters}
      >
        <QuickFilters />
        <Filter.Bar />
      </Filter.Root>
      <MembersTable rows={rows} />
    </div>
  );
}

type LogEventType =
  | 'organizationUpdated'
  | 'organizationLogoUpdated'
  | 'memberInvited'
  | 'invitationAccepted'
  | 'invitationRevoked'
  | 'memberAdded'
  | 'memberRoleChanged'
  | 'memberRemoved'
  | 'membershipRequestAccepted'
  | 'domainAdded'
  | 'domainVerified'
  | 'domainEnrollmentModeUpdated'
  | 'paymentMethodAdded'
  | 'subscriptionCanceled'
  | 'signedIn'
  | 'ssoBypassUserAdded';

const logEvents: Record<LogEventType, { label: string; code: string }> = {
  organizationUpdated: { label: 'Organization updated', code: 'organization.updated' },
  organizationLogoUpdated: { label: 'Logo updated', code: 'organization.logo.updated' },
  memberInvited: { label: 'Member invited', code: 'organization_invitation.created' },
  invitationAccepted: { label: 'Invitation accepted', code: 'organization_invitation.accepted' },
  invitationRevoked: { label: 'Invitation revoked', code: 'organization_invitation.revoked' },
  memberAdded: { label: 'Member added', code: 'organization_membership.created' },
  memberRoleChanged: { label: 'Member role changed', code: 'organization_membership.updated' },
  memberRemoved: { label: 'Member removed', code: 'organization_membership.deleted' },
  membershipRequestAccepted: { label: 'Membership request accepted', code: 'organization_membership_request.accepted' },
  domainAdded: { label: 'Domain added', code: 'organization_domain.created' },
  domainVerified: { label: 'Domain verified', code: 'organization_domain.ownership_verified' },
  domainEnrollmentModeUpdated: {
    label: 'Domain enrollment mode updated',
    code: 'organization_domain.enrollment_mode.updated',
  },
  paymentMethodAdded: { label: 'Payment method added', code: 'organization.payment_method.created' },
  subscriptionCanceled: { label: 'Subscription canceled', code: 'organization.subscription_item.canceled' },
  signedIn: { label: 'Signed in', code: 'session.created' },
  ssoBypassUserAdded: { label: 'SSO bypass user added', code: 'sso_bypass_allowlist.user.added' },
};

type LogActor = {
  id: string;
  name: string;
  email: string;
  ipAddress: string;
  location: string;
  device: string;
};

const maria: LogActor = {
  id: 'user_maria',
  name: 'Maria Garcia',
  email: 'maria@acme.com',
  ipAddress: '203.0.113.24',
  location: 'San Francisco, US',
  device: 'Chrome 130 on macOS',
};
const liam: LogActor = {
  id: 'user_liam',
  name: 'Liam Chen',
  email: 'liam@acme.com',
  ipAddress: '198.51.100.7',
  location: 'Toronto, CA',
  device: 'Safari 18 on macOS',
};
const priya: LogActor = {
  id: 'user_priya',
  name: 'Priya Patel',
  email: 'priya@acme.com',
  ipAddress: '2001:db8:85a3::8a2e:370:7334',
  location: 'Bengaluru, IN',
  device: 'Firefox 131 on Windows',
};
const jordan: LogActor = {
  id: 'user_jordan',
  name: 'Jordan Smith',
  email: 'jordan@acme.com',
  ipAddress: '192.0.2.146',
  location: 'London, GB',
  device: 'Edge 130 on Windows',
};
const aisha: LogActor = {
  id: 'user_aisha',
  name: 'Aisha Bello',
  email: 'aisha@acme.com',
  ipAddress: '203.0.113.88',
  location: 'Lagos, NG',
  device: 'Safari 18 on iOS',
};
const tom: LogActor = {
  id: 'user_tom',
  name: 'Tom Becker',
  email: 'tom@acme.com',
  ipAddress: '198.51.100.212',
  location: 'Berlin, DE',
  device: 'Chrome 130 on Linux',
};

const logActors = [maria, liam, priya, jordan, aisha, tom];

const logEventRows: [LogEventType, LogActor, string | null, number][] = [
  ['signedIn', liam, null, 0.4],
  ['memberRoleChanged', maria, 'tom@acme.com → Admin', 2],
  ['memberInvited', jordan, 'sam@acme.com', 5],
  ['invitationAccepted', aisha, null, 9],
  ['domainVerified', maria, 'acme.com', 20],
  ['paymentMethodAdded', priya, 'Visa ending in 4242', 26],
  ['memberInvited', maria, 'aisha@acme.com', 31],
  ['organizationUpdated', maria, 'Name: Acme Inc → Acme', 44],
  ['memberRemoved', jordan, 'chris@acme.com', 52],
  ['invitationRevoked', jordan, 'contractor@example.com', 57],
  ['domainAdded', maria, 'acme.com', 68],
  ['subscriptionCanceled', priya, 'Pro (monthly)', 74],
  ['invitationAccepted', tom, null, 80],
  ['memberInvited', liam, 'tom@acme.com', 83],
  ['memberRoleChanged', maria, 'jordan@acme.com → Admin', 96],
  ['ssoBypassUserAdded', liam, 'priya@acme.com', 110],
  ['organizationLogoUpdated', jordan, null, 129],
  ['membershipRequestAccepted', jordan, 'priya@acme.com', 141],
  ['domainEnrollmentModeUpdated', maria, 'acme.com → Automatic suggestion', 144],
  ['invitationRevoked', maria, 'old-intern@acme.com', 160],
  ['signedIn', liam, null, 175],
  ['invitationAccepted', jordan, null, 190],
  ['memberInvited', maria, 'jordan@acme.com', 192],
  ['memberRoleChanged', maria, 'liam@acme.com → Admin', 214],
  ['paymentMethodAdded', maria, 'Mastercard ending in 8210', 230],
  ['invitationAccepted', liam, null, 260],
  ['memberInvited', maria, 'liam@acme.com', 263],
  ['organizationUpdated', maria, 'Slug: acme-inc → acme', 290],
  ['memberRemoved', maria, 'test-account@acme.com', 320],
  ['memberAdded', maria, null, 340],
];

type Log = {
  id: string;
  type: LogEventType;
  actor: LogActor;
  target: string | null;
  occurredAt: Date;
};

const logsNow = Date.UTC(2026, 9, 21, 18, 30);

function toLogs(actors: LogActor[]): Log[] {
  return logEventRows.map(([type, actor, target, hoursAgo], index) => ({
    id: `log_${String(logEventRows.length - index).padStart(6, '0')}`,
    type,
    actor: actors.find(item => item.id === actor.id) ?? actor,
    target,
    occurredAt: new Date(logsNow - hoursAgo * 60 * 60 * 1000),
  }));
}

function chaosActors(actors: LogActor[]) {
  return actors.map((actor, index) => ({
    ...actor,
    name: chaosName(index),
    email: chaosEmail(index),
    location: chaosPlace(index),
  }));
}

const logTimestamp = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

const toLogFields = (actors: LogActor[]): FilterField[] => [
  {
    id: 'event',
    label: 'Event',
    type: 'option',
    icon: Bolt,
    options: Object.entries(logEvents).map(([value, event]) => ({ value, label: event.label })),
  },
  {
    id: 'member',
    label: 'Member',
    type: 'option',
    icon: UserCircle,
    options: actors.map(actor => ({ value: actor.id, label: actor.name })),
  },
  { id: 'ipAddress', label: 'IP address', type: 'text', icon: Globe, placeholder: '203.0.113' },
  { id: 'occurredAt', label: 'Timestamp', type: 'date', icon: Calendar },
];

function logFieldValue(log: Log, field: string) {
  switch (field) {
    case 'event':
      return log.type;
    case 'member':
      return log.actor.id;
    case 'ipAddress':
      return log.actor.ipAddress;
    case 'occurredAt':
      return log.occurredAt;
    default:
      return undefined;
  }
}

function logMatches(log: Log, filters: FilterCondition[], query: string, logFields: FilterField[]) {
  const event = logEvents[log.type];
  const text = [event.label, event.code, log.actor.name, log.actor.email, log.actor.ipAddress, log.target ?? '']
    .join(' ')
    .toLowerCase();
  return (
    text.includes(query.trim().toLowerCase()) &&
    Filter.matches(filters, { fields: logFields, getValue: field => logFieldValue(log, field) })
  );
}

const logDetails = Dialog.createDialogHandle<Log>();

export function Logs() {
  const [query, setQuery] = React.useState('');
  const [filters, setFilters] = React.useState<FilterCondition[]>([]);
  const [actors] = React.useState(useChaosFixture(logActors, chaosActors));
  const logs = React.useMemo(() => toLogs(actors), [actors]);
  const logFields = React.useMemo(() => toLogFields(actors), [actors]);
  const rows = React.useMemo(
    () => logs.filter(log => logMatches(log, filters, query, logFields)),
    [logs, logFields, filters, query],
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%', maxWidth: 960 }}>
      <Filter.Root
        fields={logFields}
        value={filters}
        onValueChange={setFilters}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Table.Search
            label='Search logs'
            clearLabel='Clear search'
            value={query}
            onValueChange={setQuery}
          />
          <Filter.Add />
          <Filter.Clear />
        </div>
        <Filter.List />
      </Filter.Root>
      <Table.Root
        aria-label='Logs'
        layout='fixed'
        minWidth='44rem'
      >
        <Table.Header>
          <Table.Column rowHeader>Event</Table.Column>
          <Table.Column>Member</Table.Column>
          <Table.Column width='11rem'>IP address</Table.Column>
          <Table.Column width='11rem'>Timestamp</Table.Column>
        </Table.Header>
        <Table.Body
          items={rows}
          itemToStringValue={log => log.id}
          renderEmptyState={() => (
            <EmptyState.Root role='status'>
              <EmptyState.Icon glyph={MagnifyingGlass} />
              <EmptyState.Label>No logs found</EmptyState.Label>
              <EmptyState.Description>Change the search or clear the filters to see more logs.</EmptyState.Description>
            </EmptyState.Root>
          )}
        >
          {log => (
            <Table.Row onClick={() => logDetails.open(log)}>
              <Table.Cell>
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <Text render={<span />}>{logEvents[log.type].label}</Text>
                  <Text
                    render={<span />}
                    size='xs'
                    color='foreground-secondary'
                  >
                    {logEvents[log.type].code}
                  </Text>
                </div>
              </Table.Cell>
              <Table.Cell>
                <Entity.Root>
                  <Entity.Media>
                    <Avatar.Root
                      size='fit'
                      aria-hidden
                    >
                      <Avatar.Fallback />
                    </Avatar.Root>
                  </Entity.Media>
                  <Entity.Content>
                    <Entity.Label>{log.actor.name}</Entity.Label>
                    <Entity.Description>{log.actor.email}</Entity.Description>
                  </Entity.Content>
                </Entity.Root>
              </Table.Cell>
              <Table.Cell>
                <span
                  title={log.actor.ipAddress}
                  style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {log.actor.ipAddress}
                </span>
              </Table.Cell>
              <Table.Cell noWrap>{logTimestamp.format(log.occurredAt)}</Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
      <Dialog.Root handle={logDetails}>
        {({ payload }) =>
          payload === undefined ? null : (
            <Dialog.Popup
              variant='card'
              compactPlacement='center'
            >
              <Card.Root renderBranding={false}>
                <Card.Header>
                  <Card.Title>{logEvents[payload.type].label}</Card.Title>
                  <Card.Description>{payload.id}</Card.Description>
                </Card.Header>
                <Card.Content>
                  <DataList.Root>
                    <DataList.Item>
                      <DataList.Label>Event type</DataList.Label>
                      <DataList.Value>{logEvents[payload.type].code}</DataList.Value>
                    </DataList.Item>
                    <DataList.Item>
                      <DataList.Label>Performed by</DataList.Label>
                      <DataList.Value>
                        {payload.actor.name} ({payload.actor.email})
                      </DataList.Value>
                    </DataList.Item>
                    {payload.target === null ? null : (
                      <DataList.Item>
                        <DataList.Label>Target</DataList.Label>
                        <DataList.Value>{payload.target}</DataList.Value>
                      </DataList.Item>
                    )}
                    <DataList.Item>
                      <DataList.Label>IP address</DataList.Label>
                      <DataList.Value>{payload.actor.ipAddress}</DataList.Value>
                    </DataList.Item>
                    <DataList.Item>
                      <DataList.Label>Location</DataList.Label>
                      <DataList.Value>{payload.actor.location}</DataList.Value>
                    </DataList.Item>
                    <DataList.Item>
                      <DataList.Label>Device</DataList.Label>
                      <DataList.Value>{payload.actor.device}</DataList.Value>
                    </DataList.Item>
                    <DataList.Item>
                      <DataList.Label>Timestamp</DataList.Label>
                      <DataList.Value>{logTimestamp.format(payload.occurredAt)}</DataList.Value>
                    </DataList.Item>
                  </DataList.Root>
                </Card.Content>
                <Card.Footer>
                  <Dialog.Close
                    render={
                      <Button
                        color='neutral'
                        variant='outline'
                      />
                    }
                  >
                    Close
                  </Dialog.Close>
                </Card.Footer>
              </Card.Root>
            </Dialog.Popup>
          )
        }
      </Dialog.Root>
    </div>
  );
}
