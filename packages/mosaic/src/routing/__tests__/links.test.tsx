import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { RoutingMode } from '../use-mosaic-location';
import { notifyWindowUrl } from '../window-location';
import type { LaterHost } from './link-harness';
import {
  changes,
  frames,
  GoesToVerifyOnMount,
  HostPage,
  hostThatLandsLater,
  open,
  Owner,
  Page,
  settle,
  shown,
  startEachTestOnASettledPage,
  url,
} from './link-harness';

startEachTestOnASettledPage();

const hydrated: Array<() => void> = [];
afterEach(() => {
  hydrated.splice(0).forEach(remove => remove());
});

const isMismatch = (error: string) => /did not match|does not match|error while hydrating/i.test(error);

const LINKS = [
  { routing: 'virtual', page: '/page?l.sign-up=continue', waits: '/page', lands: '/page' },
  { routing: 'query', page: '/page?l.sign-up=continue', waits: '/page', lands: '/page?.sign-up=continue' },
  { routing: 'hash', page: '/page?l.sign-up=continue', waits: '/page', lands: '/page#.sign-up=continue' },
  { routing: 'path', page: '/sign-up?l.sign-up=continue', waits: '/sign-up', lands: '/sign-up/continue' },
  { routing: 'virtual', page: '/sign-up#/continue?x=1', waits: '/sign-up#/continue?x=1', lands: '/sign-up?x=1' },
  {
    routing: 'query',
    page: '/sign-up#/continue?x=1',
    waits: '/sign-up#/continue?x=1',
    lands: '/sign-up?x=1&.sign-up=continue',
  },
  {
    routing: 'hash',
    page: '/sign-up#/continue?x=1',
    waits: '/sign-up#/continue?x=1',
    lands: '/sign-up?x=1#.sign-up=continue',
  },
  { routing: 'path', page: '/sign-up#/continue?x=1', waits: '/sign-up#/continue?x=1', lands: '/sign-up/continue?x=1' },
] as const;

