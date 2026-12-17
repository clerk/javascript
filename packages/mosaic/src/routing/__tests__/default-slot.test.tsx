import { logger } from '@clerk/shared/logger';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useEffect, useInsertionEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OwnerRegistryProvider } from '../owner-registry';
import { RoutingConfigProvider } from '../router-adapter';
import type { RoutingMode } from '../slot';
import { useRouterScope } from '../use-router';
import { useSearchParams, useUrlReady } from '../use-url';
import { markSettled } from '../window-location';

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  markSettled();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const url = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;
const flush = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
const route = (name: string) => screen.getByTestId(name).textContent;

function Page({ children }: { children: ReactNode }) {
  return (
    <RoutingConfigProvider>
      <OwnerRegistryProvider>{children}</OwnerRegistryProvider>
    </RoutingConfigProvider>
  );
}

interface RoutedProps {
  name: string;
  pages: readonly string[] | undefined;
  routing?: RoutingMode;
  seen?: string[];
}

function Routed({ name, pages, routing = 'virtual', seen }: RoutedProps) {
  const { route: page, go } = useRouterScope(Object.fromEntries((pages ?? []).map(id => [id, id])), {
    routing,
    path: routing === 'path' ? '/user' : undefined,
    name,
    root: pages?.[0] ?? '',
    ready: pages !== undefined,
  });
  useEffect(() => {
    if (page !== undefined && seen?.at(-1) !== page) {
      seen?.push(page);
    }
  });
  return (
    <>
      <output data-testid={name}>{page ?? 'waiting'}</output>
      <button onClick={() => go('security')}>{`${name} to security`}</button>
    </>
  );
}

const user = (
  <Routed
    name='User'
    pages={['account', 'security']}
  />
);

describe('a route in the hash that the component does not have', () => {
  it.each(['virtual', 'query'] as const)(
    'stays, and the component opens on its first page, in %s routing',
    async routing => {
      window.history.replaceState(null, '', '/app#/settings?redirect_url=x');
      render(
        <Page>
          <Routed
            name='User'
            pages={['account', 'security']}
            routing={routing}
          />
        </Page>,
      );
      await flush();

      expect(route('User')).toBe('account');
      expect(url()).toBe('/app#/settings?redirect_url=x');
    },
  );

  it('leaves a home route of the host alone', async () => {
    window.history.replaceState(null, '', '/app#/');
    render(<Page>{user}</Page>);
    await flush();

    expect(url()).toBe('/app#/');
  });

  it('is kept as written when it is not a valid URL path', async () => {
    window.history.replaceState(null, '', '/app#/50%off?email_address=a');
    render(<Page>{user}</Page>);
    await flush();

    expect(url()).toBe('/app#/50%off?email_address=a');
  });

  it('is taken in path routing, where the page is the component’s', async () => {
    window.history.replaceState(null, '', '/user#/unknown?redirect_url=x');
    render(
      <Page>
        <Routed
          name='User'
          pages={['account', 'security']}
          routing='path'
        />
      </Page>,
    );
    await flush();

    expect(route('User')).toBe('account');
    expect(url()).toBe('/user?redirect_url=x');
  });

  it('goes to the component on the page that has it', async () => {
    vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    window.history.replaceState(null, '', '/app#/members');
    render(
      <Page>
        {user}
        <Routed
          name='Organization'
          pages={['general', 'members']}
        />
      </Page>,
    );
    await flush();

    expect(route('User')).toBe('account');
    expect(route('Organization')).toBe('members');
    expect(url()).toBe('/app');
  });
});

describe('a link to the first page of a component', () => {
  it.each(['virtual', 'query'] as const)('brings it back there, with the params, in %s routing', async routing => {
    render(
      <Page>
        <Routed
          name='User'
          pages={['account', 'security']}
          routing={routing}
        />
      </Page>,
    );
    await flush();
    fireEvent.click(screen.getByText('User to security'));
    await flush();
    expect(route('User')).toBe('security');

    await act(async () => {
      window.location.hash = '#/account?redirect_url=x';
      await new Promise(resolve => setTimeout(resolve, 20));
    });

    expect(route('User')).toBe('account');
    expect(window.location.hash).toBe('');
    expect(new URLSearchParams(window.location.search).get('redirect_url')).toBe('x');
  });
});

