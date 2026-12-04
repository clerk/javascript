import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';

export function checkDocsLinks(mosaicRoot) {
  const failures = [];
  const files = ['AGENTS.md', ...globSync('docs/**/*.md', { cwd: mosaicRoot })]
    .map(file => file.replaceAll('\\', '/'))
    .filter(file => existsSync(path.join(mosaicRoot, file)))
    .sort();

  const linkRegex = /\[[^\]]+\]\(([^)#]+)(?:#[^)]+)?\)/g;

  for (const file of files) {
    const content = readFileSync(path.join(mosaicRoot, file), 'utf8');
    const dir = path.dirname(path.join(mosaicRoot, file));
    for (const match of content.matchAll(linkRegex)) {
      const target = match[1].trim();
      if (!target || /^(https?:|mailto:)/.test(target)) {
        continue;
      }
      const resolved = path.resolve(dir, target);
      if (!existsSync(resolved)) {
        failures.push(`${file}: broken link target "${target}"`);
      }
    }
  }

  return failures;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const mosaicRoot = path.resolve(process.argv[2] ?? path.resolve(import.meta.dirname, '..'));
  const failures = checkDocsLinks(mosaicRoot);
  if (failures.length > 0) {
    throw new Error(`Broken Mosaic doc links:\n  ${failures.join('\n  ')}`);
  }
  console.log('Mosaic doc links check passed');
}
