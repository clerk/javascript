import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OwnerRegistryProvider } from '../owner-registry';
import type { RoutingOptions } from '../router-adapter';
import { RoutingConfigProvider } from '../router-adapter';
import { MosaicRoutingScope } from '../routing-scope';
import type { RoutingMode } from '../use-mosaic-location';
import { useRouter, useRouterScope } from '../use-router';

const routes = { start: '', continue: 'continue', verify: 'continue/verify' } as const;

let rendered: Array<string | undefined> = [];

beforeEach(() => {
  rendered = [];
});
afterEach(() => vi.restoreAllMocks());

function Screen() {
  const { route } = useRouter<typeof routes>();
  rendered.push(route);
  return <output>{route}</output>;
}

function Owner({ routing }: { routing: RoutingMode }) {
  const { scope } = useRouterScope(routes, { routing, path: '/sign-up', root: 'start' });
  return (
    <MosaicRoutingScope scope={scope}>
      <Screen />
    </MosaicRoutingScope>
  );
}

async function open(page: string, routing: RoutingMode = 'path', options: RoutingOptions = {}) {
  window.history.replaceState(null, '', page);
  const entries = window.history.length;
  render(
    <RoutingConfigProvider {...options}>
      <OwnerRegistryProvider>
        <Owner routing={routing} />
      </OwnerRegistryProvider>
    </RoutingConfigProvider>,
  );
  await act(async () => {
    await Promise.resolve();
  });
  return { entries };
}

const url = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;

describe('a path-routed scope opened at a URL with a route in its fragment', () => {
  it('moves the route into the pathname and its params into the query, replacing the entry', async () => {
    const { entries } = await open('/sign-up?a=1&b=1#/continue/verify?b=2&c=3');

    expect(url()).toBe('/sign-up/continue/verify?a=1&b=2&c=3');
    expect(window.history.length).toBe(entries);
    expect(screen.getByRole('status')).toHaveTextContent('verify');
  });

  it('renders nothing under the scope until the route has moved', async () => {
    await open('/sign-up#/continue');

    expect(rendered.every(route => route === 'continue')).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent('continue');
  });

  it('moves params alone into the query from a fragment of just a slash', async () => {
    await open('/sign-up#/?redirect_url=%2Fafter');

    expect(window.location.pathname).toBe('/sign-up');
    expect(new URLSearchParams(window.location.search).get('redirect_url')).toBe('/after');
    expect(window.location.hash).toBe('');
    expect(screen.getByRole('status')).toHaveTextContent('start');
  });

  it('hands the merged URL to the host router to replace with', async () => {
    const replace = vi.fn((next: string) => window.history.replaceState(null, '', next));
    await open('/sign-up#/continue?x=1', 'path', { adapter: { replace } });

    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/sign-up/continue?x=1');
    expect(screen.getByRole('status')).toHaveTextContent('continue');
  });

  it('makes no other write while the host router has yet to move the route', async () => {
    const replace = vi.fn();
    await open('/sign-up/nowhere#/continue', 'path', { adapter: { replace } });

    expect(replace.mock.calls).toEqual([['/sign-up/nowhere/continue']]);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it.each(['/sign-up/continue#section', '/sign-up/continue#.sign-up=verify', '/sign-up/continue?x=1'])(
    'leaves %s alone',
    async page => {
      const replaceState = vi.spyOn(window.history, 'replaceState');
      await open(page);

      expect(replaceState).toHaveBeenCalledTimes(1);
      expect(url()).toBe(page);
      expect(rendered).toEqual(expect.arrayContaining(['continue']));
      expect(rendered.every(route => route === 'continue')).toBe(true);
    },
  );
});

describe('a hash-routed scope opened at a URL with a route in its fragment', () => {
  it('leaves the URL alone and reads its own param', async () => {
    await open('/page#/continue?x=1', 'hash');
    expect(url()).toBe('/page#/continue?x=1');
    expect(screen.getByRole('status')).toHaveTextContent('start');
  });

  it('reads its own param as before', async () => {
    await open('/page#.sign-up=continue', 'hash');
    expect(url()).toBe('/page#.sign-up=continue');
    expect(screen.getByRole('status')).toHaveTextContent('continue');
  });
});
