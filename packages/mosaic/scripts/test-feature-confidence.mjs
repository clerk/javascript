import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

mkdirSync('.vitest', { recursive: true });
for (const seed of [173, 941, 2027]) {
  const result = spawnSync(
    'pnpm',
    [
      'exec',
      'vitest',
      'run',
      '--project',
      'feature',
      'fake-fapi',
      'sign-up.protect',
      'user-profile-password',
      'reverification-errors',
      '--sequence.shuffle',
      `--sequence.seed=${seed}`,
      '--retry=0',
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=.vitest/confidence-${seed}.json`,
    ],
    { stdio: 'inherit' },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