describe.each(LINKS)('a $routing owner on a page opened at $page', ({ routing, page, lands }) => {
  it('shows the linked route from its first commit, and the link becomes its own URL in one replace', async () => {
    const { entries, replaceState } = await open(page, <Owner routing={routing} />);

    expect(changes()).toEqual(['continue']);
    expect(url()).toBe(lands);
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(window.history.length).toBe(entries);
  });

  it('shows the linked route from its first commit when a client-side navigation brings the URL as it mounts', async () => {
    const view = await open('/home', <p>Home</p>);

    act(() => {
      window.history.pushState(null, '', page);
      window.dispatchEvent(new PopStateEvent('popstate'));
      view.rerender(
        <Page>
          <Owner routing={routing} />
        </Page>,
      );
    });
    await settle();

    expect(changes()).toEqual(['continue']);
    expect(url()).toBe(lands);
  });

  it('keeps the route it navigates to from an effect of the commit that shows the link', async () => {
    await open(
      page,
      <Owner routing={routing}>
        <GoesToVerifyOnMount />
      </Owner>,
    );

    expect(shown()).toBe('verify');
    expect(url()).not.toMatch(/l\.sign-up|#\//);
    expect(frames().slice(frames().indexOf('verify'))).not.toContain('continue');
  });

  it('shows its own page on the server and in hydration, then the linked route, with no mismatch', async () => {
    window.history.replaceState(null, '', page);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = (
      <Page>
        <Owner routing={routing} />
      </Page>
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(app);
    const served = container.querySelector('[aria-label="/sign-up"]')?.textContent;
    document.body.appendChild(container);
    errors.mockClear();

    await act(async () => {
      const root = hydrateRoot(container, app);
      hydrated.push(() => {
        act(() => root.unmount());
        container.remove();
      });
    });
    await settle();

    expect(served).toBe('start');
    expect(changes()).toEqual(['start', 'continue']);
    expect(url()).toBe(lands);
    expect(errors.mock.calls.map(([error]) => String(error)).filter(isMismatch)).toEqual([]);
  });
});

describe.each(LINKS)(
  'a $routing owner that mounts after the page opened at $page',
  ({ routing, page, waits, lands }) => {
    it('shows the linked route from its first commit', async () => {
      const view = await open(page, <p>Page</p>);
      expect(url()).toBe(waits);

      view.rerender(
        <Page>
          <StrictMode>
            <Owner routing={routing} />
          </StrictMode>
        </Page>,
      );
      await settle();

      expect(changes()).toEqual(['continue']);
      expect(url()).toBe(lands);
    });

    it('keeps the route it navigates to from an effect of the commit that mounts it', async () => {
      const view = await open(page, <p>Page</p>);

      view.rerender(
        <Page>
          <Owner routing={routing}>
            <GoesToVerifyOnMount />
          </Owner>
        </Page>,
      );
      await settle();

      expect(shown()).toBe('verify');
      expect(frames().slice(frames().indexOf('verify'))).not.toContain('continue');
    });
  },
);

describe('a link to an owner', () => {
  it.each(['/page?__clerk_link.sign-up=continue', '/page?go.sign-up=continue'])(
    'is read at %s as the owner renders',
    async page => {
      await open(page, <Owner routing='virtual' />, { keyPrefix: { link: 'go' } });

      expect(changes()).toEqual(['continue']);
      expect(url()).toBe('/page');
    },
  );

  it('is not shown by a path-routed owner on a page outside its path, and is removed', async () => {
    const { replaceState } = await open('/settings?l.sign-up=continue', <Owner routing='path' />);

    expect(changes()).toEqual(['start']);
    expect(url()).toBe('/settings');
    expect(replaceState).toHaveBeenCalledTimes(1);
  });

  it.each<{ routing: RoutingMode; page: string; lands: string }>([
    { routing: 'path', page: '/sign-up?l.sign-up=continue%2F', lands: '/sign-up' },
    { routing: 'path', page: '/sign-up?l.sign-up=.%2Fcontinue', lands: '/sign-up' },
    { routing: 'query', page: '/page?l.sign-up=continue%2F', lands: '/page' },
  ])(
    'is not shown by a $routing owner at $page, whose parts its URL cannot spell',
    async ({ routing, page, lands }) => {
      await open(page, <Owner routing={routing} />);

      expect(changes()).toEqual(['start']);
      expect(url()).toBe(lands);
    },
  );

  it('is opened once when the host router never removes it from the URL', async () => {
    const replace = vi.fn();
    await open('/sign-up#/continue', <Owner routing='virtual' />, { adapter: { replace } });
    expect(shown()).toBe('continue');

    fireEvent.click(screen.getByRole('button', { name: 'Start over /sign-up' }));
    act(() => {
      window.history.replaceState(null, '', '/sign-up?host=1#/continue');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await settle();

    expect(replace.mock.calls).toEqual([['/sign-up'], ['/sign-up']]);
    expect(shown()).toBe('start');
  });
});

describe('an owner under a host router that renders a navigation after it is asked for', () => {
  it.each<{ routing: RoutingMode; page: string; lands: string; kind: LaterHost }>([
    { routing: 'path', page: '/sign-up?l.sign-up=continue', lands: '/sign-up/continue', kind: 'replace' },
    { routing: 'query', page: '/page?l.sign-up=continue', lands: '/page?.sign-up=continue', kind: 'replace' },
    { routing: 'hash', page: '/sign-up#/continue', lands: '/sign-up#.sign-up=continue', kind: 'replace' },
    { routing: 'path', page: '/sign-up#/continue?x=1', lands: '/sign-up/continue?x=1', kind: 'history' },
    { routing: 'query', page: '/sign-up#/continue?x=1', lands: '/sign-up?x=1&.sign-up=continue', kind: 'history' },
    { routing: 'hash', page: '/sign-up#/continue', lands: '/sign-up#.sign-up=continue', kind: 'memory' },
    { routing: 'virtual', page: '/page?l.sign-up=continue', lands: '/page', kind: 'memory' },
  ])(
    'stays on the linked route before and after a $kind router applies the replace of $page, in $routing routing',
    async ({ routing, page, lands, kind }) => {
      const host = hostThatLandsLater(page, kind);
      render(
        <Page adapter={host.adapter}>
          <Owner routing={routing} />
        </Page>,
      );
      await settle();
      expect(host.wrote()).toBe(lands);

      host.land();
      await settle();

      expect(changes()).toEqual(['continue']);
    },
  );

  it('stays on a link held for it, when it mounts later, until a router that applies the replace later has rendered it', async () => {
    const host = hostThatLandsLater('/sign-up?l.sign-up=continue');
    const view = render(<Page adapter={host.adapter}>{null}</Page>);
    await settle();
    host.land();
    await settle();

    view.rerender(
      <Page adapter={host.adapter}>
        <Owner routing='path' />
      </Page>,
    );
    await settle();
    expect(host.wrote()).toBe('/sign-up/continue');
    host.land();
    await settle();

    expect(changes()).toEqual(['continue']);
  });

  it.each<{ routing: RoutingMode; page: string; asks: string; answer: string }>([
    { routing: 'path', page: '/sign-up?l.sign-up=continue', asks: '/sign-up/continue', answer: '/sign-up' },
    { routing: 'query', page: '/page?l.sign-up=continue', asks: '/page?.sign-up=continue', answer: '/page' },
    { routing: 'hash', page: '/page?l.sign-up=continue', asks: '/page#.sign-up=continue', answer: '/page' },
  ])(
    'shows its own route again when the router answers the replace with $answer, which has neither the link nor its route, in $routing routing',
    async ({ routing, page, asks, answer }) => {
      const host = hostThatLandsLater(page);
      render(
        <Page adapter={host.adapter}>
          <Owner routing={routing} />
        </Page>,
      );
      await settle();
      expect(host.asked).toEqual([asks]);

      host.land(answer);
      act(() => notifyWindowUrl());
      await settle();

      expect(url()).toBe(answer);
      expect(changes()).toEqual(['continue', 'start']);
    },
  );

  it('does not read a link from an address bar that is not the router’s location', async () => {
    window.history.replaceState(null, '', '/sign-up#/continue');
    const host = hostThatLandsLater('/sign-up', 'memory');
    render(
      <Page adapter={host.adapter}>
        <Owner routing='path' />
      </Page>,
    );
    await settle();

    expect(host.asked).toEqual([]);
    expect(changes()).toEqual(['start']);
  });

  it('does not read a link from the address bar in path routing while the router has yet to render that page', async () => {
    const host = hostThatLandsLater('/sign-up/continue/verify', 'history');
    const view = render(
      <Page adapter={host.adapter}>
        <Owner routing='path' />
      </Page>,
    );
    await settle();

    window.history.pushState(null, '', '/sign-up?l.sign-up=continue');
    view.rerender(
      <Page adapter={host.adapter}>
        <Owner routing='path' />
      </Page>,
    );
    expect(shown()).toBe('verify');
    host.land();
    await settle();
    host.land();
    await settle();

    expect(url()).toBe('/sign-up/continue');
    expect(changes()).toEqual(['verify', 'continue']);
  });

  it.each<{ routing: RoutingMode; to: string; lands: string }>([
    { routing: 'virtual', to: '/page?l.sign-up=continue', lands: '/page' },
    { routing: 'path', to: '/sign-up?l.sign-up=continue', lands: '/sign-up/continue' },
    { routing: 'virtual', to: '/sign-up#/continue', lands: '/sign-up' },
    { routing: 'path', to: '/sign-up#/continue?x=1', lands: '/sign-up/continue?x=1' },
  ])(
    'shows a $routing owner its own page for the one commit that cannot see $to, when the router mounts it and writes the address bar as it commits',
    async ({ routing, to, lands }) => {
      const view = render(
        <HostPage at='/home'>
          <p>Home</p>
        </HostPage>,
      );
      await settle();

      view.rerender(
        <HostPage at={to}>
          <Owner routing={routing} />
        </HostPage>,
      );
      await settle();
      expect(url()).toBe(lands);
      view.rerender(
        <HostPage at={lands}>
          <Owner routing={routing} />
        </HostPage>,
      );
      await settle();

      expect(frames().filter(frame => frame !== 'continue')).toEqual(['start']);
      expect(shown()).toBe('continue');
    },
  );
});