describe('a link to #/ on a page of a component in path routing', () => {
  it.each([
    { hash: '#/', search: '' },
    { hash: '#/?redirect_url=x', search: '?redirect_url=x' },
  ])('goes to its first page, for $hash', async ({ hash, search }) => {
    window.history.replaceState(null, '', `/user/security${hash}`);
    render(
      <Page>
        <Routed
          name='User'
          pages={['account', 'security']}
          routing='path'
        />
      </Page>,
    );
    await flush();

    expect(route('User')).toBe('account');
    expect(url()).toBe(`/user${search}`);
  });
});

describe('a route in the hash for a component that does not know its pages yet', () => {
  const organization = (pages: readonly string[] | undefined, seen?: string[]) => (
    <Page>
      <Routed
        name='Organization'
        pages={pages}
        seen={seen}
      />
    </Page>
  );

  it('waits for the pages, however long they take, and is the first one shown', async () => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/app#/members?redirect_url=x');
    const seen: string[] = [];
    const view = render(organization(undefined, seen));
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(url()).toBe('/app#/members?redirect_url=x');

    view.rerender(organization(['general', 'members'], seen));
    await act(() => vi.advanceTimersByTimeAsync(10));

    expect(seen).toEqual(['members']);
    expect(url()).toBe('/app?redirect_url=x');
  });

  it('opens as soon as the pages grow to include it, not at some later point', async () => {
    window.history.replaceState(null, '', '/app#/members');
    const view = render(organization(['general']));
    await flush();
    expect(route('Organization')).toBe('general');

    view.rerender(organization(['general', 'members']));
    await flush();

    expect(route('Organization')).toBe('members');
    expect(url()).toBe('/app');
  });

  it('stays when the pages turn out not to include it', async () => {
    window.history.replaceState(null, '', '/app#/members');
    const view = render(organization(undefined));
    await flush();
    view.rerender(organization(['general']));
    await flush();

    expect(route('Organization')).toBe('general');
    expect(url()).toBe('/app#/members');
  });

  it('does not keep another component waiting for good', async () => {
    function Email() {
      return <output data-testid='email'>{useSearchParams().toString()}</output>;
    }
    function Reader() {
      return useUrlReady() ? <Email /> : null;
    }
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/app?a=1#/members?redirect_url=x');
    render(
      <Page>
        <Routed
          name='Organization'
          pages={undefined}
        />
        <Reader />
      </Page>,
    );
    await act(() => vi.advanceTimersByTimeAsync(1100));

    expect(route('email')).toBe('a=1');
  });
});

describe('virtual components without a routingKey', () => {
  const organization = (
    <Routed
      name='Organization'
      pages={['general', 'security']}
    />
  );

  it('do not take over each other’s page when one replaces the other, or find it again later', async () => {
    const view = render(<Page>{user}</Page>);
    await flush();
    fireEvent.click(screen.getByText('User to security'));
    expect(route('User')).toBe('security');

    view.rerender(<Page>{organization}</Page>);
    await flush();
    expect(route('Organization')).toBe('general');

    view.rerender(<Page>{user}</Page>);
    await flush();
    expect(route('User')).toBe('account');
  });

  it('do not move each other side by side, and are still warned about', async () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    render(
      <Page>
        {user}
        {organization}
      </Page>,
    );
    await flush();
    fireEvent.click(screen.getByText('User to security'));

    expect(route('User')).toBe('security');
    expect(route('Organization')).toBe('general');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('User and Organization on this page share a route'));
  });
});

describe('a host router that changes the URL after rendering the page, as Next does', () => {
  function Host({ url: to, children }: { url: string; children: ReactNode }) {
    useInsertionEffect(() => window.history.pushState(null, '', to), [to]);
    return <Page>{children}</Page>;
  }

  it('opens the page a link names without showing the first page before it', async () => {
    const seen: string[] = [];
    const view = render(<Host url='/'>{null}</Host>);
    await flush();
    view.rerender(
      <Host url='/app#/security'>
        <Routed
          name='User'
          pages={['account', 'security']}
          seen={seen}
        />
      </Host>,
    );
    await flush();

    expect(seen).toEqual(['security']);
    expect(url()).toBe('/app');
  });
});

