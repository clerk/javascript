import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { __createClerkTestQueryClient } from '../../query/clerk-query-client';
import { useOrganizationSSOConnections } from '../useOrganizationSSOConnections';

const { getOrganization } = vi.hoisted(() => ({ getOrganization: vi.fn() }));

vi.mock('../../contexts', () => ({
  useAssertWrappedByClerkProvider: () => {},
  useClerkInstanceContext: () => ({ loaded: true }),
}));
vi.mock('../base/useOrganizationBase', () => ({ useOrganizationBase: getOrganization }));
vi.mock('../base/useUserBase', () => ({ useUserBase: () => ({ id: 'user_1' }) }));

describe('useOrganizationSSOConnections', () => {
  beforeEach(() => {
    __createClerkTestQueryClient();
    getOrganization.mockReset();
  });

  it('fetches paginated SSO connections and scopes cache per organization', async () => {
    const getFirst = vi.fn().mockResolvedValue({ data: [{ id: 'ent_first' }], total_count: 1 });
    getOrganization.mockReturnValue({
      id: 'org_first',
      getSSOConnections: getFirst,
    });

    const { result, rerender } = renderHook(() =>
      useOrganizationSSOConnections({ pageSize: 5, keepPreviousData: true }),
    );
    await waitFor(() => expect(result.current.data).toEqual([{ id: 'ent_first' }]));
    expect(getFirst).toHaveBeenCalledWith({ initialPage: 1, pageSize: 5 });

    const getSecond = vi.fn().mockResolvedValue({ data: [{ id: 'ent_second' }], total_count: 1 });
    getOrganization.mockReturnValue({
      id: 'org_second',
      getSSOConnections: getSecond,
    });
    rerender();
    expect(result.current.data).toEqual([]);
    await waitFor(() => expect(result.current.data).toEqual([{ id: 'ent_second' }]));
  });

  it('stays disabled when the runtime lacks getSSOConnections', () => {
    getOrganization.mockReturnValue({ id: 'org_legacy' });

    const { result } = renderHook(() => useOrganizationSSOConnections());
    expect(result.current.isFetching).toBe(false);
    expect(result.current.data).toEqual([]);
  });
});
