import { logger } from '@clerk/shared/logger';
import { act, cleanup, configure, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useEffect, useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { click, query, render } from '../../__tests__/testing';
import { defineModalSurface } from '../../modals/define-modal-surface';
import { ModalHost } from '../../modals/modal-host';
import { OwnerRegistryProvider } from '../owner-registry';
import type { RoutingOptions } from '../router-adapter';
import { RoutingConfigProvider } from '../router-adapter';
import type { RoutingMode } from '../use-mosaic-location';
import { useRouterScope } from '../use-router';
import { markSettled } from '../window-location';

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  markSettled();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const url = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;

const flush = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

const routes = { index: '', security: 'security' } as const;

function Owner({ routing, path = '/user' }: { routing: RoutingMode; path?: string }) {
  const { route, go } = useRouterScope(routes, { routing, path, root: 'index' });
  return (
    <>
      <output data-testid={`route ${path}`}>{route}</output>
      <button onClick={() => go('index')}>Go to index {path}</button>
    </>
  );
}

const route = (path = '/user') => screen.getByTestId(`route ${path}`).textContent;

const linkedModal = defineModalSurface({
  id: 'linked',
  variant: 'card',
  load: () => Promise.resolve({ default: () => <h2>Linked modal</h2> }),
});

function Page({ routing = {}, children }: { routing?: RoutingOptions; children: ReactNode }) {
  return (
    <RoutingConfigProvider {...routing}>
      <OwnerRegistryProvider>{children}</OwnerRegistryProvider>
    </RoutingConfigProvider>
  );
}

describe('a link in the query string', () => {
  it('is removed as the page loads, before any component owns its base', async () => {
    window.history.replaceState(null, '', '/page?__clerk_link.user=security&a=1');
    await render(
      <Page>
        <p>Page</p>
      </Page>,
    );
    await flush();

    expect(url()).toBe('/page?a=1');
  });

  it('is followed when its owner mounts later on the same page', async () => {
    window.history.replaceState(null, '', '/page?__clerk_link.user=security');
    const view = await render(
      <Page>
        <p>Page</p>
      </Page>,
    );
    await flush();
    await view.rerender(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page');
  });

  it('keeps waiting while an owner of another base mounts first', async () => {
    window.history.replaceState(null, '', '/page?__clerk_link.user=security');
    const view = await render(
      <Page>
        <Owner
          routing='virtual'
          path='/organization'
        />
      </Page>,
    );
    await flush();
    await view.rerender(
      <Page>
        <Owner
          routing='virtual'
          path='/organization'
        />
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(route('/organization')).toBe('index');
  });

  it('is followed by an owner at the root base', async () => {
    window.history.replaceState(null, '', '/page?__clerk_link.=security');
    await render(
      <Page>
        <Owner
          routing='virtual'
          path='/'
        />
      </Page>,
    );
    await flush();

    expect(route('/')).toBe('security');
    expect(url()).toBe('/page');
  });

  it('is dropped when the adapter moves to another page before its owner mounts', async () => {
    window.history.replaceState(null, '', '/page?__clerk_link.user=security');
    const host = { pathname: '/page' };
    const listeners = new Set<() => void>();
    const adapter = {
      usePathname: () =>
        useSyncExternalStore(
          listener => {
            listeners.add(listener);
            return () => listeners.delete(listener);
          },
          () => host.pathname,
        ),
    };
    const view = await render(
      <Page routing={{ adapter }}>
        <p>Page</p>
      </Page>,
    );
    await flush();
    act(() => {
      host.pathname = '/other';
      listeners.forEach(listener => listener());
    });
    await flush();
    await view.rerender(
      <Page routing={{ adapter }}>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('index');
  });

  it('is dropped when the page changes before its owner mounts', async () => {
    window.history.replaceState(null, '', '/page?__clerk_link.user=security');
    const view = await render(
      <Page>
        <p>Page</p>
      </Page>,
    );
    await flush();
    act(() => {
      window.history.pushState(null, '', '/other');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();
    await view.rerender(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('index');
  });

  it.each([
    { routing: 'query', at: '/page?__clerk_link.user=security&a=1', after: '/page?a=1&.user=security' },
    { routing: 'path', at: '/user?a=1&__clerk_link.user=security#x=1', after: '/user/security?a=1#x=1' },
    { routing: 'hash', at: '/page?a=1&__clerk_link.user=security#x=1', after: '/page?a=1#x=1&.user=security' },
  ] satisfies { routing: RoutingMode; at: string; after: string }[])(
    'is removed and applied in one write through the adapter in $routing mode',
    async ({ routing, at, after }) => {
      window.history.replaceState(null, '', at);
      const replace = vi.fn((next: string) => {
        window.history.replaceState(null, '', next);
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      await render(
        <Page routing={{ adapter: { replace } }}>
          <Owner routing={routing} />
        </Page>,
      );
      await flush();

      expect(replace).toHaveBeenCalledTimes(1);
      expect(replace).toHaveBeenCalledWith(after);
      expect(route()).toBe('security');
    },
  );

  it.each([
    { routing: 'query', at: '/page?__clerk_link.user=security&a=1', after: '/page?a=1&app.user=security' },
    { routing: 'hash', at: '/page?a=1&__clerk_link.user=security#x=1', after: '/page?a=1#x=1&h.user=security' },
  ] satisfies { routing: RoutingMode; at: string; after: string }[])(
    'is applied to the prefixed param of a $routing-mode owner',
    async ({ routing, at, after }) => {
      window.history.replaceState(null, '', at);
      await render(
        <Page routing={{ keyPrefix: { query: 'app', hash: 'h' } }}>
          <Owner routing={routing} />
        </Page>,
      );
      await flush();

      expect(url()).toBe(after);
      expect(route()).toBe('security');
    },
  );

  it('keeps a link waiting for another component when a path-mode link moves the page', async () => {
    window.history.replaceState(null, '', '/user?__clerk_link.user=security&__clerk_link.organization=security');
    const view = await render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();
    expect(url()).toBe('/user/security');

    await view.rerender(
      <Page>
        <Owner routing='path' />
        <Owner
          routing='virtual'
          path='/organization'
        />
      </Page>,
    );
    await flush();
    expect(route('/organization')).toBe('security');
  });

  it('keeps a link waiting for another component while a path-mode link is still landing', async () => {
    window.history.replaceState(null, '', '/user?__clerk_link.user=security&__clerk_link.organization=security');
    const host = { pathname: '/user', search: window.location.search.slice(1) };
    const listeners = new Set<() => void>();
    const subscribe = (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    };
    const landing: string[] = [];
    const adapter = {
      usePathname: () => useSyncExternalStore(subscribe, () => host.pathname),
      useSearchParams: () => useSyncExternalStore(subscribe, () => host.search),
      replace: (next: string) => landing.push(next),
    };
    const view = await render(
      <Page routing={{ adapter }}>
        <Owner routing='path' />
      </Page>,
    );
    await flush();
    expect(landing).toEqual(['/user/security']);

    await view.rerender(
      <Page routing={{ adapter }}>
        <Owner routing='path' />
        <Owner
          routing='virtual'
          path='/organization'
        />
      </Page>,
    );
    await flush();
    act(() => {
      window.history.replaceState(null, '', '/user/security');
      host.pathname = '/user/security';
      host.search = '';
      listeners.forEach(listener => listener());
    });
    await flush();

    expect(route()).toBe('security');
    expect(route('/organization')).toBe('security');
  });

  it('is removed once in StrictMode', async () => {
    configure({ reactStrictMode: true });
    onTestFinished(() => configure({ reactStrictMode: false }));
    window.history.replaceState(null, '', '/page?__clerk_link.user=security&a=1');
    const replaceState = vi.spyOn(window.history, 'replaceState');
    await render(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page?a=1');
    expect(replaceState).toHaveBeenCalledTimes(1);
  });

  it('writes no history state when it is removed', async () => {
    window.history.replaceState({ __NA: true, router: 'state' }, '', '/page?__clerk_link.user=security');
    await render(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(url()).toBe('/page');
    expect(window.history.state).toBeNull();
  });

  it('is removed through a history patch that a parent installs while mounting', async () => {
    window.history.replaceState(null, '', '/page?__clerk_link.user=security');
    const patched = vi.fn();
    function PatchesHistoryOnMount({ children }: { children: ReactNode }) {
      useEffect(() => {
        const original = window.history.replaceState.bind(window.history);
        window.history.replaceState = (state, unused, next) => {
          patched(String(next));
          original(state, unused, next);
        };
        return () => {
          window.history.replaceState = original;
        };
      }, []);
      return children;
    }

    await render(
      <PatchesHistoryOnMount>
        <Page>
          <Owner routing='virtual' />
        </Page>
      </PatchesHistoryOnMount>,
    );
    await flush();

    expect(patched).toHaveBeenCalledTimes(1);
    expect(url()).toBe('/page');
  });

  it('follows the last of repeated pairs and removes them all', async () => {
    window.history.replaceState(null, '', '/page?__clerk_link.user=index&__clerk_link.user=security&a=1');
    await render(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page?a=1');
  });

  it.each([
    { name: 'the app’s link prefix', routing: {}, link: 'l.user' },
    { name: 'a link prefix the app configures', routing: { keyPrefix: { link: 'back' } }, link: 'back.user' },
  ] satisfies { name: string; routing: RoutingOptions; link: string }[])(
    'is read under $name as well as Clerk’s',
    async ({ routing, link }) => {
      window.history.replaceState(null, '', `/page?${link}=security&a=1`);
      await render(
        <Page routing={routing}>
          <Owner routing='virtual' />
        </Page>,
      );
      await flush();

      expect(route()).toBe('security');
      expect(url()).toBe('/page?a=1');
    },
  );

  it('follows the later of two links to one base under different prefixes and removes both', async () => {
    window.history.replaceState(null, '', '/page?__clerk_link.user=security&a=1&l.user=');
    await render(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('index');
    expect(url()).toBe('/page?a=1');
  });

  it('leaves a param named only by the link prefix to the host', async () => {
    window.history.replaceState(null, '', '/page?l=security');
    await render(
      <Page>
        <Owner
          routing='virtual'
          path='/'
        />
      </Page>,
    );
    await flush();

    expect(route('/')).toBe('index');
    expect(url()).toBe('/page?l=security');
  });

  it('leaves a query-mode param in the URL when the link prefix is the query prefix', async () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    window.history.replaceState(null, '', '/page?app.user=security&__clerk_link.organization=security');
    await render(
      <Page routing={{ keyPrefix: { query: 'app', link: 'app' } }}>
        <Owner
          routing='virtual'
          path='/organization'
        />
      </Page>,
    );
    await flush();

    expect(route('/organization')).toBe('security');
    expect(url()).toBe('/page?app.user=security');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('the same as routing.keyPrefix.query'));
  });

  it('reads links under the default prefix, and warns, when the link prefix has a dot', async () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    window.history.replaceState(null, '', '/page?l.user=security&app.l.organization=security');
    await render(
      <Page routing={{ keyPrefix: { link: 'app.l' } }}>
        <Owner routing='virtual' />
        <Owner
          routing='virtual'
          path='/organization'
        />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(route('/organization')).toBe('index');
    expect(url()).toBe('/page?app.l.organization=security');
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('routing.keyPrefix.link is "app.l", which contains a dot'),
    );
  });

  it('is applied once, so a later navigation inside its owner stands', async () => {
    window.history.replaceState(null, '', '/page?__clerk_link.user=security');
    const view = await render(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();
    expect(route()).toBe('security');

    await click(query.button('Go to index /user'));
    await view.rerender(
      <Page>
        <Owner routing='virtual' />
        <Owner
          routing='virtual'
          path='/organization'
        />
      </Page>,
    );
    await flush();

    expect(route()).toBe('index');
  });

  it('is dropped with a warning when a path-mode owner is on a page outside its base', async () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    window.history.replaceState(null, '', '/settings?__clerk_link.user=security');
    await render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(url()).toBe('/settings');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('the page is not under it'));
  });

  it.each([
    { name: 'virtual', routing: {}, after: '/page?a=1' },
    { name: 'hash', routing: { modals: 'hash' }, after: '/page?a=1#.modal.linked=' },
    { name: 'query', routing: { modals: 'query' }, after: '/page?a=1&.modal.linked=' },
  ] satisfies { name: string; routing: RoutingOptions; after: string }[])(
    'opens a modal in $name mode',
    async ({ routing, after }) => {
      window.history.replaceState(null, '', '/page?__clerk_link.modal.linked=&a=1');
      await render(
        <Page routing={routing}>
          <ModalHost surfaces={[linkedModal]}>
            <p>Page</p>
          </ModalHost>
        </Page>,
      );
      await flush();

      expect(await query.heading.wait('Linked modal')).toBeInTheDocument();
      expect(url()).toBe(after);
    },
  );

  it('opens a modal whose host mounts later on the same page', async () => {
    window.history.replaceState(null, '', '/page?__clerk_link.modal.linked=');
    const view = await render(
      <Page>
        <p>Page</p>
      </Page>,
    );
    await flush();
    expect(url()).toBe('/page');

    await view.rerender(
      <Page>
        <linkedModal.Host>
          <p>Page</p>
        </linkedModal.Host>
      </Page>,
    );
    await flush();

    expect(await query.heading.wait('Linked modal')).toBeInTheDocument();
  });
});

describe('a route in the hash, as Clerk writes it', () => {
  it('moves into the pathname of a path-mode component on the page', async () => {
    window.history.replaceState(null, '', '/user#/security');
    await render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/user/security');
  });

  it('moves its params into the query string, where they win over the same name', async () => {
    window.history.replaceState(null, '', '/user?a=1&redirect_url=%2Fold#/security?redirect_url=%2Fnew&b=2');
    await render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(url()).toBe('/user/security?a=1&redirect_url=%2Fnew&b=2');
  });

  it('keeps the component on its root when the hash has only params', async () => {
    window.history.replaceState(null, '', '/user#/?redirect_url=%2Fdone');
    await render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('index');
    expect(url()).toBe('/user?redirect_url=%2Fdone');
  });

  it('reads a doubled slash as one', async () => {
    window.history.replaceState(null, '', '/user#//security');
    await render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(url()).toBe('/user/security');
  });

  it('is followed when its component mounts later on the same page', async () => {
    window.history.replaceState(null, '', '/user#/security');
    const view = await render(
      <Page>
        <p>Page</p>
      </Page>,
    );
    await flush();
    expect(url()).toBe('/user#/security');

    await view.rerender(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/user/security');
  });

  it.each([
    { name: 'an anchor', at: '/user#section', routing: 'path' },
    { name: 'a route outside every path-mode base', at: '/settings#/security', routing: 'path' },
    { name: 'a route with only a virtual-mode component on the page', at: '/user#/security', routing: 'virtual' },
  ] satisfies { name: string; at: string; routing: RoutingMode }[])(
    'leaves $name to the host',
    async ({ at, routing }) => {
      window.history.replaceState(null, '', at);
      await render(
        <Page>
          <Owner routing={routing} />
        </Page>,
      );
      await flush();

      expect(url()).toBe(at);
      expect(route()).toBe('index');
    },
  );
});
