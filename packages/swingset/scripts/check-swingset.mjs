import { globSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

export function checkSwingset(swingsetRoot) {
  const failures = [];

  const themeCss = readFileSync(resolve(swingsetRoot, 'src/app/clerk-theme.css'), 'utf8');
  if (/\.dark\b|prefers-color-scheme/.test(themeCss)) {
    failures.push('src/app/clerk-theme.css: use light-dark() instead of .dark blocks or prefers-color-scheme');
  }
  if (/--cl-spacing\b/.test(themeCss)) {
    failures.push('src/app/clerk-theme.css: do not override --cl-spacing');
  }

  const stories = new Set(
    globSync('src/stories/*.stories.tsx', { cwd: swingsetRoot }).map(file => basename(file, '.stories.tsx')),
  );
  const mdxFiles = new Set(globSync('src/stories/*.mdx', { cwd: swingsetRoot }).map(file => basename(file, '.mdx')));

  for (const story of stories) {
    if (!mdxFiles.has(story)) {
      failures.push(`src/stories/${story}.stories.tsx: missing matching ${story}.mdx`);
    }
  }
  for (const mdx of mdxFiles) {
    if (!stories.has(mdx)) {
      failures.push(`src/stories/${mdx}.mdx: missing matching ${mdx}.stories.tsx`);
    }
  }

  return failures;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const swingsetRoot = resolve(process.argv[2] ?? resolve(import.meta.dirname, '..'));
  const failures = checkSwingset(swingsetRoot);
  if (failures.length > 0) {
    throw new Error(`Swingset checks failed:\n  ${failures.join('\n  ')}`);
  }
  console.log('Swingset checks passed');
}
