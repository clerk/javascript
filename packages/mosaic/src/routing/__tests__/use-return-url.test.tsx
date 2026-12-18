import { act, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OwnerRegistryProvider, useVirtualEntries } from '../owner-registry';
import type { RoutingOptions } from '../router-adapter';
import { RoutingConfigProvider } from '../router-adapter';
import { MosaicRoutingScope } from '../routing-scope';
import type { MosaicLocationOptions } from '../use-mosaic-location';
import { useReturnUrl, useRouter, useRouterScope } from '../use-router';

beforeEach(() => window.history.replaceState(null, '', '/page?q=a+b#top'));
afterEach(() => vi.restoreAllMocks());

const routes = {
  account: 'account',
  security: 'security',
  statement: 'billing/statement/:statementId',
} as const;

const url = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;
const relative = (href: string) => href.slice(window.location.origin.length);

function Scope({ options, children }: { options: MosaicLocationOptions; children: ReactNode }) {
  const { route, scope } = useRouterScope(routes, { ...options, root: 'account' });
  return (
    <MosaicRoutingScope scope={scope}>
      <output data-testid='route'>{route}</output>
      {children}
    </MosaicRoutingScope>
  );
}

function renderReturnUrl(options: MosaicLocationOptions | undefined, routing: RoutingOptions = {}) {
  return renderHook(() => ({ returnUrl: useReturnUrl<typeof routes>(), entries: useVirtualEntries() }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RoutingConfigProvider {...routing}>
        <OwnerRegistryProvider>
          {options ? <Scope options={options}>{children}</Scope> : children}
        </OwnerRegistryProvider>
      </RoutingConfigProvider>
    ),
  });
}

const flush = () =>
  act(async () => {
    await Promise.resolve();
  });

const route = () => screen.getByTestId('route').textContent;

const user: MosaicLocationOptions = { routing: 'virtual', routingKey: 'user' };

