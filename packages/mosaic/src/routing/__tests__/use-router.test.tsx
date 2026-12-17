import { logger } from '@clerk/shared/logger';
import { act, configure, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import type { SegmentParts } from '../location';
import { OwnerRegistryProvider, useVirtualSegment, useVirtualWrite } from '../owner-registry';
import type { RouteTable } from '../routes';
import { MosaicRoutingScope } from '../routing-scope';
import type { RouterScopeOptions } from '../use-router';
import { useRouter, useRouterScope } from '../use-router';

const routes = {
  account: 'account',
  security: 'security',
  statement: 'billing/statement/:statementId',
} as const;

const userScope: RouterScopeOptions<typeof routes> = { routing: 'virtual', routingKey: 'user', root: 'account' };

function ScopeOf({ options, children }: { options: RouterScopeOptions<typeof routes>; children: ReactNode }) {
  const { scope } = useRouterScope(routes, options);
  return <MosaicRoutingScope scope={scope}>{children}</MosaicRoutingScope>;
}

function wrapperWith(initial?: Record<string, SegmentParts>, scopeOptions?: RouterScopeOptions<typeof routes>) {
  return ({ children }: { children: ReactNode }) => (
    <OwnerRegistryProvider initial={initial}>
      {scopeOptions ? <ScopeOf options={scopeOptions}>{children}</ScopeOf> : children}
    </OwnerRegistryProvider>
  );
}

const useUserSegment = () => useVirtualSegment('user');

describe('useRouterScope', () => {
  it('derives the route from its entry', () => {
    const { result } = renderHook(() => useRouterScope(routes, userScope), {
      wrapper: wrapperWith({ user: ['security'] }),
    });
    expect(result.current.route).toBe('security');
    expect(result.current.params).toEqual({});
  });

  it('re-renders with the new route after go', () => {
    const { result } = renderHook(() => ({ router: useRouterScope(routes, userScope), segment: useUserSegment() }), {
      wrapper: wrapperWith({ user: ['account'] }),
    });

    act(() => {
      result.current.router.go('statement', { statementId: 'st_1' });
    });

    expect(result.current.router.route).toBe('statement');
    expect(result.current.router.params).toEqual({ statementId: 'st_1' });
    expect(result.current.segment).toEqual(['billing', 'statement', 'st_1']);
  });

  it('round-trips any param value', () => {
    const { result } = renderHook(() => useRouterScope(routes, userScope), {
      wrapper: wrapperWith({ user: ['account'] }),
    });

    act(() => {
      result.current.go('statement', { statementId: 'st 1 %2F' });
    });

    expect(result.current.params).toEqual({ statementId: 'st 1 %2F' });
  });

  it('shows the root for an unknown segment at once and replaces the entry with the base', () => {
    const { result } = renderHook(() => ({ router: useRouterScope(routes, userScope), segment: useUserSegment() }), {
      wrapper: wrapperWith({ user: ['nowhere'] }),
    });
    expect(result.current.router.route).toBe('account');
    expect(result.current.segment).toEqual([]);
  });

  it('shows the root for an absent entry without writing', () => {
    const { result } = renderHook(() => ({ router: useRouterScope(routes, userScope), segment: useUserSegment() }), {
      wrapper: wrapperWith(),
    });
    expect(result.current.router.route).toBe('account');
    expect(result.current.segment).toBeUndefined();
  });

  it("canonicalises the root's own segment to the base", () => {
    const { result } = renderHook(() => ({ router: useRouterScope(routes, userScope), segment: useUserSegment() }), {
      wrapper: wrapperWith({ user: ['account'] }),
    });
    expect(result.current.router.route).toBe('account');
    expect(result.current.segment).toEqual([]);

    act(() => {
      result.current.router.go('account');
    });
    expect(result.current.segment).toEqual([]);
  });

  it('follows a write made to its entry by someone else', () => {
    const { result } = renderHook(() => ({ router: useRouterScope(routes, userScope), write: useVirtualWrite() }), {
      wrapper: wrapperWith({ user: ['security'] }),
    });

    act(() => {
      result.current.write('user', ['billing', 'statement', 'st_2']);
    });
    expect(result.current.router.route).toBe('statement');
  });

  it('ignores writes to other entries', () => {
    const { result } = renderHook(() => ({ router: useRouterScope(routes, userScope), write: useVirtualWrite() }), {
      wrapper: wrapperWith({ user: ['security'] }),
    });

    act(() => {
      result.current.write('organization', ['members']);
    });
    expect(result.current.router.route).toBe('security');
  });

  it('lets two owners with different keys coexist', () => {
    const orgRoutes = { general: 'general', members: 'members' } as const;
    const { result } = renderHook(
      () => ({
        user: useRouterScope(routes, userScope),
        org: useRouterScope(orgRoutes, { routing: 'virtual', routingKey: 'organization', root: 'general' }),
      }),
      { wrapper: wrapperWith() },
    );
    expect(result.current.user.route).toBe('account');
    expect(result.current.org.route).toBe('general');

    act(() => {
      result.current.user.go('security');
    });
    act(() => {
      result.current.org.go('members');
    });

    expect(result.current.user.route).toBe('security');
    expect(result.current.org.route).toBe('members');
  });

  it('redirects every time an unknown segment is written, the same one included', () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    const { result } = renderHook(
      () => ({ router: useRouterScope(routes, userScope), segment: useUserSegment(), write: useVirtualWrite() }),
      { wrapper: wrapperWith({ user: ['nowhere'] }) },
    );
    expect(result.current.segment).toEqual([]);

    for (const unknown of ['elsewhere', 'nowhere', 'nowhere']) {
      act(() => {
        result.current.write('user', [unknown]);
      });
      expect(result.current.router.route).toBe('account');
      expect(result.current.segment).toEqual([]);
    }
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('redirects under StrictMode without warning', () => {
    configure({ reactStrictMode: true });
    onTestFinished(() => configure({ reactStrictMode: false }));
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    const { result } = renderHook(() => ({ router: useRouterScope(routes, userScope), segment: useUserSegment() }), {
      wrapper: wrapperWith({ user: ['nowhere'] }),
    });

    expect(result.current.router.route).toBe('account');
    expect(result.current.segment).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('lets two owners of one key agree on the root, and warns that they share it', () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    const orgRoutes = { general: 'general', members: 'members' } as const;
    const { result } = renderHook(
      () => ({
        user: useRouterScope(routes, userScope),
        org: useRouterScope(orgRoutes, { routing: 'virtual', routingKey: 'user', root: 'general' }),
        segment: useUserSegment(),
      }),
      { wrapper: wrapperWith({ user: ['nowhere'] }) },
    );

    expect(result.current.segment).toEqual([]);
    expect(result.current.user.route).toBe('account');
    expect(result.current.org.route).toBe('general');

    act(() => {
      result.current.user.go('security');
    });

    expect(result.current.segment).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/share the route under routingKey "user".*Give one of them a different routingKey\./),
    );
    warn.mockRestore();
  });

  it('warns when two owners without a key share the default slot, whatever their modes', () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    renderHook(
      () => ({
        user: useRouterScope(routes, { routing: 'virtual', root: 'account', name: 'UserProfile' }),
        org: useRouterScope(routes, { routing: 'hash', root: 'account', name: 'OrganizationProfile' }),
      }),
      { wrapper: wrapperWith() },
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('UserProfile and OrganizationProfile on this page share one route'),
    );
    warn.mockRestore();
  });

  it.each([
    { routing: 'virtual', explains: true },
    { routing: 'query', explains: false },
  ] as const)(
    'suggests a key for one of two $routing owners, and explains why virtual routing needs it only there',
    ({ routing, explains }) => {
      const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
      renderHook(
        () => ({
          user: useRouterScope(routes, { routing, root: 'account', name: 'UserProfile' }),
          org: useRouterScope(routes, { routing, root: 'account', name: 'OrganizationProfile' }),
        }),
        { wrapper: wrapperWith() },
      );
      const message = warn.mock.calls.map(([text]) => text).find(text => text.includes('on this page share one'));
      expect(message).toContain("as in <OrganizationProfile routingKey='organization-profile' />");
      expect(message?.includes('This is needed in virtual routing too')).toBe(explains);
      warn.mockRestore();
    },
  );

  it('does not warn about two path-mode owners under different paths, which links tell apart', () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    renderHook(
      () => ({
        signUp: useRouterScope(routes, { routing: 'path', path: '/sign-up', root: 'account' }),
        profile: useRouterScope(routes, { routing: 'path', path: '/user', root: 'account' }),
      }),
      { wrapper: wrapperWith() },
    );
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('share one route'));
    warn.mockRestore();
  });

  it('warns about two path-mode owners when one base is under the other', () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    renderHook(
      () => ({
        outer: useRouterScope(routes, { routing: 'path', path: '/user', root: 'account' }),
        inner: useRouterScope(routes, { routing: 'path', path: '/user/settings', root: 'account' }),
      }),
      { wrapper: wrapperWith() },
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/share one route.*Mount them at paths that are not inside one another\./),
    );
    warn.mockRestore();
  });

  it('reports no route and writes nothing while not ready, then resolves the entry once it is', () => {
    const { result, rerender } = renderHook(
      ({ ready }: { ready: boolean }) => ({
        router: useRouterScope(routes, { ...userScope, ready }),
        segment: useUserSegment(),
      }),
      { initialProps: { ready: false }, wrapper: wrapperWith({ user: ['security'] }) },
    );
    expect(result.current.router.route).toBeUndefined();
    expect(result.current.segment).toEqual(['security']);

    rerender({ ready: true });
    expect(result.current.router.route).toBe('security');
    expect(result.current.segment).toEqual(['security']);
  });

  it('asks notFound where an unknown segment goes', () => {
    const notFound = vi.fn((parts: readonly string[]) => (parts[0] === 'billing' ? ('statement' as const) : undefined));
    const statementRoutes = { account: 'account', security: 'security', statement: 'billing/statement' } as const;
    const { result } = renderHook(
      () => ({
        router: useRouterScope(statementRoutes, { routing: 'virtual', routingKey: 'user', root: 'account', notFound }),
        segment: useUserSegment(),
        write: useVirtualWrite(),
      }),
      { wrapper: wrapperWith({ user: ['billing', 'nowhere'] }) },
    );
    expect(result.current.router.route).toBe('statement');
    expect(result.current.segment).toEqual(['billing', 'statement']);
    expect(notFound).toHaveBeenLastCalledWith(['billing', 'nowhere']);

    act(() => {
      result.current.write('user', ['nowhere']);
    });
    expect(notFound).toHaveBeenLastCalledWith(['nowhere']);
    expect(result.current.router.route).toBe('account');
    expect(result.current.segment).toEqual([]);
  });

  it('shows the root instead of a notFound route that needs params, and warns', () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    const { result } = renderHook(
      () => ({
        router: useRouterScope(routes, { ...userScope, notFound: () => 'statement' }),
        segment: useUserSegment(),
      }),
      { wrapper: wrapperWith({ user: ['nowhere'] }) },
    );
    expect(result.current.router.route).toBe('account');
    expect(result.current.router.params).toEqual({});
    expect(result.current.segment).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      '[Clerk] notFound returned "statement", which needs params, so the root is shown instead.',
    );
    warn.mockRestore();
  });

  it('reports a root whose name is an Object.prototype property', () => {
    const protoRoutes: RouteTable = Object.fromEntries([
      ['__proto__', 'home'],
      ['security', 'security'],
    ]);
    const { result } = renderHook(
      () => ({
        router: useRouterScope(protoRoutes, { routing: 'virtual', routingKey: 'user', root: '__proto__' }),
        segment: useUserSegment(),
      }),
      { wrapper: wrapperWith({ user: ['security'] }) },
    );
    expect(result.current.router.route).toBe('security');

    act(() => {
      result.current.router.go('__proto__');
    });
    expect(result.current.router.route).toBe('__proto__');
    expect(result.current.segment).toEqual([]);
  });

  it('keeps the same result object between unrelated renders', () => {
    const { result, rerender } = renderHook(() => useRouterScope(routes, userScope), {
      wrapper: wrapperWith({ user: ['security'] }),
    });
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  it('keeps the router while an equal table is passed as a new object', () => {
    const { result, rerender } = renderHook(
      ({ table }: { table: RouteTable }) => useRouterScope(table, { ...userScope, root: 'account' }),
      { initialProps: { table: { ...routes } }, wrapper: wrapperWith({ user: ['security'] }) },
    );
    const { go } = result.current;

    rerender({ table: { ...routes } });
    expect(result.current.go).toBe(go);

    rerender({ table: { ...routes, usage: 'usage' } });
    expect(result.current.go).not.toBe(go);
    act(() => {
      result.current.go('usage');
    });
    expect(result.current.route).toBe('usage');
  });

  it('keeps the same scope while the options are unchanged', () => {
    const { result, rerender } = renderHook(() => useRouterScope(routes, { ...userScope }), {
      wrapper: wrapperWith({ user: ['security'] }),
    });
    const { scope } = result.current;
    rerender();
    expect(result.current.scope).toBe(scope);
  });
});

describe('useRouter', () => {
  it('reads the owner’s route and params', () => {
    const { result } = renderHook(() => useRouter<typeof routes>(), {
      wrapper: wrapperWith({ user: ['billing', 'statement', 'st_1'] }, userScope),
    });
    expect(result.current.route).toBe('statement');
    expect(result.current.params).toEqual({ statementId: 'st_1' });
  });

  it('writes the owner’s segment with go and sees the owner’s route change', () => {
    const { result } = renderHook(() => ({ router: useRouter<typeof routes>(), segment: useUserSegment() }), {
      wrapper: wrapperWith({ user: ['security'] }, userScope),
    });

    act(() => {
      result.current.router.go('statement', { statementId: 'st_1' });
    });

    expect(result.current.segment).toEqual(['billing', 'statement', 'st_1']);
    expect(result.current.router.route).toBe('statement');
  });

  it('throws without a scope', () => {
    expect(() => renderHook(() => useRouter(), { wrapper: wrapperWith() })).toThrow('useRouterScope');
  });
});
