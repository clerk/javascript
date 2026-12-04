import { Badge } from '@clerk/mosaic/components/badge';
import type { FilterCondition, FilterField } from '@clerk/mosaic/components/filter';
import { Filter } from '@clerk/mosaic/components/filter';
import { Table } from '@clerk/mosaic/components/table';
import { Calendar } from '@clerk/mosaic/icons/glyphs/calendar';
import { CheckmarkCircle } from '@clerk/mosaic/icons/glyphs/checkmark-circle';
import { Envelope } from '@clerk/mosaic/icons/glyphs/envelope';
import { Numbers } from '@clerk/mosaic/icons/glyphs/numbers';
import { Shield } from '@clerk/mosaic/icons/glyphs/shield';
import * as React from 'react';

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
        renderEmptyState={() => 'No members match these filters.'}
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

function useFilteredMembers(filters: FilterCondition[]) {
  return React.useMemo(
    () =>
      members.filter(member => Filter.matches(filters, { fields, getValue: field => member[field as keyof Member] })),
    [filters],
  );
}

export function Default() {
  const [filters, setFilters] = React.useState<FilterCondition[]>([
    { id: 'initial-role', field: 'role', operator: 'isAnyOf', value: ['admin', 'member'] },
  ]);
  const rows = useFilteredMembers(filters);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
