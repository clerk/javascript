import fs from 'node:fs';
import path from 'node:path';

import matter from 'gray-matter';
import { readPackageSync } from 'read-pkg';
import semver from 'semver';

import { resolveCatalogVersion } from './detect-sdk.js';

function findInstalledVersion(packageName, dir) {
  const projectDir = realpath(dir);
  let current = projectDir;
  while (true) {
    const manifest = path.join(current, 'node_modules', packageName, 'package.json');
    if (fs.existsSync(manifest)) {
      return JSON.parse(fs.readFileSync(manifest, 'utf8')).version;
    }
    const lockfile = path.join(current, 'yarn.lock');
    if (fs.existsSync(lockfile)) {
      return findYarnLockedVersion(lockfile, packageName, projectDir);
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

function realpath(dir) {
  try {
    return fs.realpathSync(dir);
  } catch {
    return path.resolve(dir);
  }
}

/**
 * Yarn Plug'n'Play projects have no node_modules, so read the version Yarn locked for the project's
 * workspace from the Yarn Berry lockfile, applying root `resolutions` the way Yarn does.
 */
function findYarnLockedVersion(lockfile, packageName, projectDir) {
  try {
    const lock = matter.engines.yaml.parse(fs.readFileSync(lockfile, 'utf8'));
    if (!lock?.__metadata) {
      return null;
    }
    const entries = new Map(Object.entries(lock).flatMap(([keys, entry]) => keys.split(', ').map(key => [key, entry])));

    const rootDir = path.dirname(lockfile);
    const workspace = path.relative(rootDir, projectDir).split(path.sep).join('/') || '.';
    const workspaceEntry = [...entries].find(([key]) => key.endsWith(`@workspace:${workspace}`))?.[1];
    const descriptor = workspaceEntry?.dependencies?.[packageName];
    if (!descriptor) {
      return null;
    }

    const resolutions = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')).resolutions ?? {};
    const override = [
      `${packageName}@${descriptor}`,
      `${packageName}@${descriptor.replace(/^npm:/, '')}`,
      `**/${packageName}`,
      packageName,
    ]
      .map(key => resolutions[key])
      .find(Boolean);
    const resolved = override ? (/^[a-z]+:/.test(override) ? override : `npm:${override}`) : descriptor;

    return entries.get(`${packageName}@${resolved}`)?.version ?? null;
  } catch {
    return null;
  }
}

function findDeclaredRange(packageName, dir) {
  let pkg;
  try {
    pkg = readPackageSync({ cwd: dir });
  } catch {
    return null;
  }

  const declared = pkg.dependencies?.[packageName] || pkg.devDependencies?.[packageName];
  if (declared?.startsWith('catalog:')) {
    return resolveCatalogVersion(packageName, dir, declared.slice('catalog:'.length) || undefined);
  }
  return declared ?? null;
}

/**
 * Returns the installed version or declared range of `packageName` that falls outside `range`,
 * or null when both fit or can't be read. Matches like npm's peer check, so prereleases only fit
 * where `range` names them. A declared range only fails when no version in it fits,
 * since npm picks a fitting one.
 */
export function findUnsupportedVersion(packageName, range, dir) {
  const installed = findInstalledVersion(packageName, dir);
  if (installed && !semver.satisfies(installed, range)) {
    return installed;
  }

  const declared = findDeclaredRange(packageName, dir);
  const normalized = declared && semver.validRange(declared);
  if (!normalized) {
    return null;
  }
  // `intersects` rejects exact prereleases that `range` names, so each exact alternative goes to `satisfies`
  const fits = new semver.Range(normalized).set.some(comparators => {
    const alternative = comparators.map(c => c.value).join(' ') || '*';
    return semver.valid(alternative) ? semver.satisfies(alternative, range) : semver.intersects(alternative, range);
  });
  return fits ? null : declared;
}
