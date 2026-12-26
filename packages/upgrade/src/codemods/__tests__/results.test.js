import { run } from 'jscodeshift/src/Runner.js';
import { expect, it, vi } from 'vitest';

import { runCodemod } from '../index.js';

vi.mock('jscodeshift/src/Runner.js', () => ({ run: vi.fn() }));
vi.mock('tinyglobby', () => ({ glob: () => ['file.js'] }));

it('returns preview counts and stats without a write pass', async () => {
  const preview = { ok: 3, error: 2, stats: { hideSlugRemoved: 1 } };
  run.mockClear().mockResolvedValueOnce(preview);

  expect(await runCodemod('transform-remove-deprecated-props', ['*.js'], { dryRun: true })).toEqual(preview);
  expect(run).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledWith(expect.any(String), ['file.js'], expect.objectContaining({ dry: true }));
});

it('reports write counts with preview stats when applying changes', async () => {
  const stats = { hideSlugRemoved: 1 };
  run.mockClear().mockResolvedValueOnce({ ok: 2, error: 0, stats }).mockResolvedValueOnce({ ok: 1, error: 1 });

  expect(await runCodemod('transform-remove-deprecated-props', ['*.js'])).toEqual({ ok: 1, error: 1, stats });
  expect(run).toHaveBeenCalledTimes(2);
  expect(run).toHaveBeenLastCalledWith(expect.any(String), ['file.js'], expect.objectContaining({ dry: false }));
});
