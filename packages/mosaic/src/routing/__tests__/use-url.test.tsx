import { logger } from '@clerk/shared/logger';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { startTransition, Suspense, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OwnerRegistryProvider } from '../owner-registry';
import type { RouterAdapter } from '../router-adapter';
import { RoutingConfigProvider } from '../router-adapter';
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
const query = () => screen.getByRole('status').textContent;
const flush = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 0)));

function Page({ adapter, children }: { adapter?: RouterAdapter; children: ReactNode }) {
  return (
    <RoutingConfigProvider adapter={adapter}>
      <OwnerRegistryProvider>{children}</OwnerRegistryProvider>
    </RoutingConfigProvider>
  );
}

function Query({ seen }: { seen?: string[] }) {
  const params = useSearchParams().toString();
  seen?.push(params);
  return <output>{params}</output>;
}

function Reader({ seen }: { seen?: string[] }) {
  return useUrlReady() ? <Query seen={seen} /> : <p>Waiting</p>;
}

function Routed({ seen }: { seen?: string[] }) {
  const { route } = useRouterScope({ index: '', security: 'security' }, { routing: 'virtual', root: 'index' });
  return route === undefined ? <p>Waiting</p> : <Query seen={seen} />;
}

function delayedRouter(delay: number | undefined): RouterAdapter {
  let search = window.location.search;
  const listeners = new Set<() => void>();
  return {
    useSearchParams: () =>
      useSyncExternalStore(
        listener => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        () => search,
      ),
    replace: to => {
      if (delay === undefined) {
        return;
      }
      setTimeout(() => {
        window.history.replaceState(null, '', to);
        window.dispatchEvent(new PopStateEvent('popstate'));
        setTimeout(() => {
          search = window.location.search;
          listeners.forEach(listener => listener());
        }, delay);
      }, delay);
    },
  };
}

describe('a component without routes that reads the URL', () => {
  it("reads Clerk's params from the hash in its first query, and leaves the host's there", async () => {
    window.history.replaceState(null, '', '/page?a=1#/?email_address=x&tab=2');
    const seen: string[] = [];
    render(
      <Page>
        <Reader seen={seen} />
      </Page>,
    );
    await flush();

    expect(new Set(seen)).toEqual(new Set(['a=1&email_address=x']));
    expect(url()).toBe('/page?a=1&email_address=x#tab=2');
  });

  it('is ready before the browser paints when the hash has nothing for it', async () => {
    window.history.replaceState(null, '', '/page?a=1#top');
    const container = document.createElement('div');
    const root = createRoot(container);
    const shown: Array<string | null> = [];
    const observer = new MutationObserver(() => shown.push(container.textContent));
    observer.observe(container, { childList: true, subtree: true, characterData: true });
    root.render(
      <Page>
        <Reader />
      </Page>,
    );
    await waitFor(() => expect(container).toHaveTextContent('a=1'));
    observer.disconnect();
    root.unmount();

    expect(shown).toEqual(['a=1']);
  });

  it("leaves a route in the hash alone, with its params, since it may be the host's", async () => {
    window.history.replaceState(null, '', '/page#/login?redirect_url=x');
    render(
      <Page>
        <Reader />
      </Page>,
    );
    await flush();

    expect(query()).toBe('');
    expect(url()).toBe('/page#/login?redirect_url=x');
  });

  it('takes params from a link followed after it mounted', async () => {
    render(
      <Page>
        <Reader />
      </Page>,
    );
    await flush();
    await act(async () => {
      window.location.hash = '#/?email_address=x';
      await new Promise(resolve => setTimeout(resolve, 20));
    });

    expect(query()).toBe('email_address=x');
  });

  it('shares a page with a routed component without a warning', async () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    window.history.replaceState(null, '', '/page#/?email_address=x');
    render(
      <Page>
        <Routed />
        <Reader />
      </Page>,
    );
    await flush();

    expect(screen.getAllByRole('status').map(({ textContent }) => textContent)).toEqual([
      'email_address=x',
      'email_address=x',
    ]);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe.each([
  { name: 'a routed component', Component: Routed },
  { name: 'a component without routes', Component: Reader },
])('$name under a host router that navigates asynchronously', ({ Component }) => {
  it('waits until the router has changed the URL', async () => {
    window.history.replaceState(null, '', '/page#/?email_address=x');
    const seen: string[] = [];
    render(
      <Page adapter={delayedRouter(20)}>
        <Component seen={seen} />
      </Page>,
    );
    await flush();
    expect(screen.getByText('Waiting')).toBeInTheDocument();
    await waitFor(() => expect(query()).toBe('email_address=x'));

    expect(new Set(seen)).toEqual(new Set(['email_address=x']));
  });

  it('stops waiting when the router never applies the change', async () => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/page#/?email_address=x');
    render(
      <Page adapter={delayedRouter(undefined)}>
        <Component />
      </Page>,
    );
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByText('Waiting')).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(query()).toBe('');
  });
});

describe('what can go wrong with a host router', () => {
  it("reads the address bar when the adapter's query is still empty, as Next's Pages Router has it at first", () => {
    window.history.replaceState(null, '', '/page?email_address=x');
    const seen: string[] = [];
    render(
      <Page adapter={{ useSearchParams: () => new URLSearchParams() }}>
        <Reader seen={seen} />
      </Page>,
    );

    expect(new Set(seen)).toEqual(new Set(['email_address=x']));
  });

  it("re-renders with the adapter's hook where nothing else announces a navigation", async () => {
    let announce: (search: string) => void = () => {};
    const adapter: RouterAdapter = {
      useSearchParams: () => {
        const [search, setSearch] = useState('');
        announce = setSearch;
        return search;
      },
    };
    render(
      <Page adapter={adapter}>
        <Reader />
      </Page>,
    );
    await flush();
    await act(async () => {
      window.history.pushState(null, '', '/page?a=2');
      announce('a=2');
      await Promise.resolve();
    });

    expect(query()).toBe('a=2');
  });

  it('renders while another transition on the page is suspended', async () => {
    window.history.replaceState(null, '', '/page#/?email_address=x');
    const never = new Promise<never>(() => {});
    let navigate: () => void = () => {};
    function Host() {
      const [suspended, setSuspended] = useState(false);
      navigate = () => startTransition(() => setSuspended(true));
      if (suspended) {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- Suspending is React's thrown-thenable protocol.
        throw never;
      }
      return null;
    }
    const view = render(
      <Page>
        <Suspense>
          <Host />
        </Suspense>
      </Page>,
    );
    await flush();
    window.history.replaceState(null, '', '/page#/?email_address=x');
    navigate();
    view.rerender(
      <Page>
        <Suspense>
          <Host />
        </Suspense>
        <Reader />
      </Page>,
    );

    await waitFor(() => expect(query()).toBe('email_address=x'), { timeout: 500 });
  });

  it('stops waiting when the router throws on the change', async () => {
    const reported = vi.fn();
    window.history.replaceState(null, '', '/page#/?email_address=x');
    const adapter: RouterAdapter = {
      replace: () => {
        throw new Error('refused');
      },
    };
    vi.spyOn(globalThis, 'queueMicrotask').mockImplementation(callback => {
      void Promise.resolve().then(callback).catch(reported);
    });
    render(
      <Page adapter={adapter}>
        <Reader />
      </Page>,
    );
    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument(), { timeout: 1500 });

    expect(reported).toHaveBeenCalled();
  });

  it("stops waiting when the adapter's hash read never resolves", async () => {
    window.history.replaceState(null, '', '/page#/?email_address=x');
    const never = new Promise<never>(() => {});
    const adapter: RouterAdapter = {
      useHash: () => {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- Suspending is React's thrown-thenable protocol.
        throw never;
      },
    };
    render(
      <Page adapter={adapter}>
        <Reader />
      </Page>,
    );

    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument(), { timeout: 1500 });
  });
});

