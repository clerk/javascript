import { logger } from '@clerk/shared/logger';
import { act, render, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useLayoutEffect } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MosaicLocation } from '../location';
import { OwnerRegistryProvider } from '../owner-registry';
import type { RouterAdapter, RoutingOptions } from '../router-adapter';
import { RoutingConfigProvider } from '../router-adapter';
import type { MosaicLocationOptions } from '../use-mosaic-location';
import { useMosaicLocation, useSlot } from '../use-mosaic-location';
import { markSettled } from '../window-location';

beforeEach(() => {
  markSettled();
  window.history.replaceState(null, '', '/');
});
afterEach(() => vi.restoreAllMocks());

const warnings = () => vi.spyOn(logger, 'warnOnce').mockImplementation(() => {});

function wrapperWith(routing: RoutingOptions = {}) {
  return ({ children }: { children: ReactNode }) => (
    <RoutingConfigProvider {...routing}>
      <OwnerRegistryProvider>{children}</OwnerRegistryProvider>
    </RoutingConfigProvider>
  );
}

function useLocationAt(options: MosaicLocationOptions) {
  const location = useMosaicLocation(useSlot(options));
  return { location, parts: location.useSegmentParts() };
}

function renderLocation(options: MosaicLocationOptions, routing?: RoutingOptions) {
  return renderHook(() => useLocationAt(options), { wrapper: wrapperWith(routing) });
}

const url = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;
const at = (next: string) => window.history.replaceState(null, '', next);
const awkward = ['100%', 'two words', 'a+b', 'a&b', 'a=b', 'a#b', 'a?b', 'åäö', '%2F', 'a%2Fb'];

interface CarrierCase {
  name: string;
  options: MosaicLocationOptions;
  // A URL with the entry ['billing', 'st/1'], and other things the host keeps.
  seeded: string;
  // The same URL with the entry written as ['security'].
  written: string;
  // The same URL with the entry cleared.
  cleared: string;
  // A URL whose entry has a malformed escape, and the parts it reads as.
  malformed: string;
  malformedParts: string[];
  // A URL without an entry for the location.
  elsewhere: string;
}

const codecs: CarrierCase[] = [
  {
    name: 'path',
    options: { routing: 'path', path: '/user' },
    seeded: '/user/billing/st%201?q=a+b#top',
    written: '/user/security?q=a+b#top',
    cleared: '/user?q=a+b#top',
    malformed: '/user/%E0%A4%A',
    malformedParts: [],
    elsewhere: '/users/security',
  },
  {
    name: 'keyed query',
    options: { routing: 'query', routingKey: 'user' },
    seeded: '/page?q=a+b&user=/billing/st%201&z#top',
    written: '/page?q=a+b&user=/security&z#top',
    cleared: '/page?q=a+b&z#top',
    malformed: '/page?user=/%E0%A4%A',
    malformedParts: ['\uFFFD%A'],
    elsewhere: '/page?users=/security&user=security',
  },
  {
    name: 'default query',
    options: { routing: 'query' },
    seeded: '/page?q=a+b&route=/billing/st%201&z#top',
    written: '/page?q=a+b&route=/security&z#top',
    cleared: '/page?q=a+b&z#top',
    malformed: '/page?route=/%E0%A4%A',
    malformedParts: ['\uFFFD%A'],
    elsewhere: '/page?routes=/security&route=account/login',
  },
  {
    name: 'keyed hash',
    options: { routing: 'hash', routingKey: 'user' },
    seeded: '/page?q=a+b#top&user=/billing/st%201&z',
    written: '/page?q=a+b#top&user=/security&z',
    cleared: '/page?q=a+b#top&z',
    malformed: '/page#user=/%E0%A4%A',
    malformedParts: ['\uFFFD%A'],
    elsewhere: '/page#user=security',
  },
  {
    name: 'default hash',
    options: { routing: 'hash' },
    seeded: '/page?q=a+b#/billing/st%201?user=/members',
    written: '/page?q=a+b#/security?user=/members',
    cleared: '/page?q=a+b#user=/members',
    malformed: '/page#/%E0%A4%A',
    malformedParts: [],
    elsewhere: '/page#security',
  },
];

