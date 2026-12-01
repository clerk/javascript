import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { loadConfig } from '../../config.js';
import { findUnsupportedVersion } from '../../util/peer-requirements.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const NEXT_PEER_RANGE = '^15.2.8 || ^15.3.8 || ^15.4.10 || ^15.5.9 || ^15.6.0-0 || ^16.0.10 || ^16.1.0-0';

let dir;

function write(relativePath, content) {
  const fullPath = path.join(dir, relativePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, typeof content === 'string' ? content : JSON.stringify(content));
}

function declareNext(spec, at = '.') {
  write(path.join(at, 'package.json'), { name: 'app', dependencies: { next: spec } });
}

function installNext(version, at = '.') {
  write(path.join(at, 'node_modules/next/package.json'), { name: 'next', version });
}

describe('findUnsupportedVersion', () => {
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clerk-upgrade-peer-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it.each(['14.2.16', '15.1.0', '15.2.7', '16.0.9'])('rejects installed next %s', version => {
    declareNext(`^${version}`);
    installNext(version);
    expect(findUnsupportedVersion('next', NEXT_PEER_RANGE, dir)).toBe(version);
  });

  it.each(['15.2.8', '15.3.0', '15.5.9', '16.0.10', '16.1.0'])('accepts installed next %s', version => {
    declareNext(`^${version}`);
    installNext(version);
    expect(findUnsupportedVersion('next', NEXT_PEER_RANGE, dir)).toBeNull();
  });

  it.each([
    ['15.3.0-canary.0', '15.3.0-canary.0'],
    ['15.6.0-canary.0', null],
    ['16.1.0-canary.0', null],
  ])('matches installed prerelease next %s like npm', (version, expected) => {
    declareNext(version);
    installNext(version);
    expect(findUnsupportedVersion('next', NEXT_PEER_RANGE, dir)).toBe(expected);
  });

  it.each([
    ['npm:15.1.0', '15.1.0'],
    ['virtual:abc123#npm:15.1.0', '15.1.0'],
    ['virtual:abc123#npm:15.3.8', null],
  ])('reads Yarn PnP locked reference %s', (reference, expected) => {
    declareNext('^15.1.0');
    write(
      '.pnp.cjs',
      `module.exports = {
        findPackageLocator: () => ({ name: 'app', reference: 'workspace:.' }),
        getPackageInformation: () => ({ packageDependencies: new Map([['next', '${reference}']]) }),
      };`,
    );
    expect(findUnsupportedVersion('next', NEXT_PEER_RANGE, dir)).toBe(expected);
  });

  it('rejects a declared version that a stale install hides', () => {
    declareNext('14.2.16');
    installNext('15.3.8');
    expect(findUnsupportedVersion('next', NEXT_PEER_RANGE, dir)).toBe('14.2.16');
  });

  it('finds a hoisted install from a workspace package', () => {
    declareNext('15.1.0', 'apps/web');
    installNext('15.1.0');
    expect(findUnsupportedVersion('next', NEXT_PEER_RANGE, path.join(dir, 'apps/web'))).toBe('15.1.0');
  });

  it.each([
    ['15.1.0', '15.1.0'],
    ['14', '14'],
    ['^14.2.0', '^14.2.0'],
    ['^15.1.0', null],
    ['=15.6.0-canary.0', null],
    ['=14.2.16', '=14.2.16'],
    ['14.2.16 || 15.6.0-canary.0', null],
    ['14.2.16 || 15.3.0-canary.0', '14.2.16 || 15.3.0-canary.0'],
    ['latest', null],
  ])('checks declared next %s when nothing is installed', (spec, expected) => {
    declareNext(spec);
    expect(findUnsupportedVersion('next', NEXT_PEER_RANGE, dir)).toBe(expected);
  });

  it.each([
    ['next: 14.2.16', '14.2.16'],
    ['next: "^14.0.0 || ^15.2.8"', null],
    ["next: '^14.0.0 || ^15.2.8'", null],
    ['next: ^14.0.0 || ^15.2.8 # keep 14 for now', null],
    ['next: ^14.0.0 || ^14.2.0 # old', '^14.0.0 || ^14.2.0'],
    ['next: ^14.0.0 ||\n    ^14.2.0', '^14.0.0 || ^14.2.0'],
  ])('resolves catalog entry %s', (entry, expected) => {
    write('pnpm-workspace.yaml', `catalog:\n  ${entry}\n`);
    declareNext('catalog:');
    expect(findUnsupportedVersion('next', NEXT_PEER_RANGE, dir)).toBe(expected);
  });

  it('resolves catalog:default from the top-level catalog', () => {
    write('pnpm-workspace.yaml', 'catalog:\n  next: 14.2.16\n');
    declareNext('catalog:default');
    expect(findUnsupportedVersion('next', NEXT_PEER_RANGE, dir)).toBe('14.2.16');
  });

  it('ignores other manifests under the project', () => {
    declareNext('15.3.8');
    write('templates/starter/package.json', { dependencies: { next: '^14.2.0' } });
    expect(findUnsupportedVersion('next', NEXT_PEER_RANGE, dir)).toBeNull();
  });

  it('returns null when the project does not declare the package', () => {
    write('package.json', { name: 'app' });
    expect(findUnsupportedVersion('next', NEXT_PEER_RANGE, dir)).toBeNull();
  });
});

describe('core-3 Next.js requirement', () => {
  it('matches the @clerk/nextjs peer range', async () => {
    const config = await loadConfig('nextjs', 6, 'core-3');
    const nextjsPackage = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, '../../../../nextjs/package.json'), 'utf8'),
    );
    const change = config.changes.find(c => c.requires?.next);

    expect(Number(nextjsPackage.version.split('.')[0])).toBe(config.sdkVersions.nextjs.to);
    expect(change.requires.next).toBe(nextjsPackage.peerDependencies.next);
  });
});
