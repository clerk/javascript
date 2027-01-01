import fs from 'node:fs/promises';
import path from 'node:path';

import chalk from 'chalk';
import indexToPosition from 'index-to-position';
import { glob } from 'tinyglobby';

import { getCodemodConfig, runCodemod } from './codemods/index.js';
import { createSpinner, renderCodemodResults } from './render.js';

const GLOBBY_IGNORE = [
  'node_modules/**',
  '**/node_modules/**',
  '.git/**',
  'dist/**',
  '**/dist/**',
  'build/**',
  '**/build/**',
  '.next/**',
  '**/.next/**',
  'package-lock.json',
  '**/package-lock.json',
  'yarn.lock',
  '**/yarn.lock',
  'pnpm-lock.yaml',
  '**/pnpm-lock.yaml',
  '**/*.md',
  '**/*.tsbuildinfo',
  '**/*.{png,webp,svg,gif,jpg,jpeg}',
  '**/*.{mp4,mkv,wmv,m4v,mov,avi,flv,webm,flac,mka,m4a,aac,ogg}',
];

export async function runCodemods(config, sdk, options) {
  const codemods = config.codemods || [];

  if (options.skipCodemods || codemods.length === 0) {
    return 0;
  }

  let errors = 0;

  const patterns = typeof options.glob === 'string' ? options.glob.split(/[ ,]/).filter(Boolean) : options.glob;

  for (const codemod of codemods) {
    const transform = typeof codemod === 'string' ? codemod : codemod.name;
    const packages = typeof codemod === 'string' ? ['*'] : codemod.packages || ['*'];

    if (!packages.includes('*') && !packages.includes(sdk)) {
      continue;
    }

    const spinner = createSpinner(`Running codemod: ${transform}`);

    try {
      const result = await runCodemod(transform, patterns, options);
      if (result.error > 0) {
        errors += result.error;
        spinner.error(`Codemod reported errors: ${chalk.dim(transform)}`);
      } else {
        spinner.success(`${options.dryRun ? 'Codemod preview' : 'Codemod applied'}: ${chalk.dim(transform)}`);
      }
      renderCodemodResults(transform, result, options.dryRun);

      const codemodConfig = getCodemodConfig(transform);
      if (codemodConfig?.renderSummary && result.stats) {
        codemodConfig.renderSummary(result.stats, options.dryRun);
      }
    } catch (error) {
      spinner.error(`Codemod failed: ${transform}`);
      throw error;
    }
  }
  return errors;
}

export async function runScans(config, sdk, options) {
  const changes = loadMatchers(config, sdk);

  if (changes.length === 0) {
    return [];
  }

  const changesWithMatchers = changes.filter(change => change.matcher);
  const changesWithoutMatchers = changes.filter(change => !change.matcher);

  const results = {};

  // Always include changes without matchers
  for (const change of changesWithoutMatchers) {
    results[change.title] = { instances: [], ...change };
  }

  // Handle scans with matchers
  if (changesWithMatchers.length === 0) {
    return Object.values(results);
  }

  const spinner = createSpinner('Scanning files for breaking changes...');

  try {
    const cwd = path.resolve(options.dir);
    const files = await glob('**/*', {
      cwd,
      absolute: true,
      ignore: [...GLOBBY_IGNORE, ...(options.ignore || [])],
    });

    for (let idx = 0; idx < files.length; idx++) {
      const file = files[idx];
      spinner.update(`Scanning ${path.basename(file)} (${idx + 1}/${files.length})`);

      const content = await fs.readFile(file, 'utf8');

      for (const matcher of changesWithMatchers) {
        const matches = findMatches(content, matcher.matcher);

        if (matches.length === 0) {
          continue;
        }

        if (!results[matcher.title]) {
          results[matcher.title] = { instances: [], ...matcher };
        }

        for (const match of matches) {
          const position = indexToPosition(content, match.index, { oneBased: true });
          const fileRelative = path.relative(process.cwd(), file);

          const isDuplicate = results[matcher.title].instances.some(
            i => i.position.line === position.line && i.position.column === position.column && i.file === fileRelative,
          );

          if (!isDuplicate) {
            results[matcher.title].instances.push({
              sdk,
              position,
              file: fileRelative,
            });
          }
        }
      }
    }

    spinner.success(`Scanned ${files.length} files`);
    return Object.values(results);
  } catch (error) {
    spinner.error('Scan failed');
    throw error;
  }
}

function loadMatchers(config, sdk) {
  if (!config.changes) {
    return [];
  }

  return config.changes.filter(change => {
    const packages = change.packages || ['*'];
    return packages.includes('*') || packages.includes(sdk);
  });
}

function findMatches(content, matcher) {
  if (Array.isArray(matcher)) {
    return matcher.flatMap(m => Array.from(content.matchAll(m)));
  }
  return Array.from(content.matchAll(matcher));
}
