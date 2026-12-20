import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createDevBrowserCookie } from '../devBrowser';

const { cookieStore, ops, removeCalls } = vi.hoisted(() => ({
  cookieStore: new Map<string, string>(),
  ops: [] as Array<{ op: 'remove' | 'set'; name: string; attributes?: object }>,
  removeCalls: [] as Array<{ name: string; attributes?: object }>,
}));

const storeKey = (name: string, attributes?: { partitioned?: boolean }) =>
  `${name}|${attributes?.partitioned ? 'partitioned' : 'unpartitioned'}`;

vi.mock('@clerk/shared/cookie', () => ({
  createCookieHandler: (name: string) => ({
    get: () => cookieStore.get(storeKey(name, { partitioned: true })) || cookieStore.get(storeKey(name)),
    remove: (attributes?: { partitioned?: boolean }) => {
      removeCalls.push({ name, attributes });
      ops.push({ op: 'remove', name, attributes });
      cookieStore.delete(storeKey(name, attributes));
    },
    set: (value: string, attributes?: { partitioned?: boolean }) => {
      ops.push({ op: 'set', name, attributes });
      cookieStore.set(storeKey(name, attributes), value);
    },
  }),
}));

describe('createDevBrowserCookie', () => {
  const cookieSuffix = 'test-suffix';
  const suffixedCookieName = '__clerk_db_jwt_test-suffix';
  const unsuffixedCookieName = '__clerk_db_jwt';
  const devBrowser = 'test-dev-browser';
  const now = new Date('2024-01-01T00:00:00.000Z');
  const expires = new Date('2025-01-01T00:00:00.000Z');
  const defaultOptions = { usePartitionedCookies: () => false };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    cookieStore.clear();
    ops.length = 0;
    removeCalls.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('removes current, non-partitioned, and partitioned cookie variants for both dev browser cookie names', () => {
    const cookieHandler = createDevBrowserCookie(cookieSuffix, defaultOptions);

    cookieHandler.remove();

    expect(removeCalls).toEqual([
      {
        name: suffixedCookieName,
        attributes: {
          sameSite: 'Lax',
          secure: false,
          partitioned: false,
        },
      },
      { name: suffixedCookieName, attributes: undefined },
      {
        name: suffixedCookieName,
        attributes: {
          sameSite: 'None',
          secure: true,
          partitioned: true,
        },
      },
      {
        name: unsuffixedCookieName,
        attributes: {
          sameSite: 'Lax',
          secure: false,
          partitioned: false,
        },
      },
      { name: unsuffixedCookieName, attributes: undefined },
      {
        name: unsuffixedCookieName,
        attributes: {
          sameSite: 'None',
          secure: true,
          partitioned: true,
        },
      },
    ]);
  });

  it('writes both cookies without removing any variant first', () => {
    const cookieHandler = createDevBrowserCookie(cookieSuffix, defaultOptions);

    cookieStore.set(storeKey(suffixedCookieName), 'stale-dev-browser');
    cookieStore.set(storeKey(unsuffixedCookieName), 'stale-dev-browser');

    cookieHandler.set(devBrowser);

    expect(ops).toEqual([
      {
        op: 'set',
        name: suffixedCookieName,
        attributes: {
          expires,
          sameSite: 'Lax',
          secure: false,
          partitioned: false,
        },
      },
      {
        op: 'set',
        name: unsuffixedCookieName,
        attributes: {
          expires,
          sameSite: 'Lax',
          secure: false,
          partitioned: false,
        },
      },
    ]);
    expect(removeCalls).toEqual([]);
    expect(cookieStore.get(storeKey(suffixedCookieName))).toBe(devBrowser);
    expect(cookieStore.get(storeKey(unsuffixedCookieName))).toBe(devBrowser);
  });

  it('writes both partitioned cookies before removing the stale unpartitioned variants', () => {
    vi.stubGlobal('location', { protocol: 'https:', hostname: 'example.com' });
    const cookieHandler = createDevBrowserCookie(cookieSuffix, {
      usePartitionedCookies: () => true,
    });

    cookieStore.set(storeKey(suffixedCookieName), 'stale-dev-browser');
    cookieStore.set(storeKey(unsuffixedCookieName), 'stale-dev-browser');

    cookieHandler.set(devBrowser);

    expect(ops).toEqual([
      {
        op: 'set',
        name: suffixedCookieName,
        attributes: {
          expires,
          sameSite: 'None',
          secure: true,
          partitioned: true,
        },
      },
      {
        op: 'set',
        name: unsuffixedCookieName,
        attributes: {
          expires,
          sameSite: 'None',
          secure: true,
          partitioned: true,
        },
      },
      {
        op: 'remove',
        name: suffixedCookieName,
        attributes: {
          sameSite: 'Lax',
          secure: true,
          partitioned: false,
        },
      },
      {
        op: 'remove',
        name: unsuffixedCookieName,
        attributes: {
          sameSite: 'Lax',
          secure: true,
          partitioned: false,
        },
      },
      {
        op: 'remove',
        name: suffixedCookieName,
        attributes: {
          sameSite: 'None',
          secure: true,
          partitioned: false,
        },
      },
      {
        op: 'remove',
        name: unsuffixedCookieName,
        attributes: {
          sameSite: 'None',
          secure: true,
          partitioned: false,
        },
      },
    ]);
    expect(cookieStore.get(storeKey(suffixedCookieName, { partitioned: true }))).toBe(devBrowser);
    expect(cookieStore.get(storeKey(unsuffixedCookieName, { partitioned: true }))).toBe(devBrowser);
    expect(cookieStore.has(storeKey(suffixedCookieName))).toBe(false);
    expect(cookieStore.has(storeKey(unsuffixedCookieName))).toBe(false);
  });

  it('reads the suffixed cookie before falling back to the unsuffixed cookie', () => {
    const cookieHandler = createDevBrowserCookie(cookieSuffix, defaultOptions);

    cookieStore.set(storeKey(unsuffixedCookieName), 'unsuffixed-value');
    cookieStore.set(storeKey(suffixedCookieName), 'suffixed-value');

    expect(cookieHandler.get()).toBe('suffixed-value');

    cookieStore.delete(storeKey(suffixedCookieName));

    expect(cookieHandler.get()).toBe('unsuffixed-value');
  });
});
