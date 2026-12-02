import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { __internal_useOrganizationOAuthTrustedIssuers } from '../useOrganizationOAuthTrustedIssuers';
import { createMockClerk, createMockQueryClient } from './mocks/clerk';
import { wrapper } from './wrapper';

const issuer = (id: string) => ({ id, issuer: `https://${id}.okta.com` });

const getSpy = vi.fn(() => Promise.resolve({ data: [issuer('oti_1')], total_count: 1 }));
const createSpy = vi.fn(() => Promise.resolve(issuer('oti_2')));
const updateSpy = vi.fn(() => Promise.resolve(issuer('oti_1')));
const deleteSpy = vi.fn(() => Promise.resolve({ id: 'oti_1', deleted: true }));

const defaultQueryClient = createMockQueryClient();

const mockClerk = createMockClerk({
  queryClient: defaultQueryClient,
  __internal_lastEmittedResources: {
    user: null,
    session: null,
    organization: {
      id: 'org_1',
      oauthTrustedIssuers: {
        getIssuers: getSpy,
        createIssuer: createSpy,
        updateIssuer: updateSpy,
        deleteIssuer: deleteSpy,
      },
    },
    client: null,
  },
});

vi.mock('../../contexts', () => ({
  useAssertWrappedByClerkProvider: () => {},
  useClerkInstanceContext: () => mockClerk,
  useInitialStateContext: () => undefined,
}));

const renderIssuers = (params?: Parameters<typeof __internal_useOrganizationOAuthTrustedIssuers>[0]) =>
  renderHook(() => __internal_useOrganizationOAuthTrustedIssuers(params), { wrapper });

describe('useOrganizationOAuthTrustedIssuers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    defaultQueryClient.client.clear();
    mockClerk.loaded = true;
  });

  it('lists the trusted issuers of the active organization', async () => {
    const { result } = renderIssuers();

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(getSpy).toHaveBeenCalledTimes(1);
    expect(result.current.data).toEqual([issuer('oti_1')]);
    expect(result.current.error).toBeNull();
  });

  it('stays dormant when disabled', () => {
    const { result } = renderIssuers({ enabled: false });

    expect(getSpy).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();
  });

  it('creates an issuer and refetches the list', async () => {
    const { result } = renderIssuers();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const created = await result.current.createIssuer({ issuer: 'https://oti_2.okta.com' });

    expect(createSpy).toHaveBeenCalledWith({ issuer: 'https://oti_2.okta.com' });
    expect(created).toEqual(issuer('oti_2'));
    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(2));
  });

  it('updates an issuer and refetches the list', async () => {
    const { result } = renderIssuers();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await result.current.updateIssuer('oti_1', { allowedClientIds: [] });

    expect(updateSpy).toHaveBeenCalledWith('oti_1', { allowedClientIds: [] });
    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(2));
  });

  it('deletes an issuer and refetches the list', async () => {
    const { result } = renderIssuers();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    const deleted = await result.current.deleteIssuer('oti_1');

    expect(deleteSpy).toHaveBeenCalledWith('oti_1');
    expect(deleted).toEqual({ id: 'oti_1', deleted: true });
    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(2));
  });
});
