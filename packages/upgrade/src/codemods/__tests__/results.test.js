import { run } from 'jscodeshift/src/Runner.js';
import { expect, it, vi } from 'vitest';

import { runCodemod } from '../index.js';

vi.mock('jscodeshift/src/Runner.js', () => ({ run: vi.fn() }));
vi.mock('tinyglobby', () => ({ glob: async () => ['file.js'] }));

it('returns preview counts and stats without a write pass', async () => {
  const preview = { ok: 3, error: 2, stats: { hideSlugRemoved: 1 } };
  run.mockResolvedValueOnce(preview);

  expect(await runCodemod('transform-remove-deprecated-props', ['*.js'], { dryRun: true })).toEqual(preview);
  expect(run).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledWith(expect.any(String), ['file.js'], expect.objectContaining({ dry: true }));
});
