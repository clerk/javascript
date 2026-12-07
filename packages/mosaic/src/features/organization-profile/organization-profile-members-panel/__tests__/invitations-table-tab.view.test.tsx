import { within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../../../__tests__/testing';
import { useConfirmController } from '../../../../blocks/confirm';
import { MosaicProvider } from '../../../../mosaic-provider';
import { InvitationsTableTab } from '../invitations-table-tab';
import type { InvitationsTableTabViewProps, OrganizationProfileInvitation } from '../invitations-table-tab.types';
import { InvitationsTableTabView } from '../invitations-table-tab.view';

function InvitationsWithRevoke(props: InvitationsTableTabViewProps) {
  const revoke = useConfirmController<OrganizationProfileInvitation>({ onConfirm: () => Promise.resolve() });
  return (
    <InvitationsTableTabView
      {...props}
      revoke={revoke}
    />
  );
}

function propsFor(overrides: Partial<InvitationsTableTabViewProps> = {}): InvitationsTableTabViewProps {
  return {
    invitations: [{ id: 'invite-1', email: 'ada@example.com', invitedAtLabel: 'Sep 1, 2026', roleLabel: 'Admin' }],
    totalCount: 1,
    page: 1,
    pageSize: 10,
    isLoading: false,
    onPageChange: vi.fn(),
    registerTrigger: () => null,
    ...overrides,
  };
}
async function renderView(overrides: Partial<InvitationsTableTabViewProps> = {}) {
  const props = propsFor(overrides);
  return {
    props,
    ...(await render(
      <MosaicProvider>
        <InvitationsTableTabView {...props} />
      </MosaicProvider>,
    )),
  };
}

async function renderTab(overrides: Partial<InvitationsTableTabViewProps> = {}) {
  const props = propsFor(overrides);
  return {
    props,
    ...(await render(
      <MosaicProvider>
        <InvitationsTableTab {...props} />
      </MosaicProvider>,
    )),
  };
}

describe('InvitationsTableTabView', () => {
  it('does not report invitations as loaded when they fail to load', async () => {
    await renderView({ isError: true, onRetry: vi.fn() });
    expect(query.alert()).toHaveTextContent('Unable to load invitations');
    expect(query.text.maybe('Invitations loaded')).toBeNull();
  });

  it('chooses loading, retained rows, an empty list, and the error state from the supplied state', async () => {
    const { props, rerender } = await renderTab({ invitations: [], totalCount: 0, isLoading: true });
    expect(query.status()).toHaveTextContent('Loading invitations');
    await rerender(
      <MosaicProvider>
        <InvitationsTableTab
          {...props}
          isLoading={false}
        />
      </MosaicProvider>,
    );
    expect(within(query.table()).getByRole('status')).toHaveTextContent('No pending invitations');
    await rerender(
      <MosaicProvider>
        <InvitationsTableTab
          {...propsFor()}
          isFetching
        />
      </MosaicProvider>,
    );
    expect(query.text('ada@example.com')).toBeVisible();
    expect(query.table()).toHaveAttribute('aria-busy', 'true');
    await rerender(
      <MosaicProvider>
        <InvitationsTableTab
          {...propsFor()}
          isError
          onRetry={vi.fn()}
        />
      </MosaicProvider>,
    );
    expect(query.text.maybe('ada@example.com')).toBeNull();
    expect(within(query.table()).getByRole('alert')).toHaveTextContent('Unable to load invitations');
    expect(query.button.all('Try again')).toHaveLength(1);
  });

  it('locks paging while a page loads', async () => {
    await renderView({ totalCount: 25, page: 2, isFetching: true });
    expect(query.button('Previous invitations page')).toBeDisabled();
    expect(query.button('Next invitations page')).toBeDisabled();
  });

  it('forwards paging without search, sorting, or page-size controls', async () => {
    const { props } = await renderView({ totalCount: 21, onBulkAction: vi.fn() });
    await click(query.checkbox('Select ada@example.com'));
    expect(query.checkbox('Select ada@example.com')).toBeChecked();
    await click(query.button('Next invitations page'));
    expect(props.onPageChange).toHaveBeenCalledWith(2);
    expect(query.searchbox.maybe()).toBeNull();
    expect(query.combobox.maybe(/^Results per page/)).toBeNull();
    expect(query.button.maybe('Invited')).toBeNull();
  });

  it('routes invite and withholds unavailable actions', async () => {
    const props = propsFor({ onInvite: vi.fn() });
    const { rerender } = await render(
      <MosaicProvider>
        <InvitationsWithRevoke {...props} />
      </MosaicProvider>,
    );
    await click(query.button('Invite'));
    expect(props.onInvite).toHaveBeenCalledOnce();
    expect(query.button('Manage ada@example.com')).toBeVisible();
    await rerender(
      <MosaicProvider>
        <InvitationsTableTabView
          {...props}
          onInvite={undefined}
        />
      </MosaicProvider>,
    );
    expect(query.button.maybe(/Manage|Invite/)).toBeNull();
    expect(query.checkbox.maybe()).toBeNull();
  });
});
