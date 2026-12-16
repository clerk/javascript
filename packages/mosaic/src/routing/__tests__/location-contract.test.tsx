import { logger } from '@clerk/shared/logger';
import { act, cleanup, configure, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentType, ReactNode } from 'react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { normalizeBase } from '../base-path';
import type { SegmentParts } from '../location';
import { OwnerRegistryProvider, useVirtualEntries, useVirtualWrite } from '../owner-registry';
import { RoutingConfigProvider } from '../router-adapter';
import type { MosaicLocationOptions } from '../use-mosaic-location';
import { useRouterScope } from '../use-router';
import type { HostUrl } from '../window-location';
import { markSettled, useWindowUrl } from '../window-location';

// The contract every location mode keeps towards the components above it. A mode plugs in a
// provider, a way to read an entry and a way to write one from outside, the way a host or a modal
// host would. Inherent differences between codecs are declared in `excludes`, so a difference is
// stated here rather than discovered in a review.
interface LocationMode {
  name: string;
  routing: MosaicLocationOptions['routing'];
  Provider: ComponentType<{ initial?: Record<string, SegmentParts>; children: ReactNode }>;
  useEntry: (base: string) => SegmentParts | null;
  useOutsideWrite: () => (base: string, parts: SegmentParts | undefined) => void;
  // Leaving the page and coming back to it. `away` and `back` are handed what unmounts and mounts
  // the owner again, which is what leaving is in virtual mode; a URL mode navigates instead.
  leave: {
    away: (unmount: () => void) => void;
    back: (remount: () => void) => void;
  };
  excludes: {
    // A codec that holds exactly one entry, such as the pathname, cannot host two bases at once.
    severalBases?: boolean;
    // A URL keeps what was written under a base until the host navigates; nothing counts owners,
    // so a base the owner moved away from keeps its entry.
    dropsOnMove?: boolean;
    // Parking keeps a hidden owner's segment in the owner. A URL mode keeps it in the URL instead.
    parks?: boolean;
    // A param mode keeps no entry for a page owner on its root, where the pathname and virtual
    // state keep an empty one.
    rootIsAbsent?: boolean;
    // The hash mode's default slot is the hash itself, so an entry written before mount and a route
    // the hash names are the same thing.
    hashIsTheSlot?: boolean;
  };
}

// A base names a slot: the pathname under it in path mode, and its key everywhere else, with the
// empty base for the page's default slot.
const keyOf = (base: string) => (normalizeBase(base) === '' ? undefined : normalizeBase(base).slice(1));

function VirtualProvider({ initial, children }: { initial?: Record<string, SegmentParts>; children: ReactNode }) {
  const slots = Object.fromEntries(Object.entries(initial ?? {}).map(([base, parts]) => [keyOf(base) ?? '', parts]));
  return (
    <RoutingConfigProvider>
      <OwnerRegistryProvider initial={slots}>{children}</OwnerRegistryProvider>
    </RoutingConfigProvider>
  );
}

function useVirtualOutsideWrite() {
  const write = useVirtualWrite();
  return (base: string, parts: SegmentParts | undefined) => write(keyOf(base) ?? '', parts);
}

const virtual: LocationMode = {
  name: 'virtual',
  routing: 'virtual',
  Provider: VirtualProvider,
  useEntry: base => useVirtualEntries().get(keyOf(base) ?? '') ?? null,
  useOutsideWrite: useVirtualOutsideWrite,
  leave: { away: unmount => unmount(), back: remount => remount() },
  excludes: {},
};

// What a host does: write the URL it wants and tell the page with `popstate`. The URL modes are
// read back here on their own terms rather than through the codecs under test.
const encode = (parts: SegmentParts) => parts.map(encodeURIComponent).join('/');
const decode = (raw: string): SegmentParts => (raw === '' ? [] : raw.split('/').map(decodeURIComponent));
const encodeValue = (parts: SegmentParts) => `/${encode(parts)}`;
const decodeValue = (raw: string): SegmentParts | null => (raw.startsWith('/') ? decode(raw.slice(1)) : null);
const pairsOf = (body: string) => (body === '' ? [] : body.split('&'));
const nameOf = (pair: string) => pair.split('=')[0];
const pairValue = (body: string, name: string) => {
  const pair = pairsOf(body)
    .filter(pair => nameOf(pair) === name)
    .at(-1);
  return pair === undefined || !pair.includes('=') ? undefined : pair.slice(pair.indexOf('=') + 1);
};
const withPair = (body: string, name: string, value: string | undefined) =>
  [...pairsOf(body).filter(pair => nameOf(pair) !== name), ...(value === undefined ? [] : [`${name}=${value}`])].join(
    '&',
  );