describe('useReturnUrl', () => {
  it('puts the route in the hash for a virtual owner, and changes nothing else', () => {
    const { result } = renderReturnUrl(user);

    expect(result.current.returnUrl('security')).toBe(`${window.location.origin}/page?q=a+b#top&user=/security`);
    expect(url()).toBe('/page?q=a+b#top');
    expect(result.current.entries.size).toBe(0);
  });

  it('puts the route of a virtual owner without a key in the default slot of the hash', () => {
    const { result } = renderReturnUrl({ routing: 'virtual' });

    expect(relative(result.current.returnUrl('security'))).toBe('/page?q=a+b#/security?top');
  });

  it.each([
    {
      options: { routing: 'query', routingKey: 'user' },
      at: '/page?q=a+b#top',
      returned: '/page?q=a+b&user=/security#top',
    },
    { options: { routing: 'query' }, at: '/page?q=a+b#top', returned: '/page?q=a+b&route=/security#top' },
    {
      options: { routing: 'hash', routingKey: 'user' },
      at: '/page?q=a+b#top',
      returned: '/page?q=a+b#top&user=/security',
    },
    { options: { routing: 'hash' }, at: '/page?q=a+b#top', returned: '/page?q=a+b#/security?top' },
    { options: { routing: 'path', path: '/user' }, at: '/user?q=a+b#top', returned: '/user/security?q=a+b#top' },
  ] satisfies { options: MosaicLocationOptions; at: string; returned: string }[])(
    'writes the segment into the URL in $options.routing mode without navigating',
    ({ options, at, returned }) => {
      window.history.replaceState(null, '', at);
      const { result } = renderReturnUrl(options);

      expect(relative(result.current.returnUrl('security'))).toBe(returned);
      expect(url()).toBe(at);
    },
  );

  it('replaces a segment the URL already has', () => {
    window.history.replaceState(null, '', '/page?user=/billing/statement/st_1&q=1');
    const { result } = renderReturnUrl({ routing: 'query', routingKey: 'user' });

    expect(relative(result.current.returnUrl('security'))).toBe('/page?user=/security&q=1');
  });

  it('names the default query slot after the provider’s queryParam', () => {
    const { result } = renderReturnUrl({ routing: 'query' }, { queryParam: 'app' });

    expect(relative(result.current.returnUrl('security'))).toBe('/page?q=a+b&app=/security#top');
  });

  it('returns to the page the owner is on, with its params, when no route is named', () => {
    const { result } = renderHook(
      () => ({ returnUrl: useReturnUrl<typeof routes>(), router: useRouter<typeof routes>() }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <OwnerRegistryProvider>
            <Scope options={user}>{children}</Scope>
          </OwnerRegistryProvider>
        ),
      },
    );

    act(() => {
      result.current.router.go('statement', { statementId: 'st_1' });
    });

    expect(relative(result.current.returnUrl())).toBe('/page?q=a+b#top&user=/billing/statement/st_1');
  });

  it('leaves a virtual owner on its root no entry, since it starts there', () => {
    const { result } = renderReturnUrl(user);

    expect(relative(result.current.returnUrl())).toBe('/page?q=a+b#top');
    expect(relative(result.current.returnUrl('account'))).toBe('/page?q=a+b#top');
  });

  it('builds the parts of a route with params', () => {
    const { result } = renderReturnUrl(user);

    expect(relative(result.current.returnUrl('statement', { statementId: 'st 1' }))).toBe(
      '/page?q=a+b#top&user=/billing/statement/st%201',
    );
  });

  it('starts from the page as it is when it is called', () => {
    const { result } = renderReturnUrl(user);
    window.history.replaceState(null, '', '/elsewhere');

    expect(relative(result.current.returnUrl('security'))).toBe('/elsewhere#user=/security');
  });

  it('throws without a browser window', () => {
    const { result } = renderReturnUrl(user);
    vi.stubGlobal('window', undefined);
    try {
      expect(() => result.current.returnUrl('security')).toThrow('needs a browser window');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('returns the page as it is outside a scope', () => {
    const { result } = renderReturnUrl(undefined);

    expect(result.current.returnUrl('security')).toBe(`${window.location.origin}/page?q=a+b#top`);
  });

  it.each(['100%', 'two words', 'a+b', 'a&b', 'a=b', 'a#b', 'a?b', 'åäö', '%2F'])(
    'comes back as the same parts through a virtual owner for %s',
    async statementId => {
      const { result, unmount } = renderReturnUrl(user);
      window.history.replaceState(null, '', relative(result.current.returnUrl('statement', { statementId })));
      unmount();

      const returned = renderReturnUrl(user);
      await flush();

      expect(returned.result.current.entries.get('user')).toEqual(['billing', 'statement', statementId]);
      expect(url()).toBe('/page?q=a+b#top');
    },
  );
});

describe('useReturnUrl with a query to bring back', () => {
  const after = () => new URLSearchParams({ redirect_url: '/after' });

  it('makes it the whole query in path mode, where the return opens a page of the owner’s', () => {
    window.history.replaceState(null, '', '/user?q=a+b&__clerk_ticket=t_1#top');
    const { result } = renderReturnUrl({ routing: 'path', path: '/user' });

    expect(relative(result.current.returnUrl('security', undefined, { query: after() }))).toBe(
      '/user/security?redirect_url=%2Fafter#top',
    );
  });

  it('leaves no query in path mode when there is nothing to bring back', () => {
    window.history.replaceState(null, '', '/user?q=a+b&__clerk_ticket=t_1#top');
    const { result } = renderReturnUrl({ routing: 'path', path: '/user' });

    expect(relative(result.current.returnUrl('security', undefined, { query: new URLSearchParams() }))).toBe(
      '/user/security#top',
    );
  });

  it.each([
    { routing: 'virtual', returned: '/page?q=a+b&redirect_url=%2Fafter#top&user=/security' },
    { routing: 'hash', returned: '/page?q=a+b&redirect_url=%2Fafter#top&user=/security' },
    { routing: 'query', returned: '/page?q=a+b&redirect_url=%2Fafter&user=/security#top' },
  ] as const)(
    'sets it on the host’s query in $routing mode, without the params Clerk put on this page',
    ({ routing, returned }) => {
      window.history.replaceState(
        null,
        '',
        '/page?q=a+b&__clerk_status=verified&redirect_url=%2Fbefore&__clerk_ticket=t_1#top',
      );
      const { result } = renderReturnUrl({ routing, routingKey: 'user' });

      expect(relative(result.current.returnUrl('security', undefined, { query: after() }))).toBe(returned);
    },
  );

  it('sets it on the page’s query outside a scope', () => {
    window.history.replaceState(null, '', '/page?q=a+b&__clerk_status=verified#top');
    const { result } = renderReturnUrl(undefined);

    expect(relative(result.current.returnUrl('security', undefined, { query: after() }))).toBe(
      '/page?q=a+b&redirect_url=%2Fafter#top',
    );
  });

  it('leaves the page’s query as it is when no query is given', () => {
    window.history.replaceState(null, '', '/page?q=a+b&__clerk_status=verified#top');
    const { result } = renderReturnUrl(user);

    expect(relative(result.current.returnUrl('security'))).toBe(
      '/page?q=a+b&__clerk_status=verified#top&user=/security',
    );
  });
});

const BASE_PATH = '/docs';

const nextUsePathname = () => window.location.pathname.slice(BASE_PATH.length) || '/';

const basePathRouting: RoutingOptions = {
  adapter: {
    usePathname: () => BASE_PATH + nextUsePathname(),
    useSearchParams: () => window.location.search,
  },
};

describe('useReturnUrl under a Next.js basePath', () => {
  it('puts a virtual owner’s route in the hash of the page it was called from, and it comes back to its route', async () => {
    window.history.replaceState(null, '', '/docs/settings?q=1#top');
    const { result, unmount } = renderReturnUrl(user, basePathRouting);

    const returned = relative(result.current.returnUrl('security'));
    expect(returned).toBe('/docs/settings?q=1#top&user=/security');
    unmount();

    window.history.replaceState(null, '', returned);
    const loaded = renderReturnUrl(user, basePathRouting);
    await flush();

    expect(loaded.result.current.entries.get('user')).toEqual(['security']);
    expect(route()).toBe('security');
    expect(url()).toBe('/docs/settings?q=1#top');
  });

  it.each([
    { options: { routing: 'query', routingKey: 'user' }, returned: '/docs/settings?q=1&user=/security#top' },
    { options: { routing: 'hash', routingKey: 'user' }, returned: '/docs/settings?q=1#top&user=/security' },
    { options: { routing: 'path', path: '/docs/user' }, returned: '/docs/user/security?q=1#top' },
  ] satisfies { options: MosaicLocationOptions; returned: string }[])(
    'writes the segment in $options.routing mode with the base path kept once, and the URL comes back to its route',
    async ({ options, returned }) => {
      window.history.replaceState(null, '', '/docs/settings?q=1#top');
      const { result, unmount } = renderReturnUrl(options, basePathRouting);

      expect(relative(result.current.returnUrl('security'))).toBe(returned);
      expect(url()).toBe('/docs/settings?q=1#top');
      unmount();

      window.history.replaceState(null, '', returned);
      renderReturnUrl(options, basePathRouting);
      await flush();

      expect(route()).toBe('security');
      expect(url()).toBe(returned);
    },
  );
});

describe('useReturnUrl to the default slot', () => {
  it.each([
    { routing: 'query', returned: '/page?q=a+b&route=/security#top', after: '/page?q=a+b&route=/security#top' },
    { routing: 'hash', returned: '/page?q=a+b#/security?top', after: '/page?q=a+b#/security?top' },
    { routing: 'virtual', returned: '/page?q=a+b#/security?top', after: '/page?q=a+b#top' },
  ] as const)('comes back to its route in $routing mode', async ({ routing, returned, after }) => {
    const { result, unmount } = renderReturnUrl({ routing });

    expect(relative(result.current.returnUrl('security'))).toBe(returned);
    unmount();

    window.history.replaceState(null, '', returned);
    renderReturnUrl({ routing });
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe(after);
  });
});