describe('while the host router has not applied the change yet', () => {
  function Keyed({ name }: { name: string }) {
    const { route: page, go } = useRouterScope(
      { index: '', security: 'security' },
      { routing: 'virtual', routingKey: name, name, root: 'index' },
    );
    return (
      <>
        <output data-testid={name}>{page ?? 'waiting'}</output>
        <button onClick={() => go('index')}>{`Close ${name}`}</button>
      </>
    );
  }

  const under = (replace: (to: string) => void, children: ReactNode) => (
    <RoutingConfigProvider adapter={{ replace }}>
      <OwnerRegistryProvider>{children}</OwnerRegistryProvider>
    </RoutingConfigProvider>
  );

  const land = (to: string) =>
    act(async () => {
      window.history.replaceState(null, '', to);
      window.dispatchEvent(new PopStateEvent('popstate'));
      await new Promise(resolve => setTimeout(resolve, 0));
    });

  it('hands a component that mounts later its own route from the same link', async () => {
    window.history.replaceState(null, '', '/app#first=/security&second=/security');
    const replace = vi.fn<(to: string) => void>();
    const view = render(under(replace, <Keyed name='first' />));
    await flush();
    view.rerender(
      under(
        replace,
        <>
          <Keyed name='first' />
          <Keyed name='second' />
        </>,
      ),
    );
    await flush();

    expect(replace.mock.calls).toEqual([['/app#second=/security'], ['/app']]);
    await land('/app');
    expect(route('second')).toBe('security');
  });

  it('takes the same hash on another page as a new link', async () => {
    window.history.replaceState(null, '', '/a#first=/security');
    const replace = vi.fn<(to: string) => void>();
    const view = render(under(replace, <Keyed name='first' />));
    await flush();
    window.history.replaceState(null, '', '/b#first=/security');
    window.dispatchEvent(new PopStateEvent('popstate'));
    view.rerender(under(replace, <Keyed name='first' />));
    await flush();

    expect(replace.mock.calls).toEqual([['/a'], ['/b']]);
  });

  it('does not open a route again when only the query has changed', async () => {
    window.history.replaceState(null, '', '/a#first=/security');
    const replace = vi.fn<(to: string) => void>();
    const view = render(under(replace, <Keyed name='first' />));
    await flush();
    fireEvent.click(screen.getByText('Close first'));
    window.history.replaceState(null, '', '/a?tab=2#first=/security');
    view.rerender(
      under(
        replace,
        <>
          <Keyed name='first' />
          <Keyed name='second' />
        </>,
      ),
    );
    await flush();

    expect(replace.mock.calls).toEqual([['/a'], ['/a?tab=2']]);
    await land('/a?tab=2');
    expect(route('first')).toBe('index');
  });

  it('does not open a route again when an earlier change lands after a later one was asked for', async () => {
    window.history.replaceState(null, '', '/a#first=/security&second=/security');
    const replace = vi.fn<(to: string) => void>();
    const view = render(under(replace, <Keyed name='first' />));
    await flush();
    view.rerender(
      under(
        replace,
        <>
          <Keyed name='first' />
          <Keyed name='second' />
        </>,
      ),
    );
    await flush();
    fireEvent.click(screen.getByText('Close second'));
    await land('/a#second=/security');
    await land('/a');

    expect(route('second')).toBe('index');
  });

  it('keeps a reader of the query waiting when the component that took the link is gone', async () => {
    function Reader() {
      return <output data-testid='Reader'>{useUrlReady() ? 'ready' : 'waiting'}</output>;
    }
    window.history.replaceState(null, '', '/a#/security?redirect_url=x');
    const replace = vi.fn<(to: string) => void>();
    const view = render(
      under(
        replace,
        <>
          {user}
          <Reader />
        </>,
      ),
    );
    await flush();
    view.rerender(under(replace, <Reader />));
    await flush();
    expect(route('Reader')).toBe('waiting');

    await land('/a?redirect_url=x');
    expect(route('Reader')).toBe('ready');
  });
});
