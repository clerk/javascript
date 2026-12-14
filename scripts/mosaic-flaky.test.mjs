import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import { expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const cli = path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs');

it('reports retry-passed tests while keeping persistent failures fatal', () => {
  const dir = fs.mkdtempSync(path.join(import.meta.dirname, '.mosaic-flaky-'));
  try {
    const fixture = path.join(dir, 'fixture.test.mjs');
    const config = path.join(dir, 'vitest.config.mjs');
    fs.writeFileSync(
      fixture,
      `
      import { expect, test } from 'vitest';
      let attempts = 0;
      test('passes immediately', () => expect(true).toBe(true));
      test('recovers', () => expect(++attempts).toBe(2));
      test('keeps failing', () => { throw new Error('persistent failure'); });
      test.skip('skipped', () => {});
    `,
    );
    fs.writeFileSync(
      config,
      `export default ${JSON.stringify({
        test: {
          include: [fixture],
          retry: 1,
          reporters: [path.join(import.meta.dirname, 'mosaic-flaky-reporter.mjs')],
        },
      })};`,
    );
    const run = () =>
      spawnSync(process.execPath, [cli, 'run', '--config', config], {
        encoding: 'utf8',
        timeout: 30000,
        env: {
          ...process.env,
          MOSAIC_FLAKY_DIR: dir,
          GITHUB_SERVER_URL: 'https://github.com',
          GITHUB_REPOSITORY: 'clerk/javascript',
          GITHUB_RUN_ID: '42',
          GITHUB_RUN_ATTEMPT: '2',
          GITHUB_SHA: 'abc',
        },
      });
    const failed = run();
    expect(failed.status, failed.stderr).toBe(1);
    const report = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'));
    expect(report.runUrl).toBe('https://github.com/clerk/javascript/actions/runs/42/attempts/2');
    expect(report.commit).toBe('abc');
    expect(report.flakes).toHaveLength(1);
    expect(report.flakes[0].title).toBe('recovers');
    expect(report.flakes[0].error).toContain('expected 1 to be 2');
    const payload = JSON.parse(fs.readFileSync(path.join(dir, 'payload.json'), 'utf8'));
    expect(payload.blocks[0].text.text).toContain('Mosaic flaky tests');
    expect(payload.blocks[0].text.text).not.toContain('Version packages');

    fs.writeFileSync(fixture, "import { test } from 'vitest'; test('passes', () => {});");
    const passed = run();
    expect(passed.status, passed.stderr).toBe(0);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')).flakes).toEqual([]);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'payload.json'), 'utf8'))).toBeNull();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}, 60000);
