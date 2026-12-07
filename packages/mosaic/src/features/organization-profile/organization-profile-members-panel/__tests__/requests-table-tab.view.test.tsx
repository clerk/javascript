import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../../../../__tests__/async';
import { click, query, render } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import { RequestsTableTab } from '../requests-table-tab';
import type { RequestsTableTabViewProps } from '../requests-table-tab.types';
import { RequestsTableTabView } from '../requests-table-tab.view';

function propsFor(overrides: Partial<RequestsTableTabViewProps> = {}): RequestsTableTabViewProps {
  return {
    requests: [{ id: 'request-1', email: 'ada@example.com', name: 'Ada Lovelace', requestedAtLabel: 'Sep 1, 2026' }],
    totalCount: 1,
    page: 1,
    pageSize: 10,
    isLoading: false,
    onPageChange: vi.fn(),
    ...overrides,
  };
}
async function renderView(overrides: Partial<RequestsTableTabViewProps> = {}) {
  const props = propsFor(overrides);
  return {
    props,
    ...(await render(
      <MosaicProvider>
        <RequestsTableTabView {...props} />
      </MosaicProvider>,
    )),
  };
}

async function renderTab(overrides: Partial<RequestsTableTabViewProps> = {}) {
  const props = propsFor(overrides);
  return {
    props,
    ...(await render(
      <MosaicProvider>
        <RequestsTableTab {...props} />
      </MosaicProvider>,
    )),
  };
}

describe('RequestsTableTabView', () => {
  it.each(['Accept', 'Decline'] as const)(
    'holds the row while %s is pending and allows retry after failure',
    async action => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const attempt = deferred<void>();
      const onDecision = vi
        .fn()
        .mockImplementationOnce(() => attempt.promise)
        .mockResolvedValue(undefined);
      const onOtherDecision = vi.fn();
      await renderView({
        onAccept: action === 'Accept' ? onDecision : onOtherDecision,
        onDecline: action === 'Decline' ? onDecision : onOtherDecision,
      });

      await click(screen.getByRole('button', { name: `${action} Ada Lovelace` }));
      await click(query.button('Accept Ada Lovelace'));
      await click(query.button('Decline Ada Lovelace'));
      expect(onDecision).toHaveBeenCalledExactlyOnceWith('request-1');
      expect(onOtherDecision).not.toHaveBeenCalled();

      await act(() => attempt.reject(new Error('Cannot read properties of undefined')));
      await waitFor(() =>
        expect(query.alert()).toHaveTextContent(
          action === 'Accept'
            ? 'Unable to accept this request. Please try again.'
            : 'Unable to decline this request. Please try again.',
        ),
      );
      await click(screen.getByRole('button', { name: `${action} Ada Lovelace` }));
      expect(onDecision).toHaveBeenCalledTimes(2);
      expect(query.alert.maybe()).toBeNull();
    },
  );

  it('locks paging while a page loads', async () => {
    await renderView({ totalCount: 25, page: 2, isFetching: true });
    expect(query.button('Previous requests page')).toBeDisabled();
    expect(query.button('Next requests page')).toBeDisabled();
  });

  it('does not report requests as loaded when they fail to load', async () => {
    await renderView({ isError: true, onRetry: vi.fn() });
    expect(query.alert()).toHaveTextContent('Unable to load requests');
    expect(query.text.maybe('Requests loaded')).toBeNull();
  });

  it('chooses loading, retained rows, an empty list, and the error state from the supplied state', async () => {
    const { props, rerender } = await renderTab({ requests: [], totalCount: 0, isLoading: true });
    expect(query.status()).toHaveTextContent('Loading requests');
    await rerender(
      <MosaicProvider>
        <RequestsTableTab
          {...props}
          isLoading={false}
          isFetching
        />
      </MosaicProvider>,
    );
    expect(query.status()).toHaveTextContent('Loading requests');
    await rerender(
      <MosaicProvider>
        <RequestsTableTab
          {...props}
          isLoading={false}
        />
      </MosaicProvider>,
    );
    expect(within(query.table()).getByRole('status')).toHaveTextContent('No pending requests');
    await rerender(
      <MosaicProvider>
        <RequestsTableTab
          {...propsFor()}
          isFetching
        />
      </MosaicProvider>,
    );
    expect(query.text('ada@example.com')).toBeVisible();
    expect(query.table()).toHaveAttribute('aria-busy', 'true');
    await rerender(
      <MosaicProvider>
        <RequestsTableTab
          {...propsFor()}
          isError
          onRetry={vi.fn()}
        />
      </MosaicProvider>,
    );
    expect(query.text.maybe('ada@example.com')).toBeNull();
    expect(within(query.table()).getByRole('alert')).toHaveTextContent('Unable to load requests');
    expect(query.button.all('Try again')).toHaveLength(1);
  });
  it('forwards paging without search, sorting, or page-size controls', async () => {
    const { props } = await renderView({ totalCount: 21, onBulkAction: vi.fn() });
    await click(query.checkbox('Select ada@example.com'));
    expect(query.checkbox('Select ada@example.com')).toBeChecked();
    await click(query.button('Next requests page'));
    expect(props.onPageChange).toHaveBeenCalledWith(2);
    expect(query.searchbox.maybe()).toBeNull();
    expect(query.combobox.maybe(/^Results per page/)).toBeNull();
    expect(query.button.maybe('Requested')).toBeNull();
  });
  it('holds both request actions while that row has a pending decision', async () => {
    const { props } = await renderView({
      requests: [
        { id: 'request-1', email: 'ada@example.com', requestedAtLabel: 'Sep 1, 2026', pendingAction: 'accept' },
      ],
      onAccept: vi.fn(),
      onDecline: vi.fn(),
    });
    await click(query.button('Accept ada@example.com'));
    await click(query.button('Decline ada@example.com'));
    expect(props.onAccept).not.toHaveBeenCalled();
    expect(props.onDecline).not.toHaveBeenCalled();
  });
  it('offers only the supplied request actions', async () => {
    const { props, rerender } = await renderView({ onAccept: vi.fn(), onDecline: vi.fn() });
    expect(query.button('Accept Ada Lovelace')).toBeVisible();
    expect(query.button('Decline Ada Lovelace')).toBeVisible();
    await rerender(
      <MosaicProvider>
        <RequestsTableTabView
          {...props}
          onAccept={undefined}
        />
      </MosaicProvider>,
    );
    expect(query.button.maybe('Accept Ada Lovelace')).toBeNull();
    expect(query.button('Decline Ada Lovelace')).toBeVisible();
    await rerender(
      <MosaicProvider>
        <RequestsTableTabView
          {...props}
          onAccept={undefined}
          onDecline={undefined}
        />
      </MosaicProvider>,
    );
    expect(query.button.maybe(/Accept|Decline/)).toBeNull();
    expect(query.checkbox.maybe()).toBeNull();
  });

  it('routes invite only when the caller supplies it', async () => {
    const { props, rerender } = await renderView({ onInvite: vi.fn() });
    await click(query.button('Invite'));
    expect(props.onInvite).toHaveBeenCalledOnce();
    await rerender(
      <MosaicProvider>
        <RequestsTableTabView
          {...props}
          onInvite={undefined}
        />
      </MosaicProvider>,
    );
    expect(query.button.maybe('Invite')).toBeNull();
  });
});
