import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import * as nativeUnsupported from '../components/nativeUnsupported';

const srcDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packageDir = resolve(srcDir, '..');

const resolveRelative = (fromFile: string, specifier: string): string | null => {
  const base = resolve(dirname(fromFile), specifier);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.mjs`,
    join(base, 'index.ts'),
    join(base, 'index.tsx'),
    join(base, 'index.js'),
  ];
  return candidates.find(candidate => existsSync(candidate) && statSync(candidate).isFile()) ?? null;
};

const collectBareSpecifiers = (entryFile: string): Set<string> => {
  const bare = new Set<string>();
  const visited = new Set<string>();
  const queue = [entryFile];

  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (visited.has(file)) {
      continue;
    }
    visited.add(file);
    const source = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    const pattern = /(?:import|export)\s+(type\s+)?(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/g;
    for (const match of source.matchAll(pattern)) {
      if (match[1]) {
        continue;
      }
      const specifier = match[2];
      if (specifier.startsWith('.')) {
        const resolved = resolveRelative(file, specifier);
        if (resolved && !visited.has(resolved)) {
          queue.push(resolved);
        }
      } else {
        bare.add(specifier);
      }
    }
  }

  return bare;
};

describe('react-native entry', () => {
  it('resolves the root and internal entries to native builds under the react-native condition', () => {
    const pkg = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));

    expect(Object.keys(pkg.exports['.'])[0]).toBe('react-native');
    expect(pkg.exports['.']['react-native']).toEqual({
      types: './dist/index.d.mts',
      default: './dist/index.native.cjs',
    });
    expect(Object.keys(pkg.exports['./internal'])[0]).toBe('react-native');
    expect(pkg.exports['./internal']['react-native']).toEqual({
      types: './dist/internal.d.mts',
      default: './dist/internal.native.cjs',
    });

    const tsdownConfig = readFileSync(join(packageDir, 'tsdown.config.mts'), 'utf8');
    expect(tsdownConfig).toContain("'index.native': 'src/index.native.ts'");
    expect(tsdownConfig).toContain("'internal.native': 'src/internal.native.ts'");
  });

  it('keeps @clerk/ui/register and react-dom out of the native entry graphs', () => {
    for (const entry of ['index.native.ts', 'internal.native.ts']) {
      const entryFile = join(srcDir, entry);
      expect(existsSync(entryFile), `${entry} should exist`).toBe(true);
      const bare = collectBareSpecifiers(entryFile);
      expect([...bare]).not.toContain('@clerk/ui/register');
      expect([...bare]).not.toContain('react-dom');
      expect([...bare]).not.toContain('react-dom/client');
    }
  });

  it('keeps web-only component names exported on native, as components that throw when rendered', () => {
    const webOnly = [
      'APIKeys',
      'CreateOrganization',
      'GoogleOneTap',
      'OAuthConsent',
      'OAuthDeviceVerification',
      'OrganizationList',
      'OrganizationProfile',
      'OrganizationSwitcher',
      'PricingTable',
      'SignIn',
      'SignUp',
      'TaskChooseOrganization',
      'TaskResetPassword',
      'TaskSetupMFA',
      'UserAvatar',
      'UserButton',
      'UserProfile',
      'Waitlist',
      'InviteMembersButton',
      'SignInButton',
      'SignInWithMetamaskButton',
      'SignOutButton',
      'SignUpButton',
    ];
    for (const name of webOnly) {
      expect(nativeUnsupported).toHaveProperty(name);
    }
    expect(nativeUnsupported.SignIn.displayName).toBe('SignIn');
    expect(() => nativeUnsupported.SignIn({})).toThrow('<SignIn /> is not supported in React Native environments.');
  });

  it('still registers shared modules from the web entry', () => {
    const bare = collectBareSpecifiers(join(srcDir, 'index.ts'));
    expect([...bare]).toContain('@clerk/ui/register');
  });
});
