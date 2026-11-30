import { logger } from '@clerk/shared/logger';
import { act, cleanup, configure, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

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

function Page({
  routing = {},
  modalBases,
  children,
}: {
  routing?: RoutingOptions;
  modalBases?: string[];
  children: ReactNode;
}) {
  return (
    <RoutingConfigProvider {...routing}>
      <OwnerRegistryProvider modalBases={modalBases}>{children}</OwnerRegistryProvider>
    </RoutingConfigProvider>
  );
}

describe('a link in the query string', () => {
  it('is left alone in query mode, where it is the segment', async () => {
    window.history.replaceState(null, '', '/page?.user=security&a=1');
    const replaceState = vi.spyOn(window.history, 'replaceState');
    render(
      <Page>
        <Owner routing='query' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page?.user=security&a=1');
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('is left in the URL while nothing owns its base', async () => {
    window.history.replaceState(null, '', '/page?.user=security');
    render(
      <Page>
        <p>Page</p>
      </Page>,
    );
    await flush();

    expect(url()).toBe('/page?.user=security');
  });

  it('is followed once its owner mounts', async () => {
    window.history.replaceState(null, '', '/page?.user=security');
    const view = render(
      <Page>
        <p>Page</p>
      </Page>,
    );
    await flush();
    view.rerender(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page');
  });

  it('is removed once in StrictMode', async () => {
    configure({ reactStrictMode: true });
    onTestFinished(() => configure({ reactStrictMode: false }));
    window.history.replaceState(null, '', '/page?.user=security&a=1');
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

  it('writes no history state when it is removed', async () => {
    window.history.replaceState({ __NA: true, router: 'state' }, '', '/page?.user=security');
    render(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(url()).toBe('/page');
    expect(window.history.state).toBeNull();
  });

  it('is removed through a history patch that a parent installs while mounting', async () => {
    window.history.replaceState(null, '', '/page?.user=security');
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

  it('follows the last of repeated pairs and removes them all', async () => {
    window.history.replaceState(null, '', '/page?.user=index&.user=security&a=1');
    render(
      <Page>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();

    expect(route()).toBe('security');
    expect(url()).toBe('/page?a=1');
  });

  it.each([
    { routing: 'path', at: '/user?a=1&.user=security#h', after: '/user/security?a=1#h' },
    { routing: 'hash', at: '/page?a=1&.user=security#x=1', after: '/page?a=1#x=1&.user=security' },
  ] satisfies { routing: RoutingMode; at: string; after: string }[])(
    'is applied and removed in one write through the adapter in $routing mode',
    async ({ routing, at, after }) => {
      window.history.replaceState(null, '', at);
      const replace = vi.fn((next: string) => {
        window.history.replaceState(null, '', next);
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      render(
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

  it('is not followed again over a navigation made before its removal lands', async () => {
    window.history.replaceState(null, '', '/page?.user=security');
    const replace = vi.fn();
    const view = render(
      <Page routing={{ adapter: { replace } }}>
        <Owner routing='virtual' />
      </Page>,
    );
    await flush();
    expect(route()).toBe('security');

    fireEvent.click(screen.getByRole('button', { name: 'Go to index /user' }));
    view.rerender(
      <Page routing={{ adapter: { replace } }}>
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

  it('is left in the URL with a warning when its base is owned in two modes', async () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    window.history.replaceState(null, '', '/page?.user=security');
    render(
      <Page>
        <Owner routing='virtual' />
        <Owner routing='query' />
      </Page>,
    );
    await flush();

    expect(url()).toBe('/page?.user=security');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('more than one routing mode'));
  });

  it('is left in the URL with a warning when a path-mode owner is on a page outside its base', async () => {
    const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
    window.history.replaceState(null, '', '/settings?.user=security');
    render(
      <Page>
        <Owner routing='path' />
      </Page>,
    );
    await flush();

    expect(url()).toBe('/settings?.user=security');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('the page is not under it'));
  });

  it.each([
    { name: 'virtual', routing: {}, after: '/page?a=1' },
    { name: 'hash', routing: { modals: 'hash' }, after: '/page?a=1#.modal.linked=' },
    { name: 'query', routing: { modals: 'query' }, after: '/page?.modal.linked=&a=1' },
  ] satisfies { name: string; routing: RoutingOptions; after: string }[])(
    'opens a modal in $name mode',
    async ({ routing, after }) => {
      window.history.replaceState(null, '', '/page?.modal.linked=&a=1');
      render(
        <Page
          routing={routing}
          modalBases={[linkedModal.base]}
        >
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
});
