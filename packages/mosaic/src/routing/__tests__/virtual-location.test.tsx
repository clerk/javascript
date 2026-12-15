import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useEffect, useMemo } from 'react';
import { describe, expect, it } from 'vitest';

import { normalizeBase } from '../base-path';
import type { SegmentParts } from '../location';
import { OwnerRegistryProvider, useOwnerRegistry, useVirtualEntries } from '../owner-registry';
import { createVirtualLocation } from '../virtual-location';

describe('normalizeBase', () => {
  it('strips surrounding slashes and collapses the root', () => {
    expect(normalizeBase('/user/')).toBe('/user');
    expect(normalizeBase('user')).toBe('/user');
    expect(normalizeBase('/')).toBe('');
    expect(normalizeBase('')).toBe('');
  });
});

function wrapperWith(initial?: Record<string, SegmentParts>) {
  return ({ children }: { children: ReactNode }) => (
    <OwnerRegistryProvider initial={initial}>{children}</OwnerRegistryProvider>
  );
}

function useLocationAt(basePath: string) {
  const actions = useOwnerRegistry();
  const location = useMemo(() => createVirtualLocation(basePath, actions), [basePath, actions]);
  return { location, parts: location.useSegmentParts(), entries: useVirtualEntries() };
}

describe('createVirtualLocation', () => {
  it('reads its own entry of the store', () => {
    const { result } = renderHook(() => useLocationAt('/user'), {
      wrapper: wrapperWith({ '/user': ['security'], '/organization': ['members'] }),
    });
    expect(result.current.parts).toEqual(['security']);
  });

  it('reads undefined when it has no entry', () => {
    const { result } = renderHook(() => useLocationAt('/user'), { wrapper: wrapperWith() });
    expect(result.current.parts).toBeUndefined();
  });

  it('writes its entry verbatim', () => {
    const { result } = renderHook(() => useLocationAt('/user'), { wrapper: wrapperWith() });

    act(() => {
      result.current.location.write(['billing', 'statement', 'st/1 %']);
    });

    expect(result.current.parts).toEqual(['billing', 'statement', 'st/1 %']);
    expect(result.current.entries.get('/user')).toEqual(['billing', 'statement', 'st/1 %']);
  });

  it('clears its entry', () => {
    const { result } = renderHook(() => useLocationAt('/user'), { wrapper: wrapperWith({ '/user': ['security'] }) });

    act(() => {
      result.current.location.clear();
    });

    expect(result.current.parts).toBeUndefined();
    expect(result.current.entries.has('/user')).toBe(false);
  });

  it('returns the same parts object while its entry is unchanged', () => {
    const { result, rerender } = renderHook(() => useLocationAt('/user'), {
      wrapper: wrapperWith({ '/user': ['security'] }),
    });
    const first = result.current.parts;
    rerender();
    expect(result.current.parts).toBe(first);
  });

  it('keeps owners with different bases apart', () => {
    const { result } = renderHook(() => [useLocationAt('/user'), useLocationAt('/organization')] as const, {
      wrapper: wrapperWith({ '/user': ['security'] }),
    });
    expect(result.current[0].parts).toEqual(['security']);
    expect(result.current[1].parts).toBeUndefined();

    act(() => {
      result.current[1].location.write(['members']);
    });

    expect(result.current[0].parts).toEqual(['security']);
    expect(result.current[1].parts).toEqual(['members']);

    act(() => {
      result.current[0].location.clear();
    });

    expect(result.current[0].parts).toBeUndefined();
    expect(result.current[1].parts).toEqual(['members']);
  });

  describe('ownership', () => {
    function Owner({ base }: { base: string }) {
      const actions = useOwnerRegistry();
      const location = useMemo(() => createVirtualLocation(base, actions), [base, actions]);
      useEffect(() => location.own(), [location]);
      return null;
    }
    function Entries() {
      return <output data-testid='entries'>{JSON.stringify(Object.fromEntries(useVirtualEntries()))}</output>;
    }
    const entries = () => JSON.parse(screen.getByTestId('entries').textContent ?? '{}');
    const seeded = { '/user': ['security'] };

    it('drops an entry when its last owner leaves', () => {
      const view = render(
        <OwnerRegistryProvider initial={seeded}>
          <Owner base='/user' />
          <Entries />
        </OwnerRegistryProvider>,
      );
      expect(entries()).toEqual({ '/user': ['security'] });

      view.rerender(
        <OwnerRegistryProvider initial={seeded}>
          <Entries />
        </OwnerRegistryProvider>,
      );
      expect(entries()).toEqual({});
      view.unmount();
    });

    it('keeps an entry that never had an owner', () => {
      const view = render(
        <OwnerRegistryProvider initial={seeded}>
          <Owner base='/organization' />
          <Entries />
        </OwnerRegistryProvider>,
      );
      view.rerender(
        <OwnerRegistryProvider initial={seeded}>
          <Entries />
        </OwnerRegistryProvider>,
      );
      expect(entries()).toEqual({ '/user': ['security'] });
      view.unmount();
    });

    it('keeps an entry when one owner replaces another in the same commit', () => {
      const view = render(
        <OwnerRegistryProvider initial={seeded}>
          <Owner
            key='first'
            base='/user'
          />
          <Entries />
        </OwnerRegistryProvider>,
      );
      view.rerender(
        <OwnerRegistryProvider initial={seeded}>
          <Owner
            key='second'
            base='/user'
          />
          <Entries />
        </OwnerRegistryProvider>,
      );
      expect(entries()).toEqual({ '/user': ['security'] });
      view.unmount();
    });
  });

  it('treats base spellings alike', () => {
    const { result } = renderHook(() => useLocationAt('user/'), { wrapper: wrapperWith({ '/user': ['security'] }) });
    expect(result.current.parts).toEqual(['security']);
  });

  it('throws without a provider', () => {
    expect(() => renderHook(() => useLocationAt('/user'))).toThrow('<MosaicProvider>');
  });
});
