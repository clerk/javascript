import { logger } from '@clerk/shared/logger';
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { startTransition, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { defineModalSurface } from '../../modals/define-modal-surface';
import { ModalHost } from '../../modals/modal-host';
import { useModal } from '../../modals/use-modal';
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

function Owner({ routing, path, routingKey }: { routing: RoutingMode; path?: string; routingKey?: string }) {
  const { route, go } = useRouterScope(routes, {
    routing,
    path: routing === 'path' ? (path ?? '/user') : undefined,
    routingKey,
    root: 'index',
  });
  const id = routingKey ?? 'default';
  return (
    <>
      <output data-testid={`route ${id}`}>{route}</output>
      <button onClick={() => go('index')}>Go to index {id}</button>
    </>
  );
}

const route = (id = 'default') => screen.getByTestId(`route ${id}`).textContent;

const linkedModal = defineModalSurface({
  id: 'linked',
  key: 'linked',
  variant: 'card',
  canBeInUrl: true,
  load: () => Promise.resolve({ default: () => <h2>Linked modal</h2> }),
});

function Page({ routing = {}, children }: { routing?: RoutingOptions; children: ReactNode }) {
  return (
    <RoutingConfigProvider {...routing}>
      <OwnerRegistryProvider>{children}</OwnerRegistryProvider>
    </RoutingConfigProvider>
  );
}

describe('a route in the default slot of the hash, as Clerk writes it', () => {
  it('moves into the pathname of a path-mode component on the page', async () => {
    window.history.replaceState(null, '', '/user#/security');
    render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/user/security');
  });

  it('moves into the query param of a query-mode component', async () => {
    window.history.replaceState(null, '', '/page?a=1#/security?redirect_url=%2Fnext');
    render(
      <Page>
        <Owner routing='query' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page?a=1&route=/security&redirect_url=%2Fnext');
  });

  it('stays where a hash-mode component reads it, with only its params moved', async () => {
    window.history.replaceState(null, '', '/page?a=1#/security?redirect_url=%2Fnext&billing=/plans');
    render(
      <Page>
        <Owner routing='hash' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page?a=1&redirect_url=%2Fnext#/security?billing=/plans');
  });

  it('is handed to a virtual-mode component and leaves the URL', async () => {
    window.history.replaceState(null, '', '/page?a=1#/security?top');
    render(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page?a=1#top');
  });

  it("moves Clerk's params into the query string, where they win over the same name, and leaves the host's in the hash", async () => {
    window.history.replaceState(null, '', '/user?a=1&redirect_url=%2Fold#/security?redirect_url=%2Fnew&b=2');
    render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(url()).toBe('/user/security?a=1&redirect_url=%2Fnew#b=2');
  });

  it('refuses a route that would leave the base of a path-mode component', async () => {
    vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    window.history.replaceState(null, '', '/user#/../admin?redirect_url=x');
    render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(url()).toBe('/user#/../admin?redirect_url=x');
    expect(route()).toBe('index');
  });

  it("leaves a hash-mode component's own hash and the host's pairs in it alone", async () => {
    window.history.replaceState(null, '', '/page#/security?tab=2&access_token=t');
    const replaceState = vi.spyOn(window.history, 'replaceState');
    render(
      <Page>
        <Owner routing='hash' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page#/security?tab=2&access_token=t');
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('keeps the component on its root when the hash has only params', async () => {
    window.history.replaceState(null, '', '/user#/?redirect_url=%2Fdone');
    render(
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
    render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(url()).toBe('/user/security');
  });

  it.each(['path', 'virtual'] as const)(
    'is followed when its %s-mode component mounts later on the same page',
    async routing => {
      window.history.replaceState(null, '', '/user#/security');
      const view = render(
        <Page>
          <p>Page</p>
        </Page>,
      );
      await flush();
      expect(url()).toBe('/user#/security');

      view.rerender(
        <Page>
          <Owner routing={routing} />
        </Page>,
      );
      await flush();

      expect(route()).toBe('security');
      expect(url()).toBe(routing === 'path' ? '/user/security' : '/user');
    },
  );

  it.each([
    { name: 'an anchor', at: '/user#section', routing: 'path' },
    { name: 'a route outside every path-mode base', at: '/settings#/security', routing: 'path' },
    { name: 'a route on a page with only keyed components', at: '/page#/security', routing: 'virtual', key: 'user' },
  ] satisfies { name: string; at: string; routing: RoutingMode; key?: string }[])(
    'leaves $name to the host',
    async ({ at, routing, key }) => {
      window.history.replaceState(null, '', at);
      render(
        <Page>
          <Owner
            routing={routing}
            routingKey={key}
          />
        </Page>,
      );
      await flush();

      expect(url()).toBe(at);
      expect(route(key)).toBe('index');
    },
  );

  it('moves once in StrictMode', async () => {
    configure({ reactStrictMode: true });
    onTestFinished(() => configure({ reactStrictMode: false }));
    window.history.replaceState(null, '', '/page?a=1#/security');
    const replaceState = vi.spyOn(window.history, 'replaceState');
    render(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page?a=1');
    expect(replaceState).toHaveBeenCalledTimes(1);
  });

  it('writes no history state when it moves', async () => {
    window.history.replaceState({ __NA: true, router: 'state' }, '', '/page#/security');
    render(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(url()).toBe('/page');
    expect(window.history.state).toBeNull();
  });

  it('moves through a history patch that a parent installs while mounting', async () => {
    window.history.replaceState(null, '', '/page#/security');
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

    render(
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

  it('is applied once, so a later navigation inside its owner stands', async () => {
    window.history.replaceState(null, '', '/page#/security');
    render(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();
    expect(route()).toBe('security');

    fireEvent.click(screen.getByRole('button', { name: 'Go to index default' }));
    await flush();

    expect(route()).toBe('index');
  });
});

describe('a keyed route in the hash', () => {
  it('is handed to the virtual-mode component with that key and leaves the URL', async () => {
    window.history.replaceState(null, '', '/page?a=1#top&user=/security&org=/members');
    render(
      <Page>
        <Owner
          routing='virtual'
          routingKey='user'
        />
      </Page>,
    );
    await flush();

    expect(route('user')).toBe('security');
    expect(url()).toBe('/page?a=1#top&org=/members');
  });

  it('takes the last of a repeated key', async () => {
    window.history.replaceState(null, '', '/page#user=/account&user=/security');
    render(
      <Page>
        <Owner
          routing='virtual'
          routingKey='user'
        />
      </Page>,
    );
    await flush();

    expect(route('user')).toBe('security');
    expect(url()).toBe('/page');
  });

  it('waits for its virtual-mode component while another one mounts first', async () => {
    window.history.replaceState(null, '', '/page#user=/security');
    const view = render(
      <Page>
        <Owner
          routing='virtual'
          routingKey='org'
        />
      </Page>,
    );
    await flush();
    expect(url()).toBe('/page#user=/security');

    view.rerender(
      <Page>
        <Owner
          routing='virtual'
          routingKey='org'
        />
        <Owner
          routing='virtual'
          routingKey='user'
        />
      </Page>,
    );
    await flush();

    expect(route('user')).toBe('security');
    expect(route('org')).toBe('index');
    expect(url()).toBe('/page');
  });

  it("stays in the hash, where a hash-mode component reads it, and leaves the page's params alone", async () => {
    window.history.replaceState(null, '', '/page#user=/security&redirect_url=x');
    render(
      <Page>
        <Owner
          routing='hash'
          routingKey='user'
        />
      </Page>,
    );
    await flush();

    expect(route('user')).toBe('security');
    expect(url()).toBe('/page#user=/security&redirect_url=x');
  });

  it.each([
    { name: 'virtual', routing: {}, after: '/page?a=1' },
    { name: 'hash', routing: { modals: 'hash' }, after: '/page?a=1#linked=/' },
  ] satisfies { name: string; routing: RoutingOptions; after: string }[])(
    'opens a modal in $name mode',
    async ({ routing, after }) => {
      window.history.replaceState(null, '', '/page?a=1#linked=/');
      render(
        <Page routing={routing}>
          <ModalHost surfaces={[linkedModal]}>
            <p>Page</p>
          </ModalHost>
        </Page>,
      );
      await flush();

      expect(await screen.findByRole('heading', { name: 'Linked modal' })).toBeInTheDocument();
      expect(url()).toBe(after);
    },
  );

  it('does not open a closed modal again while the host router is still applying the change', async () => {
    window.history.replaceState(null, '', '/page#linked=/');
    const replace = vi.fn<(to: string) => void>();
    function Close() {
      const modal = useModal(linkedModal);
      return <button onClick={() => modal.close()}>Close</button>;
    }
    const tree = (later: ReactNode) => (
      <Page routing={{ adapter: { replace } }}>
        <ModalHost surfaces={[linkedModal]}>
          <Close />
          {later}
        </ModalHost>
      </Page>
    );
    const view = render(tree(null));
    await flush();
    expect(await screen.findByRole('heading', { name: 'Linked modal' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close', hidden: true }));
    view.rerender(tree(<Owner routing='virtual' />));
    await flush();

    expect(screen.queryByRole('heading', { name: 'Linked modal' })).toBeNull();
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it("keeps the host's own route in the hash as it was written", async () => {
    window.history.replaceState(null, '', '/page#/host//x/?user=/security&a=1');
    render(
      <Page>
        <Owner
          routing='virtual'
          routingKey='user'
        />
      </Page>,
    );
    await flush();

    expect(route('user')).toBe('security');
    expect(url()).toBe('/page#/host//x/?a=1');
  });

  it('opens a modal whose host mounts later on the same page', async () => {
    window.history.replaceState(null, '', '/page#linked=/');
    const view = render(
      <Page>
        <p>Page</p>
      </Page>,
    );
    await flush();
    expect(url()).toBe('/page#linked=/');

    view.rerender(
      <Page>
        <linkedModal.Host>
          <p>Page</p>
        </linkedModal.Host>
      </Page>,
    );
    await flush();

    expect(await screen.findByRole('heading', { name: 'Linked modal' })).toBeInTheDocument();
    expect(url()).toBe('/page');
  });
});

describe('what a component renders while a route for it is in the hash', () => {
  function Recorder({
    seen,
    ...options
  }: {
    seen: Array<string | undefined>;
    routing: RoutingMode;
    routingKey?: string;
  }) {
    const { route } = useRouterScope(routes, {
      ...options,
      path: options.routing === 'path' ? '/user' : undefined,
      root: 'index',
    });
    useEffect(() => {
      if (seen.at(-1) !== route) {
        seen.push(route);
      }
    });
    return null;
  }

  it.each([
    { routing: 'virtual', at: '/user#/security' },
    { routing: 'path', at: '/user#/security' },
    { routing: 'query', at: '/user#/security' },
    { routing: 'hash', at: '/user#/security?redirect_url=%2Fnext' },
    { routing: 'virtual', routingKey: 'user', at: '/user#user=/security' },
  ] as const)('reports no route, then the one in $at, in $routing routing', async ({ at, ...options }) => {
    window.history.replaceState(null, '', at);
    const seen: Array<string | undefined> = [];
    render(
      <Page>
        <Recorder
          {...options}
          seen={seen}
        />
      </Page>,
    );
    await flush();

    expect(seen.filter(name => name !== undefined)).toEqual(['security']);
  });

  it('reports no route, then the one in the hash, when it mounts after the page loaded', async () => {
    window.history.replaceState(null, '', '/user#/security');
    const seen: Array<string | undefined> = [];
    const view = render(<Page>{null}</Page>);
    await flush();
    view.rerender(
      <Page>
        <Recorder
          routing='virtual'
          seen={seen}
        />
      </Page>,
    );
    await flush();

    expect(seen.filter(name => name !== undefined)).toEqual(['security']);
  });

  it.each([
    { routing: 'path', hook: 'usePathname', read: () => window.location.pathname },
    { routing: 'query', hook: 'useSearchParams', read: () => window.location.search },
  ] as const)(
    'reports no route, then the one in the hash, in $routing routing when the host renders the new URL late',
    async ({ routing, hook, read }) => {
      window.history.replaceState(null, '', '/user#/security');
      const replaceState = window.history.replaceState.bind(window.history);
      const listeners = new Set<() => void>();
      const adapter: RoutingOptions['adapter'] = {
        [hook]: () => {
          const [value, setValue] = useState(read);
          useEffect(() => {
            const update = () => setValue(read());
            listeners.add(update);
            return () => void listeners.delete(update);
          }, []);
          return value;
        },
        replace: to => {
          replaceState(null, '', to);
          setTimeout(() => listeners.forEach(update => update()), 30);
        },
      };
      const seen: Array<string | undefined> = [];
      render(
        <Page routing={{ adapter }}>
          <Recorder
            routing={routing}
            seen={seen}
          />
        </Page>,
      );
      await waitFor(() => expect(seen.at(-1)).toBe('security'));

      expect(seen.filter(name => name !== undefined)).toEqual(['security']);
    },
  );

  it('reports no route in hash routing until the params beside it have moved', async () => {
    window.history.replaceState(null, '', '/user#/security?redirect_url=%2Fnext');
    const searches: string[] = [];
    function Probe() {
      const { route } = useRouterScope(routes, { routing: 'hash', root: 'index' });
      useEffect(() => {
        if (route !== undefined) {
          searches.push(window.location.search);
        }
      }, [route]);
      return null;
    }
    render(
      <Page>
        <Probe />
      </Page>,
    );
    await flush();

    expect(new Set(searches)).toEqual(new Set(['?redirect_url=%2Fnext']));
  });

  it('reports no route, then the one in the hash, when the host moves its pathname in a transition', async () => {
    window.history.replaceState(null, '', '/user#/security');
    const adapter: RoutingOptions['adapter'] = {
      usePathname: () => {
        const [pathname, setPathname] = useState(window.location.pathname);
        useEffect(() => {
          const original = window.history.replaceState.bind(window.history);
          window.history.replaceState = (state, unused, to) => {
            original(state, unused, to);
            startTransition(() => setPathname(window.location.pathname));
          };
          return () => {
            window.history.replaceState = original;
          };
        }, []);
        return pathname;
      },
    };
    const seen: Array<string | undefined> = [];
    render(
      <Page routing={{ adapter }}>
        <Recorder
          routing='path'
          seen={seen}
        />
      </Page>,
    );
    await flush();

    expect(seen.filter(name => name !== undefined)).toEqual(['security']);
  });

  it.each(['/user', '/user#top', '/user#tab=2', '/user#billing=/plans'])(
    'reports its root before the browser paints when nothing in %s is for it',
    at => {
      window.history.replaceState(null, '', at);
      render(
        <Page>
          <Owner routing='virtual' />
        </Page>,
      );

      expect(route()).toBe('index');
    },
  );

  it('reports its root once a route it refuses has been looked at', async () => {
    window.history.replaceState(null, '', '/user#/../admin');
    vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('index');
    expect(url()).toBe('/user#/../admin');
  });
});
