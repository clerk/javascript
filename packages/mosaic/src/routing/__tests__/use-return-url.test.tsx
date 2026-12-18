import { logger } from '@clerk/shared/logger';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { query } from '../../__tests__/testing';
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
      <output>{route}</output>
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

const route = () => query.status().textContent;

describe('useReturnUrl', () => {
  it('adds a link for the scope in virtual mode, and changes nothing else', () => {
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/user' });

    expect(result.current.returnUrl('security')).toBe(`${window.location.origin}/page?q=a+b&l.user=security#top`);
    expect(url()).toBe('/page?q=a+b#top');
    expect(result.current.entries.size).toBe(0);
  });

  it.each([
    { routing: 'query', at: '/page?q=a+b#top', returned: '/page?q=a+b&.user=security#top' },
    { routing: 'hash', at: '/page?q=a+b#top', returned: '/page?q=a+b#top=&.user=security' },
    { routing: 'path', at: '/user?q=a+b#top', returned: '/user/security?q=a+b#top' },
  ] as const)('writes the segment into the URL in $routing mode without navigating', ({ routing, at, returned }) => {
    window.history.replaceState(null, '', at);
    const { result } = renderReturnUrl({ routing, path: '/user' });

    expect(relative(result.current.returnUrl('security'))).toBe(returned);
    expect(url()).toBe(at);
  });

  it('replaces a segment the URL already has', () => {
    window.history.replaceState(null, '', '/page?.user=account&q=1');
    const { result } = renderReturnUrl({ routing: 'query', path: '/user' });

    expect(relative(result.current.returnUrl('security'))).toBe('/page?.user=security&q=1');
  });

  it('uses the base of the scope it is under', () => {
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/modal/user' });

    expect(relative(result.current.returnUrl('security'))).toBe('/page?q=a+b&l.modal.user=security#top');
  });

  it('returns to the page the owner is on, with its params, when no route is named', () => {
    const { result } = renderHook(
      () => ({ returnUrl: useReturnUrl<typeof routes>(), router: useRouter<typeof routes>() }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <OwnerRegistryProvider>
            <Scope options={{ routing: 'virtual', path: '/user' }}>{children}</Scope>
          </OwnerRegistryProvider>
        ),
      },
    );

    act(() => {
      result.current.router.go('statement', { statementId: 'st_1' });
    });

    expect(relative(result.current.returnUrl())).toBe('/page?q=a+b&l.user=billing%2Fstatement%2Fst_1#top');
  });

  it('links a virtual owner back to its root when it is on it and no route is named', () => {
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/user' });

    expect(relative(result.current.returnUrl())).toBe('/page?q=a+b&l.user=#top');
  });

  it('builds the parts with the owner’s table, so its root is the base', () => {
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/user' });

    expect(relative(result.current.returnUrl('account'))).toBe('/page?q=a+b&l.user=#top');
  });

  it('names the link the same whatever the provider’s query prefix is', () => {
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/user' }, { keyPrefix: { query: 'app' } });

    expect(relative(result.current.returnUrl('security'))).toBe('/page?q=a+b&l.user=security#top');
  });

  it('links an owner at the root base with the prefix and a dot', () => {
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/' });

    expect(relative(result.current.returnUrl('security'))).toBe('/page?q=a+b&l.=security#top');
  });

  it('names the link with the link prefix the app configures, and the link comes back to its route', async () => {
    const routing: RoutingOptions = { keyPrefix: { link: 'back' } };
    const { result, unmount } = renderReturnUrl({ routing: 'virtual', path: '/user' }, routing);

    const returned = relative(result.current.returnUrl('security'));
    expect(returned).toBe('/page?q=a+b&back.user=security#top');
    unmount();

    window.history.replaceState(null, '', returned);
    renderReturnUrl({ routing: 'virtual', path: '/user' }, routing);
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page?q=a+b#top');
  });

  it('names the link with Clerk’s prefix, and warns, when the link prefix is the query prefix', () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    const { result } = renderReturnUrl(
      { routing: 'virtual', path: '/user' },
      { keyPrefix: { query: 'app', link: 'app' } },
    );

    expect(relative(result.current.returnUrl('security'))).toBe('/page?q=a+b&__clerk_link.user=security#top');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('the same as routing.keyPrefix.query'));
  });

  it.each([
    { routing: 'query', keyPrefix: { query: 'app.q' }, returned: '/page?q=a+b&.user=security#top' },
    { routing: 'hash', keyPrefix: { hash: 'app.h' }, returned: '/page?q=a+b#top=&.user=security' },
  ] as const)(
    'names the $routing param without a prefix that has a dot, and warns',
    ({ routing, keyPrefix, returned }) => {
      const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
      const { result } = renderReturnUrl({ routing, path: '/user' }, { keyPrefix });

      expect(relative(result.current.returnUrl('security'))).toBe(returned);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('which contains a dot'));
    },
  );

  it('builds the parts of a route with params', () => {
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/user' });

    expect(relative(result.current.returnUrl('statement', { statementId: 'st 1' }))).toBe(
      '/page?q=a+b&l.user=billing%2Fstatement%2Fst%25201#top',
    );
  });

  it('starts from the page as it is when it is called', () => {
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/user' });
    window.history.replaceState(null, '', '/elsewhere');

    expect(relative(result.current.returnUrl('security'))).toBe('/elsewhere?l.user=security');
  });

  it('throws without a browser window', () => {
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/user' });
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
      const { result, unmount } = renderReturnUrl({ routing: 'virtual', path: '/user' });
      window.history.replaceState(null, '', relative(result.current.returnUrl('statement', { statementId })));
      unmount();

      const returned = renderReturnUrl({ routing: 'virtual', path: '/user' });
      await act(async () => {
        await Promise.resolve();
      });

      expect(returned.result.current.entries.get('/user')).toEqual(['billing', 'statement', statementId]);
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
    { routing: 'virtual', returned: '/page?q=a+b&redirect_url=%2Fafter&l.user=security#top' },
    { routing: 'hash', returned: '/page?q=a+b&redirect_url=%2Fafter#top=&.user=security' },
    { routing: 'query', returned: '/page?q=a+b&redirect_url=%2Fafter&.user=security#top' },
  ] as const)(
    'sets it on the host’s query in $routing mode, without the params Clerk put on this page',
    ({ routing, returned }) => {
      window.history.replaceState(
        null,
        '',
        '/page?q=a+b&__clerk_status=verified&redirect_url=%2Fbefore&__clerk_ticket=t_1#top',
      );
      const { result } = renderReturnUrl({ routing, path: '/user' });

      expect(relative(result.current.returnUrl('security', undefined, { query: after() }))).toBe(returned);
    },
  );

  it('adds a param the page does not have after the owner’s link', () => {
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/user' });

    expect(relative(result.current.returnUrl('security', undefined, { query: after() }))).toBe(
      '/page?q=a+b&l.user=security&redirect_url=%2Fafter#top',
    );
  });

  it('keeps the owner’s link when it is named with Clerk’s prefix', () => {
    vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    window.history.replaceState(null, '', '/page?__clerk_status=verified');
    const { result } = renderReturnUrl(
      { routing: 'virtual', path: '/user' },
      { keyPrefix: { query: 'app', link: 'app' } },
    );

    expect(relative(result.current.returnUrl('security', undefined, { query: after() }))).toBe(
      '/page?__clerk_link.user=security&redirect_url=%2Fafter',
    );
  });

  it('keeps another component’s segment when the query prefix starts like one of Clerk’s params', () => {
    window.history.replaceState(null, '', '/page?__clerk_q.organization=members&__clerk_status=verified');
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/user' }, { keyPrefix: { query: '__clerk_q' } });

    expect(relative(result.current.returnUrl('security', undefined, { query: after() }))).toBe(
      '/page?__clerk_q.organization=members&l.user=security&redirect_url=%2Fafter',
    );
  });

  it('sets it on the page’s query outside a scope', () => {
    window.history.replaceState(null, '', '/page?q=a+b&__clerk_status=verified#top');
    const { result } = renderReturnUrl(undefined);

    expect(relative(result.current.returnUrl('security', undefined, { query: after() }))).toBe(
      '/page?q=a+b&redirect_url=%2Fafter#top',
    );
  });

  it('leaves the page’s query as it is when no query is given', () => {
    window.history.replaceState(null, '', '/page?q=a+b&__clerk_status=verified#top');
    const { result } = renderReturnUrl({ routing: 'virtual', path: '/user' });

    expect(relative(result.current.returnUrl('security'))).toBe(
      '/page?q=a+b&__clerk_status=verified&l.user=security#top',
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
  it('links a virtual owner on the page it was called from, and the link comes back to its route', async () => {
    window.history.replaceState(null, '', '/docs/settings?q=1#top');
    const { result, unmount } = renderReturnUrl({ routing: 'virtual', path: '/user' }, basePathRouting);

    const returned = relative(result.current.returnUrl('security'));
    expect(returned).toBe('/docs/settings?q=1&l.user=security#top');
    unmount();

    window.history.replaceState(null, '', returned);
    const loaded = renderReturnUrl({ routing: 'virtual', path: '/user' }, basePathRouting);
    await flush();

    expect(loaded.result.current.entries.get('/user')).toEqual(['security']);
    expect(route()).toBe('security');
    expect(url()).toBe('/docs/settings?q=1#top');
  });

  it.each([
    { routing: 'query', path: '/user', returned: '/docs/settings?q=1&.user=security#top' },
    { routing: 'hash', path: '/user', returned: '/docs/settings?q=1#top=&.user=security' },
    { routing: 'path', path: '/docs/user', returned: '/docs/user/security?q=1#top' },
  ] as const)(
    'writes the segment in $routing mode with the base path kept once, and the URL comes back to its route',
    async ({ routing, path, returned }) => {
      window.history.replaceState(null, '', '/docs/settings?q=1#top');
      const { result, unmount } = renderReturnUrl({ routing, path }, basePathRouting);

      expect(relative(result.current.returnUrl('security'))).toBe(returned);
      expect(url()).toBe('/docs/settings?q=1#top');
      unmount();

      window.history.replaceState(null, '', returned);
      renderReturnUrl({ routing, path }, basePathRouting);
      await flush();

      expect(route()).toBe('security');
      expect(url()).toBe(returned);
    },
  );
});

describe('useReturnUrl with a key prefix', () => {
  const prefixed: RoutingOptions = { keyPrefix: { query: 'app', hash: 'h' } };

  it.each([
    { routing: 'query', returned: '/page?q=a+b&app.user=security#top' },
    { routing: 'hash', returned: '/page?q=a+b#top=&h.user=security' },
  ] as const)(
    'names the $routing param with the prefix, and the URL comes back to its route',
    async ({ routing, returned }) => {
      const { result, unmount } = renderReturnUrl({ routing, path: '/user' }, prefixed);

      expect(relative(result.current.returnUrl('security'))).toBe(returned);
      unmount();

      window.history.replaceState(null, '', returned);
      renderReturnUrl({ routing, path: '/user' }, prefixed);
      await flush();

      expect(route()).toBe('security');
      expect(url()).toBe(returned);
    },
  );

  it('links a virtual owner without the prefix, and the link comes back to its route', async () => {
    const { result, unmount } = renderReturnUrl({ routing: 'virtual', path: '/user' }, prefixed);

    const returned = relative(result.current.returnUrl('security'));
    expect(returned).toBe('/page?q=a+b&l.user=security#top');
    unmount();

    window.history.replaceState(null, '', returned);
    const loaded = renderReturnUrl({ routing: 'virtual', path: '/user' }, prefixed);
    await flush();

    expect(loaded.result.current.entries.get('/user')).toEqual(['security']);
    expect(route()).toBe('security');
    expect(url()).toBe('/page?q=a+b#top');
  });
});
