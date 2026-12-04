import { existsSync, globSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

export function checkChangesets(repoRoot) {
  const failures = [];

  const nestedChangesets = globSync('packages/*/.changeset', { cwd: repoRoot });
  for (const nested of nestedChangesets) {
    failures.push(`${nested}: changesets belong in the root .changeset/ directory, not inside a package`);
  }

  const privatePackages = new Set();
  for (const pkgPath of globSync('packages/*/package.json', { cwd: repoRoot })) {
    const pkg = JSON.parse(readFileSync(resolve(repoRoot, pkgPath), 'utf8'));
    if (pkg.private && pkg.name) {
      privatePackages.add(pkg.name);
    }
  }

  let mosaicIsZeroMajor = false;
  const mosaicPkgPath = resolve(repoRoot, 'packages/mosaic/package.json');
  if (existsSync(mosaicPkgPath)) {
    const mosaicPkg = JSON.parse(readFileSync(mosaicPkgPath, 'utf8'));
    mosaicIsZeroMajor = typeof mosaicPkg.version === 'string' && mosaicPkg.version.startsWith('0.');
  }

  const changesetFiles = globSync('.changeset/*.md', { cwd: repoRoot })
    .filter(file => basename(file).toLowerCase() !== 'readme.md')
    .sort();

  for (const file of changesetFiles) {
    const raw = readFileSync(resolve(repoRoot, file), 'utf8');
    const match = /^---\r?\n([\s\S]*?)^---(?:\r?\n|$)([\s\S]*)$/m.exec(raw);
    if (!match) {
      failures.push(`${file}: missing YAML frontmatter delimiters (---)`);
      continue;
    }

    const frontmatter = match[1].trim();
    const body = match[2].trim();
    const entries = frontmatter
      ? frontmatter
          .split(/\r?\n/)
          .map(line => line.trim())
          .filter(Boolean)
          .map(line => {
            const entry = /^['"]?([^'":]+)['"]?\s*:\s*(patch|minor|major)\s*$/.exec(line);
            return entry ? { name: entry[1], bump: entry[2] } : { invalid: line };
          })
      : [];

    for (const entry of entries) {
      if ('invalid' in entry) {
        failures.push(`${file}: malformed frontmatter entry "${entry.invalid}"`);
        continue;
      }
      if (privatePackages.has(entry.name)) {
        failures.push(`${file}: private package "${entry.name}" must not appear in a changeset`);
      }
    }

    if (entries.length > 0 && body.length === 0) {
      failures.push(`${file}: non-empty changeset must include a user-facing description`);
    }

    const mosaicEntry = entries.find(entry => !('invalid' in entry) && entry.name === '@clerk/mosaic');
    if (mosaicEntry && /\*\*Breaking:\*\*/i.test(body)) {
      if (mosaicIsZeroMajor && mosaicEntry.bump !== 'minor') {
        failures.push(`${file}: @clerk/mosaic breaking changeset while on 0.x must use "minor" bump`);
      }
      if (!body.startsWith('**Breaking:**')) {
        failures.push(`${file}: @clerk/mosaic breaking changeset must begin with "**Breaking:**"`);
      }
    }
  }

  return failures;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const repoRoot = resolve(process.argv[2] ?? resolve(import.meta.dirname, '..'));
  const failures = checkChangesets(repoRoot);
  if (failures.length > 0) {
    throw new Error(`Changeset check failed:\n  ${failures.join('\n  ')}`);
  }
  console.log('Changeset check passed');
}
