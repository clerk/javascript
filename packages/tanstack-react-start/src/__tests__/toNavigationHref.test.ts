import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { describe, expect, it } from 'vitest';

import { toNavigationHref } from '../client/utils';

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
    expect(toNavigationHref('com.example.app:/oauth?code=1', BASE_URL)).toBeUndefined();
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
