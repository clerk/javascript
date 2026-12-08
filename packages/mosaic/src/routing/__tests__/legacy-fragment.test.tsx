import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { defineModalSurface } from '../../modals/define-modal-surface';
import type { RoutingMode } from '../use-mosaic-location';
import {
  changes,
  frames,
  open,
  Owner,
  Page,
  read,
  ReadsParam,
  settle,
  shown,
  startEachTestOnASettledPage,
  url,
  warnings,
} from './link-harness';

startEachTestOnASettledPage();

const MODES: RoutingMode[] = ['virtual', 'query', 'hash', 'path'];

const modal = defineModalSurface({
  id: 'stub',
  variant: 'card',
  load: () => Promise.resolve({ default: () => <h2>Stub modal</h2> }),
});

const goBack = () =>
  act(async () => {
    const moved = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    window.history.back();
    await moved;
  });

describe('the route and params in a legacy fragment', () => {
  it.each<{ routing: RoutingMode; lands: string }>([
    { routing: 'virtual', lands: '/sign-up?a=1&b=2&c=3' },
    { routing: 'query', lands: '/sign-up?a=1&b=2&c=3&.sign-up=continue%2Fverify' },
    { routing: 'hash', lands: '/sign-up?a=1&b=2&c=3#.sign-up=continue%2Fverify' },
    { routing: 'path', lands: '/sign-up/continue/verify?a=1&b=2&c=3' },
  ])(
    'move into a $routing owner’s own form of the route and into the query, over the query’s params of the same name',
    async ({ routing, lands }) => {
      await open('/sign-up?a=1&b=1#/continue/verify?b=2&c=3', <Owner routing={routing} />);

      expect(url()).toBe(lands);
      expect(changes()).toEqual(['verify']);
    },
  );

  it.each([
    { page: '/sign-up?tag=a&tag=b#/continue?x=1', lands: '/sign-up/continue?tag=a&tag=b&x=1' },
    { page: '/sign-up?x=1#/continue?tag=a&tag=b', lands: '/sign-up/continue?x=1&tag=a&tag=b' },
    { page: '/sign-up?tag=a&tag=b#/continue?tag=c', lands: '/sign-up/continue?tag=c' },
    { page: '/sign-up?tag=a&tag=b#/?tag=c&tag=d', lands: '/sign-up?tag=c&tag=d' },
  ])('keep every value of a repeated key at $page', async ({ page, lands }) => {
    await open(page, <Owner routing='path' />);

    expect(url()).toBe(lands);
  });

  it.each(MODES)(
    'are in the query a %s owner reads from the commit that shows the route, before they are moved there',
    async routing => {
      await open(
        '/sign-up?a=1&b=1#/continue?b=2',
        <Owner routing={routing}>
          <ReadsParam name='b' />
        </Owner>,
      );

      expect(read()).toEqual(['2']);
    },
  );

  it('are not in the query an owner reads on a page outside its path', async () => {
    await open(
      '/page?b=1#/continue?b=2',
      <Owner routing='hash'>
        <ReadsParam name='b' />
      </Owner>,
    );

    expect(read()).toEqual(['1']);
  });

  it.each<RoutingMode>(['path', 'hash'])('are not what Back returns a %s owner’s page to', async routing => {
    window.history.pushState(null, '', '/home');
    window.history.pushState(null, '', '/sign-up#/continue?x=1');
    render(
      <Page>
        <Owner routing={routing} />
      </Page>,
    );
    await settle();
    expect(url()).not.toContain('#/');

    await goBack();

    expect(url()).toBe('/home');
  });

  it('leave a path-routed owner on the route its pathname names when the fragment has params alone', async () => {
    await open('/sign-up/continue#/?redirect_url=%2Fafter', <Owner routing='path' />);

    expect(url()).toBe('/sign-up/continue?redirect_url=%2Fafter');
    expect(changes()).toEqual(['continue']);
  });

  it.each<{ routing: RoutingMode; lands: string }>([
    { routing: 'path', lands: '/sign-up?x=1' },
    { routing: 'hash', lands: '/sign-up?x=1#.sign-up=' },
  ])(
    'show the root of a $routing owner that does not have the route, and keep the params, in one replace',
    async ({ routing, lands }) => {
      const { replaceState } = await open('/sign-up#/nowhere?x=1', <Owner routing={routing} />);

      expect(url()).toBe(lands);
      expect(replaceState).toHaveBeenCalledTimes(1);
      expect(changes()).toEqual(['start']);
    },
  );

  it.each<{ routing: RoutingMode; lands: string }>([
    { routing: 'virtual', lands: '/sign-up?a=1&x=1' },
    { routing: 'path', lands: '/sign-up/continue?a=1&x=1' },
  ])('open on a $routing owner when the fragment arrives after the page has loaded', async ({ routing, lands }) => {
    await open('/sign-up?a=1', <Owner routing={routing} />);
    expect(shown()).toBe('start');

    act(() => {
      window.history.replaceState(null, '', '/sign-up?a=1#/continue?x=1');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await settle();

    expect(url()).toBe(lands);
    expect(shown()).toBe('continue');
  });
});

describe('a fragment and a link in one URL', () => {
  it.each<{ routing: RoutingMode; lands: string }>([
    { routing: 'virtual', lands: '/sign-up?x=1' },
    { routing: 'path', lands: '/sign-up/continue/verify?x=1' },
    { routing: 'hash', lands: '/sign-up?x=1#.sign-up=continue%2Fverify' },
  ])(
    'open the link that names the $routing owner, and still move the fragment’s params',
    async ({ routing, lands }) => {
      await open('/sign-up?l.sign-up=continue%2Fverify#/continue?x=1', <Owner routing={routing} />);

      expect(url()).toBe(lands);
      expect(changes()).toEqual(['verify']);
    },
  );

  it('drop a link the fragment carries in its params', async () => {
    await open('/sign-up#/continue?l.sign-up=continue%2Fverify&x=1', <Owner routing='virtual' />);

    expect(url()).toBe('/sign-up?x=1');
    expect(shown()).toBe('continue');
  });
});

describe('a fragment that is not a legacy route for the owner', () => {
  it.each<{ routing: RoutingMode; page: string }>([
    { routing: 'path', page: '/sign-up/continue#section' },
    { routing: 'hash', page: '/sign-up?x=1#.sign-up=continue&section' },
  ])('is left alone at $page', async ({ routing, page }) => {
    const { replaceState } = await open(page, <Owner routing={routing} />);

    expect(replaceState).not.toHaveBeenCalled();
    expect(url()).toBe(page);
    expect(shown()).toBe('continue');
  });

  it.each(MODES)('is left alone, with no warning, by a %s owner on a page outside its path', async routing => {
    const { replaceState } = await open('/register#/continue?x=1', <Owner routing={routing} />);

    expect(replaceState).not.toHaveBeenCalled();
    expect(url()).toBe('/register#/continue?x=1');
    expect(changes()).toEqual(['start']);
    expect(warnings().filter(warning => warning.includes('#'))).toEqual([]);
  });

  it('is left to a host hash router, even when it spells a route of owners at other paths', async () => {
    const { replaceState } = await open(
      '/#/continue',
      <>
        {MODES.map(routing => (
          <Owner
            key={routing}
            routing={routing}
            path={`/${routing}`}
          />
        ))}
      </>,
    );

    expect(replaceState).not.toHaveBeenCalled();
    expect(url()).toBe('/#/continue');
    expect(MODES.flatMap(routing => changes(`/${routing}`))).toEqual(['start', 'start', 'start', 'start']);
    expect(warnings().filter(warning => warning.includes('#'))).toEqual([]);
  });

  it('is never a modal’s, on a page under the modal’s own path', async () => {
    const { replaceState } = await open(
      '/modal/stub#/continue',
      <modal.Host>
        <p>Page</p>
      </modal.Host>,
      { modals: 'hash' },
    );

    expect(replaceState).not.toHaveBeenCalled();
    expect(url()).toBe('/modal/stub#/continue');
  });
});

describe('the owners a legacy fragment opens', () => {
  it('are the one whose path the page is under, and no other owner on the page', async () => {
    await open(
      '/sign-up#/continue',
      <>
        <Owner
          routing='hash'
          path='/user'
        />
        <Owner routing='virtual' />
      </>,
    );

    expect(url()).toBe('/sign-up');
    expect(changes('/sign-up')).toEqual(['continue']);
    expect(frames('/user')).not.toContain('continue');
    expect(warnings()).toEqual([]);
  });

  it('are every owner whose path the page is under, with one warning, when their paths are nested', async () => {
    const { replaceState } = await open(
      '/sign-up/verify#/continue?x=1',
      <>
        <Owner routing='virtual' />
        <Owner
          routing='query'
          path='/sign-up/verify'
        />
      </>,
    );

    expect(changes('/sign-up')).toEqual(['continue']);
    expect(changes('/sign-up/verify')).toEqual(['continue']);
    expect(url()).toBe('/sign-up/verify?x=1&.sign-up.verify=continue');
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(warnings()).toEqual([expect.stringContaining('more than one component')]);
  });
});
