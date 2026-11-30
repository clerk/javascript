import fs from 'node:fs';
import path from 'node:path';

import { readPackageSync } from 'read-pkg';
import semver from 'semver';

import { resolveCatalogVersion } from './detect-sdk.js';

const SEMVER_OPTIONS = { includePrerelease: true };

function findInstalledVersion(packageName, dir) {
  let current = path.resolve(dir);
  while (true) {
    const manifest = path.join(current, 'node_modules', packageName, 'package.json');
    if (fs.existsSync(manifest)) {
      return JSON.parse(fs.readFileSync(manifest, 'utf8')).version;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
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
 * Returns the installed version of `packageName`, or its declared range when it isn't installed,
 * if it falls outside `range`. Returns null when it fits or can't be read.
 * A declared range only fails when no version in it fits, since npm picks a fitting one.
 */
export function findUnsupportedVersion(packageName, range, dir) {
  const installed = findInstalledVersion(packageName, dir);
  if (installed) {
    return semver.satisfies(installed, range, SEMVER_OPTIONS) ? null : installed;
  }

  const declared = findDeclaredRange(packageName, dir);
  if (!declared || !semver.validRange(declared, SEMVER_OPTIONS)) {
    return null;
  }
  return semver.intersects(declared, range, SEMVER_OPTIONS) ? null : declared;
}
