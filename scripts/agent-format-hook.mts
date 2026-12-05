import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { exitClean, extractEditedFilePaths, findGitRoot, readHookContext } from './agent-hooks.mts';

const { format, payload } = readHookContext();
const editedPaths = extractEditedFilePaths(payload, format).filter(
  filePath => fs.existsSync(filePath) && !fs.statSync(filePath).isDirectory(),
);

if (editedPaths.length === 0) {
  exitClean(format);
}

const filesByRepo = new Map<string, string[]>();
for (const filePath of editedPaths) {
  const rootResult = findGitRoot(path.dirname(filePath));
  if (!rootResult.root) {
    continue;
  }
  const repoRoot = rootResult.root;
  const relPath = path.relative(repoRoot, filePath);
  if (!relPath || relPath.startsWith('..') || path.isAbsolute(relPath)) {
    continue;
  }
  const existing = filesByRepo.get(repoRoot);
  if (existing) {
    existing.push(filePath);
  } else {
    filesByRepo.set(repoRoot, [filePath]);
  }
}

for (const [repoRoot, files] of filesByRepo) {
  const prettierBin = path.join(repoRoot, 'node_modules', '.bin', 'prettier');
  if (!fs.existsSync(prettierBin)) {
    continue;
  }
  spawnSync(
    prettierBin,
    ['--write', '--ignore-unknown', '--ignore-path', path.join(repoRoot, '.prettierignore'), ...files],
    { cwd: repoRoot, stdio: 'ignore' },
  );
}

exitClean(format);
