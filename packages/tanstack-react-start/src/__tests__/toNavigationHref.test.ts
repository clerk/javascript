import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { describe, expect, it, vi } from 'vitest';

import { createClerkRouterFn, toNavigationHref } from '../client/utils';

const BASE_URL = 'https://example.com';

describe('toNavigationHref', () => {
  it('returns a relative href for same-origin paths', () => {
    expect(toNavigationHref('/sign-in', BASE_URL)).toBe('/sign-in');
    expect(toNavigationHref('/', BASE_URL)).toBe('/');
    expect(toNavigationHref('/auth/sign-in?foo=bar', BASE_URL)).toBe('/auth/sign-in?foo=bar');
    expect(toNavigationHref('https://example.com/sign-in?foo=bar', BASE_URL)).toBe('/sign-in?foo=bar');
  });

  it('keeps the query string and hash exactly as given', () => {
    expect(toNavigationHref('/sign-in?redirect_url=https%3A%2F%2Fexample.com%2Fpath#section', BASE_URL)).toBe(
      '/sign-in?redirect_url=https%3A%2F%2Fexample.com%2Fpath#section',
    );
    expect(toNavigationHref('/complete?flag=1&state=true', BASE_URL)).toBe('/complete?flag=1&state=true');
  });

  it('returns undefined for other origins and custom schemes', () => {
    expect(toNavigationHref('https://other.example.com/sign-in', BASE_URL)).toBeUndefined();
    expect(toNavigationHref('myapp://callback?code=1', BASE_URL)).toBeUndefined();
  });
});

describe('createClerkRouterFn', () => {
  it('navigates same-origin targets with href and the given replace flag', () => {
    const navigate = vi.fn();
    const windowNavigate = vi.fn();

    createClerkRouterFn(() => navigate, false)('/sign-in?flag=1', { windowNavigate });
    createClerkRouterFn(() => navigate, true)('/sign-up', { windowNavigate });

    expect(navigate).toHaveBeenNthCalledWith(1, { href: '/sign-in?flag=1', replace: false });
    expect(navigate).toHaveBeenNthCalledWith(2, { href: '/sign-up', replace: true });
    expect(windowNavigate).not.toHaveBeenCalled();
  });

  it('hands custom-scheme deep links to Clerk window navigation', () => {
    const navigate = vi.fn();
    const windowNavigate = vi.fn();

    createClerkRouterFn(() => navigate, false)('myapp://callback?code=1', { windowNavigate });

    expect(windowNavigate).toHaveBeenCalledWith('myapp://callback?code=1');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not navigate to another origin without Clerk window navigation', () => {
    const navigate = vi.fn();
    const hrefBefore = window.location.href;

    expect(createClerkRouterFn(() => navigate, false)('//evil.example.com/x')).toBeUndefined();

    expect(navigate).not.toHaveBeenCalled();
    expect(window.location.href).toBe(hrefBefore);
  });
});

describe('TanStack Router navigation with toNavigationHref', () => {
  function createTestRouter(basepath?: string) {
    const rootRoute = createRootRoute();
    const routeTree = rootRoute.addChildren([
      createRoute({ getParentRoute: () => rootRoute, path: '/' }),
      createRoute({ getParentRoute: () => rootRoute, path: '/sign-in' }),
    ]);
    return createRouter({
      routeTree,
      basepath,
      history: createMemoryHistory({ initialEntries: [basepath ?? '/'] }),
    });
  }

  it('does not JSON-quote query values with the default search serializer', async () => {
    const router = createTestRouter();
    await router.load();

    await router.navigate({
      href: toNavigationHref(
        '/sign-in?flag=1&enabled=true&redirect_url=https%3A%2F%2Fexample.com%2Fdashboard',
        window.location.origin,
      ),
    });

    expect(router.state.matches.map(match => match.routeId)).toContain('/sign-in');
    expect(router.history.location.search).toBe(
      '?flag=1&enabled=true&redirect_url=https%3A%2F%2Fexample.com%2Fdashboard',
    );
  });

  it('applies the basepath once for paths that already include it', async () => {
    const router = createTestRouter('/app');
    await router.load();

    await router.navigate({ href: toNavigationHref('/app/sign-in?flag=1', window.location.origin) });

    expect(router.state.matches.map(match => match.routeId)).toContain('/sign-in');
    expect(router.history.location.pathname).toBe('/app/sign-in');
    expect(router.history.location.search).toBe('?flag=1');
  });
});