describe.each(codecs)(
  '$name location',
  ({ options, seeded, written, cleared, malformed, malformedParts, elsewhere }) => {
    it('reads its entry from the URL', () => {
      at(seeded);
      const { result } = renderLocation(options);
      expect(result.current.parts).toEqual(['billing', 'st 1']);
    });

    it('reads no entry where the URL has none for its base', () => {
      at(elsewhere);
      const { result } = renderLocation(options);
      expect(result.current.parts).toBeUndefined();
    });

    it('reads a malformed escape without throwing', () => {
      at(malformed);
      const { result } = renderLocation(options);
      expect(result.current.parts).toEqual(malformedParts);
    });

    it('pushes a write and keeps the rest of the URL', () => {
      at(seeded);
      const { result } = renderLocation(options);
      const length = window.history.length;

      act(() => result.current.location.write(['security']));

      expect(url()).toBe(written);
      expect(window.history.length).toBe(length + 1);
      expect(result.current.parts).toEqual(['security']);
    });

    it('replaces when asked to', () => {
      at(seeded);
      const { result } = renderLocation(options);
      const length = window.history.length;

      act(() => result.current.location.write(['security'], { replace: true }));

      expect(url()).toBe(written);
      expect(window.history.length).toBe(length);
    });

    it('clears by replacing', () => {
      at(seeded);
      const { result } = renderLocation(options);
      const length = window.history.length;

      act(() => result.current.location.clear());

      expect(url()).toBe(cleared);
      expect(window.history.length).toBe(length);
    });

    it.each(awkward)('round-trips %j as one part', value => {
      const { result } = renderLocation(options);

      act(() => result.current.location.write(['billing', value]));

      expect(result.current.parts).toEqual(['billing', value]);
    });

    it('follows the browser going back', () => {
      at(seeded);
      const { result } = renderLocation(options);

      act(() => {
        at(written);
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      expect(result.current.parts).toEqual(['security']);
    });

    it('keeps the same parts while its entry is unchanged', () => {
      at(seeded);
      const { result } = renderLocation(options);
      const first = result.current.parts;

      act(() => {
        window.history.pushState(null, '', `${seeded}x`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      expect(result.current.parts).toBe(first);
    });

    it('leaves the URL alone when owned and released', () => {
      at(seeded);
      const { result } = renderLocation(options);
      act(() => result.current.location.own()());
      expect(url()).toBe(seeded);
    });

    it('renders no entry on the server without an adapter', () => {
      at(seeded);
      function Probe() {
        const location = useMosaicLocation(useSlot(options));
        return <output>{JSON.stringify(location.useSegmentParts() ?? null)}</output>;
      }
      expect(renderToString(wrapperWith()({ children: <Probe /> }))).toContain('<output>null</output>');
    });
  },
);

describe('the pathname', () => {
  it('refuses a slash inside a part, which would read back as two parts', () => {
    const warn = warnings();
    at('/user/security');
    const { result } = renderLocation({ routing: 'path', path: '/user' });
    act(() => result.current.location.write(['billing', 'st/1']));
    expect(url()).toBe('/user/security');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('a part cannot hold a slash'));
  });
});

describe.each(['query', 'hash'] as const)('a %s slot', routing => {
  const seed = (value: string) => at(routing === 'query' ? `/page?user=${value}` : `/page#user=${value}`);
  const keyed: MosaicLocationOptions = { routing, routingKey: 'user' };

  it('reads its value as a form value, so a plus sign is a space', () => {
    seed('/organization/general');
    expect(renderLocation(keyed).result.current.parts).toEqual(['organization', 'general']);
    seed('/two+words');
    expect(renderLocation(keyed).result.current.parts).toEqual(['two words']);
  });

  it('reads a value whose slashes were encoded, as URLSearchParams writes it', () => {
    seed('%2Forganization%2Fgeneral');
    expect(renderLocation(keyed).result.current.parts).toEqual(['organization', 'general']);
  });

  it('refuses an empty part, which would read back as a doubled slash', () => {
    const warn = warnings();
    seed('/security');
    const { result } = renderLocation(keyed);

    act(() => result.current.location.write(['billing', '']));

    expect(result.current.parts).toEqual(['security']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('an empty part'));
  });

  it('refuses a slash inside a part, which would read back as two parts', () => {
    const warn = warnings();
    seed('/security');
    const { result } = renderLocation(keyed);

    act(() => result.current.location.write(['billing', 'st/1']));

    expect(result.current.parts).toEqual(['security']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('a part cannot hold a slash'));
  });

  it('encodes a part once, and the platform decodes it once', () => {
    seed('/security');
    const { result } = renderLocation(keyed);

    act(() => result.current.location.write(['billing', 'a b&c=d#e+f%']));

    expect(url()).toContain('user=/billing/a%20b%26c%3Dd%23e%2Bf%25');
    expect(result.current.parts).toEqual(['billing', 'a b&c=d#e+f%']);
  });

  it('leaves no entry at the root of a page owner, and keeps one for a modal, whose entry keeps it open', () => {
    seed('/security');
    const page = renderLocation(keyed);
    act(() => page.result.current.location.write([]));
    expect(url()).toBe('/page');
    expect(page.result.current.parts).toBeUndefined();

    const modal = renderLocation({ ...keyed, modal: true });
    act(() => modal.result.current.location.write([]));
    expect(url()).toBe(routing === 'query' ? '/page?user=/' : '/page#user=/');
    expect(modal.result.current.parts).toEqual([]);
  });
});

describe('the default hash slot', () => {
  it('reads its path like a pathname, so a plus sign stays one', () => {
    at('/page#/two+words');
    expect(renderLocation({ routing: 'hash' }).result.current.parts).toEqual(['two+words']);
  });

  it('keeps the root of a page owner out of the hash, and the keyed entries in it', () => {
    at('/page#/security?billing=/plans');
    const { result } = renderLocation({ routing: 'hash' });

    act(() => result.current.location.write([]));

    expect(url()).toBe('/page#billing=/plans');
    expect(result.current.parts).toBeUndefined();
  });

  it('keeps an anchor beside its entry, and gives it back when the entry goes', () => {
    at('/page#section');
    const { result } = renderLocation({ routing: 'hash' });
    expect(result.current.parts).toBeUndefined();

    act(() => result.current.location.write(['security']));
    expect(url()).toBe('/page#/security?section');

    act(() => result.current.location.clear());
    expect(url()).toBe('/page#section');
  });
});

describe('the slot', () => {
  it('takes the query param of the component without a routingKey from the provider', () => {
    at('/?app=/security&route=/members');
    const { result } = renderLocation({ routing: 'query' }, { queryParam: 'app' });
    expect(result.current.parts).toEqual(['security']);
  });

  it('warns about a query param it cannot use and keeps the default', () => {
    const warn = warnings();
    at('/?route=/security');
    const { result } = renderLocation({ routing: 'query' }, { queryParam: 'redirect_url' });
    expect(result.current.parts).toEqual(['security']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('routing.queryParam "redirect_url"'));
  });

  it.each(['redirect_url', 'email_address', '__clerk_x', 'a b', '.x', '-x', 'route'])(
    'warns about routingKey %j and uses the default slot',
    routingKey => {
      const warn = warnings();
      at('/?route=/security');
      const { result } = renderLocation({ routing: 'query', routingKey, name: 'UserProfile' });
      expect(result.current.parts).toEqual(['security']);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(`UserProfile ignores routingKey "${routingKey}"`));
    },
  );

  it('warns about a path outside path routing, and a routingKey inside it', () => {
    const warn = warnings();
    renderLocation({ routing: 'hash', path: '/user', name: 'UserProfile' });
    renderLocation({ routing: 'path', path: '/user', routingKey: 'user', name: 'UserProfile' });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('UserProfile has path "/user" in hash routing'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('UserProfile has routingKey "user" in path routing'));
  });

  it('keeps two keys in one query string apart', () => {
    const { result } = renderHook(
      () => [
        useLocationAt({ routing: 'query', routingKey: 'user' }),
        useLocationAt({ routing: 'query', routingKey: 'org' }),
      ],
      { wrapper: wrapperWith() },
    );
    act(() => result.current[0]?.location.write(['security']));
    act(() => result.current[1]?.location.write(['members']));
    act(() => result.current[0]?.location.clear());

    expect(url()).toBe('/?org=/members');
    expect(result.current[0]?.parts).toBeUndefined();
    expect(result.current[1]?.parts).toEqual(['members']);
  });
});

describe('the base', () => {
  it('reads the pathname exactly at the base as the empty entry, and writes it for no parts', () => {
    at('/user?q=1');
    const { result } = renderLocation({ routing: 'path', path: '/user/' });
    expect(result.current.parts).toEqual([]);

    act(() => result.current.location.write(['security']));
    act(() => result.current.location.write([]));
    expect(url()).toBe('/user?q=1');
  });

  it('writes the root pathname for no parts under the root', () => {
    at('/security');
    const { result } = renderLocation({ routing: 'path', path: '/' });
    expect(result.current.parts).toEqual(['security']);

    act(() => result.current.location.write([]));
    expect(url()).toBe('/');
  });

  it('matches a base with spaces against its encoded form', () => {
    at('/my%20profile/security');
    const { result } = renderLocation({ routing: 'path', path: '/my profile' });
    expect(result.current.parts).toEqual(['security']);
  });

  it('matches a base with characters a browser leaves raw in a pathname', () => {
    at('/org:x/a+b/security');
    const { result } = renderLocation({ routing: 'path', path: '/org:x/a+b' });
    expect(result.current.parts).toEqual(['security']);

    act(() => result.current.location.write(['general']));
    expect(url()).toBe('/org:x/a+b/general');
  });

  it('reads one trailing slash as the same pathname', () => {
    at('/user/security/');
    const { result } = renderLocation({ routing: 'path', path: '/user' });
    expect(result.current.parts).toEqual(['security']);

    at('/user/');
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.parts).toEqual([]);
  });

  it('refuses a part of . or .. in the pathname, which would leave the segment', () => {
    const warn = warnings();
    at('/user/security');
    const { result } = renderLocation({ routing: 'path', path: '/user' });

    act(() => result.current.location.write(['billing', '..']));
    act(() => result.current.location.write(['.']));

    expect(url()).toBe('/user/security');
    expect(result.current.parts).toEqual(['security']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"billing/.." was not navigated to'));
  });

  it.each([[['billing', '']], [['', 'billing']], [['billing', '', 'x']]])(
    'refuses the empty part in %j in the pathname, which reads back as a doubled or trailing slash',
    parts => {
      const warn = warnings();
      at('/user/security');
      const { result } = renderLocation({ routing: 'path', path: '/user' });

      act(() => result.current.location.write(parts));

      expect(url()).toBe('/user/security');
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('an empty part'));
    },
  );

  it('refuses a leading empty part under the root, which would write a pathname naming another host', () => {
    const warn = warnings();
    at('/security');
    const { result } = renderLocation({ routing: 'path', path: '/' });

    act(() => result.current.location.write(['', 'evil.com']));

    expect(url()).toBe('/security');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"/evil.com" was not navigated to: an empty part'));
  });

  it('warns once for a base the pathname cannot hold', () => {
    const warn = warnings();
    renderLocation({ routing: 'path', path: '/a?b' });
    renderLocation({ routing: 'path', path: '/user/../x' });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"/a?b" cannot be routed under'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"/user/../x" cannot be routed under'));
  });
});

