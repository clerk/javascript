import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { expect, it } from 'vitest';

import { notification } from './mosaic-flaky-notification.mjs';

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
          GITHUB_OUTPUT: path.join(dir, 'output'),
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
    expect(fs.readFileSync(path.join(dir, 'output'), 'utf8')).toBe('has-flakes=true\n');
    const { payload } = notification(report, [], Date.now());
    expect(payload.blocks[0].text.text).toContain('Mosaic flaky tests');
    expect(payload.blocks[0].text.text).not.toContain('Version packages');

    fs.writeFileSync(fixture, "import { test } from 'vitest'; test('passes', () => {});");
    const passed = run();
    expect(passed.status, passed.stderr).toBe(0);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')).flakes).toEqual([]);
    expect(fs.readFileSync(path.join(dir, 'output'), 'utf8')).toBe('has-flakes=true\n');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}, 60000);

const first = { file: 'sign-in.tsx', title: 'new device', platform: 'chromium', error: 'failed' };
const second = { ...first, title: 'social routing' };
const day = 24 * 60 * 60 * 1000;

it('only posts new tests across runs, regardless of platform or error', () => {
  const { history } = notification({ flakes: [first] }, [], 0);
  const repeat = { ...first, platform: 'webkit', error: 'timeout' };
  expect(notification({ flakes: [repeat] }, history, 1)).toBeNull();
  const mixed = notification({ flakes: [repeat, second], runUrl: 'https://example.org/2' }, history, 2);
  expect(mixed.payload.blocks).toHaveLength(2);
  expect(mixed.payload.blocks[0].text.text).toContain('1 test passed');
  expect(mixed.payload.blocks[0].text.text).toContain('https://example.org/2');
  expect(mixed.payload.blocks[1].text.text).toContain(second.title);
  expect(notification({ flakes: [first, second] }, mixed.history, day - 1)).toBeNull();
  const next = notification({ flakes: [first, second] }, mixed.history, day);
  expect(next.payload.blocks).toHaveLength(2);
  expect(next.payload.blocks[1].text.text).toContain(first.title);
});

it('keeps identically named tests in different files separate', () => {
  const { history } = notification({ flakes: [first] }, [], 0);
  const other = { ...first, file: 'other.tsx' };
  expect(notification({ flakes: [other] }, history, 1).payload.blocks[1].text.text).toContain(other.file);
});

it('only suppresses tests shown within the Slack block limit', () => {
  const flakes = Array.from({ length: 50 }, (_, i) => ({ ...first, title: String(i) }));
  const { payload, history } = notification({ flakes }, [], 0);
  expect(payload.blocks).toHaveLength(50);
  expect(payload.blocks.at(-1).text.text).toContain('run artifact');
  expect(notification({ flakes }, history, 1).payload.blocks[0].text.text).toContain('2 tests passed');
});

it('warns for new files and only sends eligible tests with the source PR link', () => {
  const dir = fs.mkdtempSync(path.join(import.meta.dirname, '.mosaic-notify-'));
  try {
    const added = { ...first, file: 'src/new.test.tsx' };
    const existing = { ...second, file: 'src/existing.test.tsx' };
    const report = path.join(dir, 'mosaic-flaky/report.json');
    const output = path.join(dir, 'output');
    fs.mkdirSync(path.dirname(report));
    fs.writeFileSync(report, JSON.stringify({ flakes: [added, existing] }));
    fs.writeFileSync(path.join(dir, 'mosaic-added'), `${added.file}\0`);
    const prUrl = 'https://github.com/clerk/javascript/pull/11367';
    const run = spawnSync(process.execPath, [path.join(import.meta.dirname, 'mosaic-flaky-notification.mjs')], {
      env: { ...process.env, RUNNER_TEMP: dir, GITHUB_OUTPUT: output, PR_URL: prUrl },
      encoding: 'utf8',
    });
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain(`::warning file=packages/mosaic/${added.file}::`);
    const payload = JSON.parse(fs.readFileSync(output, 'utf8').slice('payload='.length));
    expect(payload.blocks).toHaveLength(2);
    expect(payload.blocks[0].text.text).toContain(`<${prUrl}|#11367>`);
    expect(payload.blocks[1].text.text).toContain(existing.file);
    const history = JSON.parse(fs.readFileSync(path.join(dir, 'notified.json'), 'utf8'));
    expect(history).toHaveLength(1);
    expect(history[0][0]).toContain(existing.file);
    expect(JSON.parse(fs.readFileSync(report, 'utf8')).flakes).toHaveLength(2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

it('excludes exact paths and directory globs without starting a cooldown', () => {
  const nested = { ...first, file: 'src/auth/__tests__/form.test.tsx' };
  const other = { ...second, file: 'src/auth-other/form.test.tsx' };
  const patterns = [first.file, 'src/auth/**'];
  const record = { flakes: [first, nested] };
  expect(notification(record, [], 0, patterns)).toBeNull();
  const mixed = notification({ flakes: [...record.flakes, other] }, [], 0, patterns);
  expect(mixed.payload.blocks).toHaveLength(2);
  expect(mixed.payload.blocks[1].text.text).toContain(other.file);
  expect(notification(record, mixed.history, 1).payload.blocks[0].text.text).toContain('2 tests passed');
});
