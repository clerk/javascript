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
  it('moves the route into its own hash param and the params into the query, replacing the entry', async () => {
    const { entries } = await open('/page?a=1&b=1#/continue?b=2&c=3', 'hash');

    expect(url()).toBe('/page?a=1&b=2&c=3#.sign-up=continue');
    expect(window.history.length).toBe(entries);
    expect(screen.getByRole('status')).toHaveTextContent('continue');
  });

  it('moves a nested route whole', async () => {
    await open('/page#/continue/verify', 'hash');

    expect(url()).toBe('/page#.sign-up=continue%2Fverify');
    expect(screen.getByRole('status')).toHaveTextContent('verify');
  });

  it('names its param with the hash key prefix', async () => {
    await open('/page#/continue', 'hash', { keyPrefix: { hash: 'clerk' } });

    expect(url()).toBe('/page#clerk.sign-up=continue');
    expect(screen.getByRole('status')).toHaveTextContent('continue');
  });

  it('renders nothing under the scope until the route has moved', async () => {
    await open('/page#/continue', 'hash');

    expect(rendered.every(route => route === 'continue')).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent('continue');
  });

  it('moves params alone into the query from a fragment of just a slash', async () => {
    await open('/page#/?redirect_url=%2Fafter', 'hash');

    expect(url()).toBe('/page?redirect_url=%2Fafter');
    expect(screen.getByRole('status')).toHaveTextContent('start');
  });

  it('hands the converted URL to the host router to replace with', async () => {
    const replace = vi.fn((next: string) => window.history.replaceState(null, '', next));
    await open('/page#/continue?x=1', 'hash', { adapter: { replace } });

    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/page?x=1#.sign-up=continue');
    expect(screen.getByRole('status')).toHaveTextContent('continue');
  });

  it.each(['/page#.sign-up=continue', '/page?x=1#.sign-up=continue&section'])('leaves %s alone', async page => {
    const replaceState = vi.spyOn(window.history, 'replaceState');
    await open(page, 'hash');

    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(url()).toBe(page);
    expect(screen.getByRole('status')).toHaveTextContent('continue');
  });

  it('leaves #section alone', async () => {
    const replaceState = vi.spyOn(window.history, 'replaceState');
    await open('/page#section', 'hash');

    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(url()).toBe('/page#section');
    expect(screen.getByRole('status')).toHaveTextContent('start');
  });
});

describe.each<RoutingMode>(['query', 'virtual'])(
  'a %s-routed scope opened at a URL with a route in its fragment',
  routing => {
    it('leaves the URL alone', async () => {
      const replaceState = vi.spyOn(window.history, 'replaceState');
      await open('/page#/continue?x=1', routing);

      expect(replaceState).toHaveBeenCalledTimes(1);
      expect(url()).toBe('/page#/continue?x=1');
      expect(screen.getByRole('status')).toHaveTextContent('start');
    });
  },
);
