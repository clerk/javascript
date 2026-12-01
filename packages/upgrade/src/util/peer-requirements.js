import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { readPackageSync } from 'read-pkg';
import semver from 'semver';

import { resolveCatalogVersion } from './detect-sdk.js';

function findInstalledVersion(packageName, dir) {
  let current = path.resolve(dir);
  while (true) {
    const manifest = path.join(current, 'node_modules', packageName, 'package.json');
    if (fs.existsSync(manifest)) {
      return JSON.parse(fs.readFileSync(manifest, 'utf8')).version;
    }
    const pnpFile = path.join(current, '.pnp.cjs');
    if (fs.existsSync(pnpFile)) {
      return findPnpVersion(pnpFile, packageName, dir);
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

// Yarn Plug'n'Play keeps packages in zip archives, so read the locked version from the project's PnP API
function findPnpVersion(pnpFile, packageName, dir) {
  try {
    const pnp = createRequire(import.meta.url)(pnpFile);
    const issuer = pnp.findPackageLocator(path.resolve(dir) + path.sep);
    const reference = issuer && pnp.getPackageInformation(issuer)?.packageDependencies.get(packageName);
    return (typeof reference === 'string' && reference.match(/npm:([^#]+)$/)?.[1]) || null;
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
