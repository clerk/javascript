import { logger } from '@clerk/shared/logger';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { OwnerRegistryProvider, useVirtualSegment } from '../../../routing/owner-registry';
import { useProfilePagesController } from '../profile-pages.controller';

const wrapper = ({ children }: { children: ReactNode }) => <OwnerRegistryProvider>{children}</OwnerRegistryProvider>;

describe('useProfilePagesController', () => {
  it('routes nothing and warns about nothing while there are no pages', () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    const { result } = renderHook(
      () => ({
        pages: useProfilePagesController([], { routing: 'virtual', path: '/organization' }),
        segment: useVirtualSegment('/organization'),
      }),
      { wrapper },
    );

    expect(result.current.segment).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('makes the first page the root and gives the others their segments', () => {
    const { result } = renderHook(
      () => ({
        pages: useProfilePagesController(['general', 'apiKeys'], { routing: 'virtual', path: '/organization' }),
        segment: useVirtualSegment('/organization'),
      }),
      { wrapper },
    );
    expect(result.current.pages.activePage).toBe('general');
    expect(result.current.segment).toBeUndefined();
  });

  it('reports no page and leaves the entry alone while the page ids are unknown', () => {
    const initialProps: { pageIds: readonly string[] | undefined } = { pageIds: undefined };
    const { result, rerender } = renderHook(
      ({ pageIds }: { pageIds: readonly string[] | undefined }) => ({
        pages: useProfilePagesController(pageIds, { routing: 'virtual', path: '/organization' }),
        segment: useVirtualSegment('/organization'),
      }),
      {
        initialProps,
        wrapper: ({ children }) => (
          <OwnerRegistryProvider initial={{ '/organization': ['members'] }}>{children}</OwnerRegistryProvider>
        ),
      },
    );
    expect(result.current.pages.activePage).toBeUndefined();
    expect(result.current.segment).toEqual(['members']);

    rerender({ pageIds: ['general', 'members'] });
    expect(result.current.pages.activePage).toBe('members');
    expect(result.current.segment).toEqual(['members']);
  });

  it("canonicalises the root page's own segment to the base", () => {
    const { result } = renderHook(
      () => ({
        pages: useProfilePagesController(['general', 'members'], { routing: 'virtual', path: '/organization' }),
        segment: useVirtualSegment('/organization'),
      }),
      {
        wrapper: ({ children }) => (
          <OwnerRegistryProvider initial={{ '/organization': ['general'] }}>{children}</OwnerRegistryProvider>
        ),
      },
    );
    expect(result.current.pages.activePage).toBe('general');
    expect(result.current.segment).toEqual([]);
  });
});
