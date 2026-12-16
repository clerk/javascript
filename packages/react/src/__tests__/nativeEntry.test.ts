import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const ownStaticComponentProps = (value: unknown): string[] => {
  if (typeof value !== 'function' && (typeof value !== 'object' || value === null)) {
    return [];
  }
  return Object.keys(value)
    .filter(key => key !== 'displayName')
    .sort();
};

describe('react-native entry', () => {
  afterEach(() => {
    vi.doUnmock('react-dom');
    vi.doUnmock('react-dom/client');
    vi.resetModules();
  });

  it('exposes react-native conditions first for the root and internal entries', () => {
    const pkg = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));

    expect(Object.keys(pkg.exports['.'])[0]).toBe('react-native');
    expect(pkg.exports['.']['react-native']).toEqual({
      import: {
        types: './dist/index.d.mts',
        default: './dist/index.native.mjs',
      },
      require: {
        types: './dist/index.d.cts',
        default: './dist/index.native.cjs',
      },
      default: './dist/index.native.cjs',
    });

    expect(Object.keys(pkg.exports['./internal'])[0]).toBe('react-native');
    expect(pkg.exports['./internal']['react-native']).toEqual({
      import: {
        types: './dist/internal.d.mts',
        default: './dist/internal.native.mjs',
      },
      require: {
        types: './dist/internal.d.cts',
        default: './dist/internal.native.cjs',
      },
      default: './dist/internal.native.cjs',
    });
  });

  it('loads native and experimental entries without importing react-dom or registering shared UI modules', async () => {
    const previousSharedModules = globalThis.__clerkSharedModules;
    delete globalThis.__clerkSharedModules;

    vi.resetModules();
    vi.doMock('react-dom', () => {
      throw new Error('react-dom must not be imported on React Native');
    });
    vi.doMock('react-dom/client', () => {
      throw new Error('react-dom/client must not be imported on React Native');
    });

    try {
      const nativeIndex = await import('../index.native');
      const nativeInternal = await import('../internal.native');
      const experimental = await import('../experimental');

      expect(nativeIndex.ClerkProvider).toBeDefined();
      expect(nativeInternal.InternalClerkProvider).toBeDefined();
      expect(experimental.CheckoutButton).toBeDefined();
      expect(globalThis.__clerkSharedModules).toBeUndefined();
    } finally {
      globalThis.__clerkSharedModules = previousSharedModules;
    }
  });

  it('matches web runtime exports and compound component properties on native', async () => {
    const webIndex = await import('../index');
    const nativeIndex = await import('../index.native');
    const webInternal = await import('../internal');
    const nativeInternal = await import('../internal.native');

    expect(Object.keys(nativeIndex).sort()).toEqual(Object.keys(webIndex).sort());
    expect(Object.keys(nativeInternal).sort()).toEqual(Object.keys(webInternal).sort());

    for (const key of Object.keys(webIndex)) {
      const webProps = ownStaticComponentProps(webIndex[key as keyof typeof webIndex]);
      if (webProps.length > 0) {
        expect(ownStaticComponentProps(nativeIndex[key as keyof typeof nativeIndex])).toEqual(webProps);
      }
    }

    expect(nativeIndex.SignIn.displayName).toBe('SignIn');
    expect(() => nativeIndex.SignIn({})).toThrow('<SignIn /> is not supported in React Native environments.');
    expect(nativeIndex.UserButton.MenuItems.displayName).toBe('UserButton.MenuItems');
    expect(() => nativeIndex.UserButton.MenuItems({})).toThrow(
      '<UserButton.MenuItems /> is not supported in React Native environments.',
    );
    expect(() => nativeInternal.OAuthConsent({})).toThrow(
      '<OAuthConsent /> is not supported in React Native environments.',
    );
  });

  it('registers shared modules from the web entry', async () => {
    const previousSharedModules = globalThis.__clerkSharedModules;
    delete globalThis.__clerkSharedModules;

    vi.resetModules();
    try {
      await import('../index');
      expect(globalThis.__clerkSharedModules).toBeDefined();
      expect(globalThis.__clerkSharedModules?.['react-dom']).toBeDefined();
      expect(globalThis.__clerkSharedModules?.['react-dom/client']).toBeDefined();
    } finally {
      globalThis.__clerkSharedModules = previousSharedModules;
    }
  });
});