const splitHash = (hash: string) =>
  hash.startsWith('/')
    ? { path: hash.split('?')[0], pairs: hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '' }
    : { path: undefined, pairs: hash };
const joinHash = ({ path, pairs }: { path: string | undefined; pairs: string }) =>
  path === undefined ? pairs : pairs === '' ? path : `${path}?${pairs}`;
const pageValue = (parts: SegmentParts | undefined) =>
  parts === undefined || parts.length === 0 ? undefined : encodeValue(parts);
const urlOf = ({ pathname, search, hash }: HostUrl) =>
  `${pathname}${search ? `?${search}` : ''}${hash ? `#${hash}` : ''}`;
const currentUrl = (): HostUrl => ({
  pathname: window.location.pathname,
  search: window.location.search.slice(1),
  hash: window.location.hash.slice(1),
});

function navigate(url: string) {
  window.history.pushState(null, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

interface UrlCarrierSpec {
  entryOf: (url: HostUrl, base: string) => SegmentParts | null;
  urlWith: (url: HostUrl, base: string, parts: SegmentParts | undefined) => string;
}

function urlMode(
  routing: 'path' | 'hash' | 'query',
  { entryOf, urlWith }: UrlCarrierSpec,
  excludes: LocationMode['excludes'],
): LocationMode {
  let before = currentUrl();
  function UrlModeProvider({ initial, children }: { initial?: Record<string, SegmentParts>; children: ReactNode }) {
    useState(() => {
      for (const [base, parts] of Object.entries(initial ?? {})) {
        window.history.replaceState(null, '', urlWith(currentUrl(), base, parts));
      }
      return null;
    });
    return (
      <RoutingConfigProvider>
        <OwnerRegistryProvider>{children}</OwnerRegistryProvider>
      </RoutingConfigProvider>
    );
  }
  return {
    name: routing,
    routing,
    Provider: UrlModeProvider,
    useEntry: base => {
      const url = useWindowUrl(true);
      return url === undefined ? null : entryOf(url, base);
    },
    useOutsideWrite: () => (base, parts) => navigate(urlWith(currentUrl(), base, parts)),
    // Leaving is the host navigating to another page and unmounting the owner; returning is the host
    // navigating back to the owner's page, without its segment, and mounting it again.
    leave: {
      away: unmount =>
        act(() => {
          before = currentUrl();
          navigate('/elsewhere');
          unmount();
        }),
      back: remount =>
        act(() => {
          navigate(urlWith(before, '/user', undefined));
          remount();
        }),
    },
    excludes: { dropsOnMove: true, parks: true, ...excludes },
  };
}

const path = urlMode(
  'path',
  {
    entryOf: ({ pathname }, base) => {
      const root = normalizeBase(base);
      if (pathname === root) {
        return [];
      }
      return pathname.startsWith(`${root}/`) ? decode(pathname.slice(root.length + 1)) : null;
    },
    urlWith: (url, base, parts) =>
      parts === undefined
        ? '/'
        : urlOf({ ...url, pathname: parts.length ? `${normalizeBase(base)}/${encode(parts)}` : normalizeBase(base) }),
  },
  { severalBases: true },
);

const query = urlMode(
  'query',
  {
    entryOf: (url, base) => {
      const value = pairValue(url.search, keyOf(base) ?? 'route');
      return value === undefined ? null : decodeValue(value);
    },
    urlWith: (url, base, parts) =>
      urlOf({ ...url, search: withPair(url.search, keyOf(base) ?? 'route', pageValue(parts)) }),
  },
  { rootIsAbsent: true },
);

const hash = urlMode(
  'hash',
  {
    entryOf: (url, base) => {
      const { path, pairs } = splitHash(url.hash);
      const key = keyOf(base);
      const value = key === undefined ? path : pairValue(pairs, key);
      return value === undefined ? null : decodeValue(value);
    },
    urlWith: (url, base, parts) => {
      const slots = splitHash(url.hash);
      const key = keyOf(base);
      const next =
        key === undefined
          ? { ...slots, path: pageValue(parts) }
          : { ...slots, pairs: withPair(slots.pairs, key, pageValue(parts)) };
      return urlOf({ ...url, hash: joinHash(next) });
    },
  },
  { rootIsAbsent: true, hashIsTheSlot: true },
);

const modes: LocationMode[] = [virtual, path, hash, query];

const flush = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

const withHashRoute = (url: HostUrl, parts: SegmentParts) =>
  urlOf({ ...url, hash: joinHash({ ...splitHash(url.hash), path: encodeValue(parts) }) });

beforeEach(() => {
  markSettled();
  window.history.replaceState(null, '', '/');
});

const routes = {
  index: '',
  security: 'security',
  statement: 'billing/statement/:statementId',
} as const;

const otherRoutes = {
  general: 'general',
  members: 'members',
} as const;

afterEach(() => cleanup());

describe.each(modes)('$name location', mode => {
  describe.each([{ strict: false }, { strict: true }])('strict mode: $strict', ({ strict }) => {
    beforeEach(() => configure({ reactStrictMode: strict }));
    afterEach(() => configure({ reactStrictMode: false }));

    const slot = (base: string) => (mode.routing === 'path' ? { path: base } : { routingKey: keyOf(base) });
    const rootEntry = mode.excludes.rootIsAbsent ? null : [];
    const defaultBase = mode.routing === 'path' ? '/user' : '';

    function Owner({ path = '/user', seen }: { path?: string; seen?: Array<string | undefined> }) {
      const { route, go } = useRouterScope(routes, { routing: mode.routing, ...slot(path), root: 'index' });
      seen?.push(route);
      return (
        <>
          <output data-testid={`route${path}`}>{route}</output>
          <button
            type='button'
            onClick={() => go('security')}
          >
            Go to security {path}
          </button>
        </>
      );
    }

    function OtherOwner({ path = '/user' }: { path?: string }) {
      const { route, go } = useRouterScope(otherRoutes, { routing: mode.routing, ...slot(path), root: 'general' });
      return (
        <>
          <output data-testid={`other${path}`}>{route}</output>
          <button
            type='button'
            onClick={() => go('members')}
          >
            Go to members {path}
          </button>
        </>
      );
    }

    function Entry({ base = '/user' }: { base?: string }) {
      return <output data-testid={`entry${base}`}>{JSON.stringify(mode.useEntry(base))}</output>;
    }

    function Outside({ base = '/user', parts }: { base?: string; parts: SegmentParts | undefined }) {
      const write = mode.useOutsideWrite();
      return (
        <button
          type='button'
          onClick={() => write(base, parts)}
        >
          Write {base} {JSON.stringify(parts ?? null)}
        </button>
      );
    }

    function Page({ initial, children }: { initial?: Record<string, SegmentParts>; children: ReactNode }) {
      return <mode.Provider initial={initial}>{children}</mode.Provider>;
    }

    const route = (path = '/user') => screen.getByTestId(`route${path}`).textContent;
    const other = (path = '/user') => screen.getByTestId(`other${path}`).textContent;
    const entry = (base = '/user') => JSON.parse(screen.getByTestId(`entry${base}`).textContent ?? 'null');
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

    it('shows the root on a fresh mount and writes nothing', () => {
      render(
        <Page>
          <Owner />
          <Entry />
        </Page>,
      );
      expect(route()).toBe('index');
      expect(entry()).toBeNull();
    });

    it('reflects a navigation in the route and the entry', () => {
      render(
        <Page>
          <Owner />
          <Entry />
        </Page>,
      );
      click('Go to security /user');
      expect(route()).toBe('security');
      expect(entry()).toEqual(['security']);
    });

    it('refuses a param value with a slash, which would read back as two parts', () => {
      const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
      expect(openStatement('st/1')).toEqual({ shown: 'index', entry: null });
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('a param cannot hold a slash'));
      warn.mockRestore();
    });

    it('round-trips any other param value through the entry', () => {
      const value = 'a %25 c+d&e=f#g?h é';
      expect(openStatement(value)).toEqual({ shown: value, entry: ['billing', 'statement', value] });
    });

    function openStatement(value: string) {
      function Statement() {
        const { route, params, go } = useRouterScope(routes, {
          routing: mode.routing,
          ...slot('/user'),
          root: 'index',
        });
        return (
          <>
            <output data-testid='statement'>{route === 'statement' ? params.statementId : route}</output>
            <button
              type='button'
              onClick={() => go('statement', { statementId: value })}
            >
              Open statement
            </button>
          </>
        );
      }
      render(
        <Page>
          <Statement />
          <Entry />
        </Page>,
      );
      click('Open statement');
      return { shown: screen.getByTestId('statement').textContent, entry: entry() };
    }

    it('reports an entry written before mount as its first route', () => {
      const seen: Array<string | undefined> = [];
      render(
        <Page initial={{ '/user': ['security'] }}>
          <Owner seen={seen} />
          <Entry />
        </Page>,
      );
      expect(seen.find(name => name !== undefined)).toBe('security');
      expect(entry()).toEqual(['security']);
    });

    it('redirects an unknown segment to the fallback, every time it is written', () => {
      const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
      render(
        <Page initial={{ '/user': ['nowhere'] }}>
          <Owner />
          <Entry />
          <Outside parts={['nowhere']} />
        </Page>,
      );
      expect(route()).toBe('index');
      expect(entry()).toEqual(rootEntry);

      click('Write /user ["nowhere"]');
      expect(route()).toBe('index');
      expect(entry()).toEqual(rootEntry);
      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });

    it('follows a write from outside to its own base and ignores other bases', () => {
      render(
        <Page>
          <Owner />
          <Entry />
          <Outside parts={['security']} />
          <Outside
            base='/organization'
            parts={['members']}
          />
        </Page>,
      );
      click('Write /organization ["members"]');
      expect(route()).toBe('index');

      click('Write /user ["security"]');
      expect(route()).toBe('security');
    });

    it('starts fresh after leaving and returning', () => {
      const view = render(
        <Page>
          <Owner />
          <Entry />
        </Page>,
      );
      click('Go to security /user');
      expect(route()).toBe('security');

      mode.leave.away(() =>
        view.rerender(
          <Page>
            <Entry />
          </Page>,
        ),
      );
      mode.leave.back(() =>
        view.rerender(
          <Page>
            <Owner />
            <Entry />
          </Page>,
        ),
      );
      expect(route()).toBe('index');
      expect(entry()).toBeNull();
    });

    it('drops an entry written before mount once the owner leaves', () => {
      const view = render(
        <Page initial={{ '/user': ['security'] }}>
          <Owner />
          <Entry />
        </Page>,
      );
      expect(route()).toBe('security');

      mode.leave.away(() =>
        view.rerender(
          <Page initial={{ '/user': ['security'] }}>
            <Entry />
          </Page>,
        ),
      );
      expect(entry()).toBeNull();
    });

    function MovingTree({ path }: { path: string }) {
      return (
        <Page>
          <Owner path={path} />
          <Entry />
          <Entry base='/account' />
        </Page>
      );
    }

    it('starts on the root after moving to another base', () => {
      const view = render(<MovingTree path='/user' />);
      click('Go to security /user');
      expect(route()).toBe('security');

      view.rerender(<MovingTree path='/account' />);
      expect(route('/account')).toBe('index');
      expect(entry('/account')).toBeNull();
    });

    it.skipIf(mode.excludes.dropsOnMove)('leaves nothing behind under the base it moved away from', () => {
      const view = render(<MovingTree path='/user' />);
      click('Go to security /user');

      view.rerender(<MovingTree path='/account' />);
      expect(entry()).toBeNull();
    });

    it('shows the root after an outside clear while mounted', () => {
      render(
        <Page initial={{ '/user': ['security'] }}>
          <Owner />
          <Entry />
          <Outside parts={undefined} />
        </Page>,
      );
      expect(route()).toBe('security');

      click('Write /user null');
      expect(route()).toBe('index');
      expect(entry()).toBeNull();
    });

    // Needs React 19.2's Activity: a parked owner's effects stop and its state survives, and on
    // resume it restores its segment unless the base was written meanwhile. React 18 has no way to
    // produce that cycle, so this waits for a React 19 test project.
    it.skipIf(mode.excludes.parks).todo('comes back where it was after being parked and resumed');

    it('lets an outside writer clear the entry after the owner navigated', () => {
      render(
        <Page>
          <Owner />
          <Entry />
          <Outside parts={undefined} />
        </Page>,
      );
      click('Go to security /user');
      click('Write /user null');
      expect(route()).toBe('index');
      expect(entry()).toBeNull();
    });

    it('shows a page written just before the owner is replaced in the same commit', () => {
      function Replaceable({ generation }: { generation: number }) {
        const write = mode.useOutsideWrite();
        return (
          <>
            <button
              type='button'
              onClick={() => write('/user', ['security'])}
            >
              Write then replace
            </button>
            <Owner key={generation} />
          </>
        );
      }
      function Tree({ generation }: { generation: number }) {
        return (
          <Page>
            <Replaceable generation={generation} />
            <Entry />
          </Page>
        );
      }
      const view = render(<Tree generation={1} />);
      click('Go to security /user');

      act(() => {
        fireEvent.click(screen.getByRole('button', { name: 'Write then replace' }));
        view.rerender(<Tree generation={2} />);
      });

      expect(route()).toBe('security');
      expect(entry()).toEqual(['security']);
    });

    it('lets two owners of one base agree on the base, so neither can loop the other, and warns that they share it', () => {
      const warn = vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});
      render(
        <Page initial={{ '/user': ['nowhere'] }}>
          <Owner />
          <OtherOwner />
          <Entry />
        </Page>,
      );
      expect(route()).toBe('index');
      expect(other()).toBe('general');
      expect(entry()).toEqual(rootEntry);

      click('Go to security /user');
      expect(entry()).toEqual(rootEntry);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('on this page share'));
      warn.mockRestore();
    });

    it('opens on the route the default slot of the hash names, as Clerk writes it', async () => {
      window.history.replaceState(null, '', '/user?a=1#/security');
      render(
        <Page>
          <Owner path={defaultBase} />
          <Entry base={defaultBase} />
        </Page>,
      );
      await flush();
      expect(route(defaultBase)).toBe('security');
      expect(entry(defaultBase)).toEqual(['security']);
    });

    it("moves the hash's params into the query and keeps every other param", async () => {
      window.history.replaceState(null, '', '/user?a=1&b=2#/security?redirect_url=x');
      render(
        <Page>
          <Owner path={defaultBase} />
        </Page>,
      );
      await flush();
      expect(route(defaultBase)).toBe('security');
      const params = new URLSearchParams(window.location.search);
      expect([params.get('a'), params.get('b'), params.get('redirect_url')]).toEqual(['1', '2', 'x']);
      expect(window.location.hash.includes('redirect_url')).toBe(false);
    });

    it.skipIf(mode.excludes.hashIsTheSlot)(
      'follows a route in the hash it mounts with over the entry it has',
      async () => {
        window.history.replaceState(null, '', '/user#/billing/statement/s1');
        render(
          <Page initial={{ [defaultBase]: ['security'] }}>
            <Owner path={defaultBase} />
            <Entry base={defaultBase} />
          </Page>,
        );
        await flush();
        expect(route(defaultBase)).toBe('statement');
        expect(entry(defaultBase)).toEqual(['billing', 'statement', 's1']);
        expect(window.location.hash).toBe('');
      },
    );

    it('follows a route in the hash that arrives after mount, over the entry it has', async () => {
      window.history.replaceState(null, '', '/user');
      render(
        <Page>
          <Owner path={defaultBase} />
          <Entry base={defaultBase} />
        </Page>,
      );
      await flush();
      click(`Go to security ${defaultBase}`.trim());
      act(() => navigate(withHashRoute(currentUrl(), ['billing', 'statement', 's1'])));
      await flush();
      expect(entry(defaultBase)).toEqual(['billing', 'statement', 's1']);
    });

    it.skipIf(mode.excludes.severalBases)('keeps owners of different bases independent', () => {
      render(
        <Page>
          <Owner />
          <OtherOwner path='/organization' />
          <Entry />
          <Entry base='/organization' />
        </Page>,
      );
      click('Go to security /user');
      click('Go to members /organization');
      expect(route()).toBe('security');
      expect(other('/organization')).toBe('members');
      expect(entry()).toEqual(['security']);
      expect(entry('/organization')).toEqual(['members']);
    });
  });
});
