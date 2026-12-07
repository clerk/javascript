import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render, type } from '../../../../__tests__/testing';
import { useConfirmController } from '../../../../blocks/confirm';
import { MosaicProvider } from '../../../../mosaic-provider';
import { MembersTableTab } from '../members-table-tab';
import type { MembersTableTabViewProps, OrganizationProfileMember } from '../members-table-tab.types';
import { MembersTableTabView } from '../members-table-tab.view';

function MembersWithRemoval(props: MembersTableTabViewProps) {
  const remove = useConfirmController<OrganizationProfileMember>({ onConfirm: () => Promise.resolve() });
  return (
    <MembersTableTabView
      {...props}
      remove={remove}
    />
  );
}

function propsFor(overrides: Partial<MembersTableTabViewProps> = {}): MembersTableTabViewProps {
  return {
    members: [
      {
        id: 'ada',
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        joinedAtLabel: 'Sep 1, 2026',
        role: 'admin',
        roleLabel: 'Admin',
        isCurrentUser: true,
      },
      {
        id: 'grace',
        name: 'Grace Hopper',
        email: 'grace@example.com',
        joinedAtLabel: 'Sep 2, 2026',
        role: 'member',
        roleLabel: 'Member',
      },
    ],
    roles: [
      { value: 'admin', label: 'Admin' },
      { value: 'member', label: 'Member' },
    ],
    totalCount: 2,
    page: 1,
    pageSize: 10,
    searchValue: '',
    isLoading: false,
    onSearchChange: vi.fn(),
    onPageChange: vi.fn(),
    registerTrigger: () => null,
    ...overrides,
  };
}

async function renderView(overrides: Partial<MembersTableTabViewProps> = {}) {
  const props = propsFor(overrides);
  return {
    props,
    ...(await render(
      <MosaicProvider>
        <MembersTableTabView {...props} />
      </MosaicProvider>,
    )),
  };
}

async function renderTab(overrides: Partial<MembersTableTabViewProps> = {}) {
  const props = propsFor(overrides);
  return {
    props,
    ...(await render(
      <MosaicProvider>
        <MembersTableTab {...props} />
      </MosaicProvider>,
    )),
  };
}

describe('MembersTableTabView', () => {
  it('does not report members as loaded when they fail to load', async () => {
    await renderView({ isError: true, onRetry: vi.fn() });
    expect(query.alert()).toHaveTextContent('Unable to load members');
    expect(query.text.maybe('Members loaded')).toBeNull();
  });

  it('chooses loading, retained rows, and filtered empty results from the supplied state', async () => {
    const { props, rerender } = await renderTab({ members: [], totalCount: 0, isLoading: true });
    expect(query.status()).toHaveTextContent('Loading members');
    await rerender(
      <MosaicProvider>
        <MembersTableTab
          {...props}
          isLoading={false}
        />
      </MosaicProvider>,
    );
    expect(query.text('No members yet')).toBeVisible();
    await rerender(
      <MosaicProvider>
        <MembersTableTab
          {...props}
          isLoading={false}
          searchValue='Nobody'
        />
      </MosaicProvider>,
    );
    expect(within(query.table()).getByRole('status')).toHaveTextContent('No members found');
    await rerender(
      <MosaicProvider>
        <MembersTableTab
          {...propsFor()}
          isFetching
          searchValue='Nobody'
        />
      </MosaicProvider>,
    );
    expect(query.text('Grace Hopper')).toBeVisible();
    expect(query.table()).toHaveAttribute('aria-busy', 'true');
  });
  it('shows roles as text instead of a role picker while members load', async () => {
    await renderTab({
      members: [],
      totalCount: 0,
      isLoading: true,
      onChangeRole: vi.fn(),
      roles: [
        { value: 'org:admin', label: 'Admin' },
        { value: 'org:member', label: 'Member' },
      ],
    });
    expect(screen.queryAllByRole('combobox', { hidden: true })).toHaveLength(0);
  });

  it('forwards table controls and clears selection when changing the result set', async () => {
    const { props } = await renderView({
      totalCount: 25,
      onBulkAction: vi.fn(),
    });
    await click(query.checkbox('Select all members on this page'));
    expect(query.checkbox('Select Ada Lovelace')).not.toBeChecked();
    expect(query.checkbox('Select Grace Hopper')).toBeChecked();
    await type('G', query.searchbox('Search members'));
    expect(props.onSearchChange).toHaveBeenCalledWith('G');
    await click(query.button('Next members page'));
    expect(props.onPageChange).toHaveBeenCalledWith(2);
    expect(query.combobox.maybe(/^Results per page/)).toBeNull();
    expect(query.button.maybe('Joined')).toBeNull();
  });
  it('locks paging while a page loads', async () => {
    await renderView({ totalCount: 25, page: 2, isFetching: true });
    expect(query.button('Previous members page')).toBeDisabled();
    expect(query.button('Next members page')).toBeDisabled();
  });

  it('does not retain hidden selection for protected members within a Shift-click range', async () => {
    const member = propsFor().members[1];
    const members = [
      { ...member, id: 'first', name: 'First' },
      { ...member, id: 'self', name: 'Self', isCurrentUser: true },
      { ...member, id: 'deprovisioned', name: 'Deprovisioned', isDeprovisioned: true },
      { ...member, id: 'last', name: 'Last' },
    ];
    const { props, rerender } = await renderView({ members, totalCount: members.length, onBulkAction: vi.fn() });
    await click(query.checkbox('Select First'));
    await click(query.checkbox('Select Last'), { shiftKey: true });
    expect(query.checkbox('Select First')).toBeChecked();
    expect(query.checkbox('Select Last')).toBeChecked();
    await rerender(
      <MosaicProvider>
        <MembersTableTabView
          {...props}
          members={members.map(item => ({ ...item, isCurrentUser: false, isDeprovisioned: false }))}
        />
      </MosaicProvider>,
    );
    expect(query.checkbox('Select Self')).not.toBeChecked();
    expect(query.checkbox('Select Deprovisioned')).not.toBeChecked();
  });

  it('marks deprovisioned members as inactive', async () => {
    const member = propsFor().members[1];
    await renderView({
      members: [member, { ...member, id: 'gone', name: 'Gone', isDeprovisioned: true }],
      totalCount: 2,
    });
    expect(query.row(/Gone/)).toHaveAttribute('aria-disabled', 'true');
    expect(query.row(/Grace Hopper/)).not.toHaveAttribute('aria-disabled');
  });

  it('routes invite and role changes while withholding protected member actions', async () => {
    const props = propsFor({ onChangeRole: vi.fn(), onInvite: vi.fn() });
    await render(
      <MosaicProvider>
        <MembersWithRemoval {...props} />
      </MosaicProvider>,
    );
    expect(query.button('Manage Grace Hopper')).toBeVisible();
    expect(query.button.maybe('Manage Ada Lovelace')).toBeNull();
    expect(query.combobox(/^Change role for Ada Lovelace/)).toBeDisabled();
    await click(query.button('Invite'));
    expect(props.onInvite).toHaveBeenCalledOnce();
    await click(query.combobox(/^Change role for Grace Hopper/));
    await click(query.option('Admin'));
    expect(props.onChangeRole).toHaveBeenCalledWith('grace', 'admin');
  });
  it('withholds controls when their callbacks are unavailable', async () => {
    await renderView();
    expect(query.checkbox.maybe()).toBeNull();
    expect(query.combobox.maybe()).toBeNull();
    expect(query.button.maybe(/Manage|Invite/)).toBeNull();
  });
});