describe('on a page whose pathname starts with //', () => {
  const page = (rest: string) => `${window.location.origin}//evil.com/x${rest}`;

  it.each(['query', 'hash'] as const)('refuses a %s write that would leave the origin', routing => {
    const warn = warnings();
    at(page(''));
    const { result } = renderLocation({ routing, routingKey: 'user' });

    act(() => result.current.location.write(['security']));

    expect(url()).toBe('//evil.com/x');
    expect(result.current.parts).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('resolves to another origin'));
  });

  it.each([
    ['query', '?user=/security'],
    ['hash', '#user=/security'],
  ] as const)('refuses a %s clear rather than throwing', (routing, entry) => {
    const warn = warnings();
    at(page(entry));
    const { result } = renderLocation({ routing, routingKey: 'user' });
    expect(result.current.parts).toEqual(['security']);

    expect(() => act(() => result.current.location.clear())).not.toThrow();

    expect(url()).toBe(`//evil.com/x${entry}`);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"//evil.com/x" was not navigated to'));
  });

  it('hands the host router no URL on another origin', () => {
    warnings();
    window.history.replaceState(null, '', `${window.location.origin}//evil.com/x`);
    const push = vi.fn<(next: string) => void>();
    const { result } = renderLocation({ routing: 'query', routingKey: 'user' }, { adapter: { push } });

    act(() => result.current.location.write(['security']));

    expect(push).not.toHaveBeenCalled();
  });
});

