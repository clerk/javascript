import path from 'node:path';

import { run } from 'jscodeshift/src/Runner.js';
import { expect, it, vi } from 'vitest';

import { runCodemods } from '../../runner.js';
import { createTempFixture } from '../helpers/create-fixture.js';

vi.mock('jscodeshift/src/Runner.js', () => ({
  run: vi.fn().mockResolvedValue({ stats: {} }),
}));

it('resolves codemod globs relative to --dir for both the dry run and the write pass', async () => {
  const fixture = createTempFixture('nextjs-v6');
  try {
    await runCodemods({ codemods: ['transform-protect-to-show'] }, 'nextjs', {
      dir: path.relative(process.cwd(), fixture.path),
      glob: 'src/*.tsx',
    });

    const files = [path.join(fixture.path, 'src/app.tsx').replaceAll(path.sep, '/')];
    expect(run).toHaveBeenNthCalledWith(1, expect.any(String), files, expect.objectContaining({ dry: true }));
    expect(run).toHaveBeenNthCalledWith(2, expect.any(String), files, expect.objectContaining({ dry: false }));
  } finally {
    fixture.cleanup();
  }
});