describe('a component without routes beside a routed one', () => {
  it("reads the params that came with the routed component's route in its first query", async () => {
    window.history.replaceState(null, '', '/page#/security?email_address=x');
    const seen: string[] = [];
    render(
      <Page>
        <Routed />
        <Reader seen={seen} />
      </Page>,
    );
    await flush();

    expect(new Set(seen)).toEqual(new Set(['email_address=x']));
  });

  it('is not needed for the params to move when the routed one has a routingKey', async () => {
    const seen: string[] = [];
    function Keyed() {
      const { route } = useRouterScope({ index: '' }, { routing: 'virtual', routingKey: 'user', root: 'index' });
      return route === undefined ? null : <Query seen={seen} />;
    }
    window.history.replaceState(null, '', '/page#/?email_address=x');
    render(
      <Page>
        <Keyed />
      </Page>,
    );
    await flush();

    expect(new Set(seen)).toEqual(new Set(['email_address=x']));
    expect(url()).toBe('/page?email_address=x');
  });
});

describe('a page without a component that uses the URL', () => {
  it("keeps Clerk's params in the hash until one mounts", async () => {
    window.history.replaceState(null, '', '/page#/?email_address=x');
    const view = render(<Page>{null}</Page>);
    await flush();
    expect(url()).toBe('/page#/?email_address=x');

    view.rerender(
      <Page>
        <Reader />
      </Page>,
    );
    await flush();
    expect(url()).toBe('/page?email_address=x');
  });
});

describe('useSearchParams', () => {
  it('follows the URL', async () => {
    window.history.replaceState(null, '', '/page?a=1');
    render(
      <Page>
        <Reader />
      </Page>,
    );
    await act(async () => {
      window.history.replaceState(null, '', '/page?a=2');
      window.dispatchEvent(new PopStateEvent('popstate'));
      await Promise.resolve();
    });

    expect(query()).toBe('a=2');
  });

  it('throws in a component that did not wait for the URL', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() =>
      render(
        <Page>
          <Query />
        </Page>,
      ),
    ).toThrow('useSearchParams was called before the URL was ready');
  });
});