describe('with an adapter', () => {
  function hostRouter(initial: { pathname: string; search: string; hash: string }) {
    const host = { ...initial };
    return {
      host,
      adapter: {
        usePathname: () => host.pathname,
        useSearchParams: () => host.search,
        useHash: () => host.hash,
        push: vi.fn<(next: string) => void>(),
        replace: vi.fn<(next: string) => void>(),
      },
    };
  }

  it("ignores the adapter's hash on the server, which has none, so a hash-mode page hydrates from its root", () => {
    const adapter: RouterAdapter = { usePathname: () => '/page', useHash: () => 'user=/security' };
    function Probe() {
      const location = useMosaicLocation(useSlot({ routing: 'hash', routingKey: 'user' }));
      return <output>{JSON.stringify(location.useSegmentParts() ?? null)}</output>;
    }
    expect(renderToString(wrapperWith({ adapter })({ children: <Probe /> }))).toContain('<output>null</output>');

    const { result } = renderLocation({ routing: 'hash', routingKey: 'user' }, { adapter });
    expect(result.current.parts).toEqual(['security']);
  });

  it('takes the query string as URLSearchParams, as Next hands it over', () => {
    const adapter: RouterAdapter = { useSearchParams: () => new URLSearchParams('user=/organization/general') };
    const { result } = renderLocation({ routing: 'query', routingKey: 'user' }, { adapter });
    expect(result.current.parts).toEqual(['organization', 'general']);
  });

  it("reads the window when the pathname hook returns null, as Next's Pages Router can", () => {
    at('/user/security');
    const push = vi.fn<(next: string) => void>();
    const { result } = renderLocation(
      { routing: 'path', path: '/user' },
      { adapter: { usePathname: () => null, push } },
    );
    expect(result.current.parts).toEqual(['security']);

    act(() => result.current.location.write(['billing']));
    expect(push).toHaveBeenCalledWith('/user/billing');
  });

  it('reads the host router instead of the window', () => {
    at('/user/security');
    const { adapter } = hostRouter({ pathname: '/user/members', search: '?user=/general', hash: '#user=/billing' });
    const read = (routing: MosaicLocationOptions['routing']) =>
      renderLocation(routing === 'path' ? { routing, path: '/user' } : { routing, routingKey: 'user' }, { adapter })
        .result.current.parts;

    expect(read('path')).toEqual(['members']);
    expect(read('query')).toEqual(['general']);
    expect(read('hash')).toEqual(['billing']);
  });

  it("starts a write from the adapter's readUrl when it has one, with or without the leading ? and #", () => {
    at('/elsewhere?w=1#w');
    const push = vi.fn<(next: string) => void>();
    const replace = vi.fn<(next: string) => void>();
    const readUrl = () => ({ pathname: '/memory', search: '?m=1', hash: '#top' });
    const { result } = renderLocation(
      { routing: 'query', routingKey: 'user' },
      { adapter: { push, replace, readUrl } },
    );

    act(() => result.current.location.write(['security']));
    act(() => result.current.location.clear());

    expect(push).toHaveBeenCalledWith('/memory?m=1&user=/security#top');
    expect(replace).toHaveBeenCalledWith('/memory?m=1#top');
    expect(url()).toBe('/elsewhere?w=1#w');
  });

  it('navigates through the host router with a URL built from the address bar', () => {
    at('/page?q=1&user=/x#top');
    const { adapter } = hostRouter({ pathname: '/stale', search: 'stale=1', hash: 'stale' });
    const { result } = renderLocation({ routing: 'query', routingKey: 'user' }, { adapter });

    act(() => result.current.location.write(['security']));
    act(() => result.current.location.clear());

    expect(adapter.push).toHaveBeenCalledWith('/page?q=1&user=/security#top');
    expect(adapter.replace).toHaveBeenCalledWith('/page?q=1#top');
    expect(url()).toBe('/page?q=1&user=/x#top');
  });

  it.each([
    { routing: 'path', owned: 'usePathname', value: '/user/billing', parts: ['billing'] },
    { routing: 'hash', owned: 'useHash', value: 'user=/billing', parts: ['billing'] },
    { routing: 'query', owned: 'useSearchParams', value: 'user=/billing', parts: ['billing'] },
  ] as const)(
    'renders in $routing mode while every adapter read but its own suspends',
    ({ routing, owned, value, parts }) => {
      const suspend = (): string => {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- Suspending is React's thrown-thenable protocol; `React.use()` needs React 19.
        throw new Promise(() => {});
      };
      const adapter: RouterAdapter = { usePathname: suspend, useSearchParams: suspend, useHash: suspend };
      adapter[owned] = () => value;

      const { result } = renderLocation(
        routing === 'path' ? { routing, path: '/user' } : { routing, routingKey: 'user' },
        { adapter },
      );
      expect(result.current.parts).toEqual(parts);
    },
  );

  it('starts a write without push or replace from the window, which has what the host adds around the pathname', () => {
    at('/docs/page?q=1');
    const { result } = renderLocation(
      { routing: 'query', routingKey: 'user' },
      { adapter: { usePathname: () => '/page' } },
    );

    act(() => result.current.location.write(['security']));
    expect(url()).toBe('/docs/page?q=1&user=/security');
  });

  it('starts a write from the address bar when the host has moved it but not rendered it yet', () => {
    const push = vi.fn<(next: string) => void>();
    function Probe({ go }: { go: boolean }) {
      const location = useMosaicLocation(useSlot({ routing: 'query', routingKey: 'user' }));
      useLayoutEffect(() => {
        if (go) {
          location.write(['security']);
        }
      }, [go, location]);
      return null;
    }
    const tree = (go: boolean) => (
      <RoutingConfigProvider adapter={{ usePathname: () => '/a', push }}>
        <OwnerRegistryProvider>
          <Probe go={go} />
        </OwnerRegistryProvider>
      </RoutingConfigProvider>
    );
    at('/a');
    const { rerender } = render(tree(false));
    at('/b');
    rerender(tree(true));
    expect(push).toHaveBeenCalledWith('/b?user=/security');
  });

  it('keeps its location while the host re-renders with a new adapter object', () => {
    const { host } = hostRouter({ pathname: '/user/members', search: '', hash: '' });
    const push = vi.fn<(next: string) => void>();
    const { result, rerender } = renderHook(
      ({ tick }: { tick: number }) => {
        void tick;
        return useLocationAt({ routing: 'path', path: '/user' });
      },
      {
        initialProps: { tick: 0 },
        wrapper: ({ children }) => (
          <RoutingConfigProvider adapter={{ usePathname: () => host.pathname, push: url => push(url) }}>
            <OwnerRegistryProvider>{children}</OwnerRegistryProvider>
          </RoutingConfigProvider>
        ),
      },
    );
    const first = result.current.location;

    rerender({ tick: 1 });
    expect(result.current.location).toBe(first);

    act(() => result.current.location.write(['security']));
    expect(push).toHaveBeenCalledWith('/user/security');
  });

  it('keeps the hooks of the first adapter and warns when a later one has others', () => {
    const warn = warnings();
    at('/user/security');
    function Probe() {
      const location = useMosaicLocation(useSlot({ routing: 'path', path: '/user' }));
      return <output>{JSON.stringify(location.useSegmentParts())}</output>;
    }
    const tree = (adapter: RouterAdapter) => (
      <RoutingConfigProvider adapter={adapter}>
        <OwnerRegistryProvider>
          <Probe />
        </OwnerRegistryProvider>
      </RoutingConfigProvider>
    );
    const { container, rerender } = render(tree({ usePathname: () => '/user/members' }));
    expect(container.textContent).toBe('["members"]');

    rerender(tree({}));
    expect(container.textContent).toBe('["members"]');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('changed which hooks it has'));
  });

  it('falls back to the window for each method it does not have', () => {
    at('/page?q=1#top');
    const push = vi.fn<(next: string) => void>();
    const { result } = renderLocation(
      { routing: 'path', path: '/user' },
      { adapter: { usePathname: () => '/user/members', push } },
    );
    expect(result.current.parts).toEqual(['members']);

    act(() => result.current.location.write(['security']));
    expect(push).toHaveBeenCalledWith('/user/security?q=1#top');

    act(() => result.current.location.write(['general'], { replace: true }));
    expect(url()).toBe('/user/general?q=1#top');
  });
});

describe('the mode', () => {
  it('is fixed on the first render and warns when it changes without a remount', () => {
    const warn = warnings();
    at('/user/security');
    const initialProps: { routing: MosaicLocationOptions['routing'] } = { routing: 'path' };
    const { result, rerender } = renderHook(
      ({ routing }: { routing: MosaicLocationOptions['routing'] }) => useLocationAt({ routing, path: '/user' }),
      { initialProps, wrapper: wrapperWith() },
    );
    expect(result.current.parts).toEqual(['security']);

    rerender({ routing: 'virtual' });
    expect(result.current.parts).toEqual(['security']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"routing" changed from "path" to "virtual"'));
  });
});

describe('virtual mode', () => {
  it('keeps its location across the page navigating', () => {
    const { result } = renderLocation({ routing: 'virtual' });
    const first: MosaicLocation = result.current.location;

    act(() => {
      window.history.pushState(null, '', '/elsewhere');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(result.current.location).toBe(first);
  });
});
