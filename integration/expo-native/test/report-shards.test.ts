import '@clerk/internal-mobile-e2e/testing/git-env';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import type { FinishedRun, Report } from 'e2e';
import { findShardReportFiles, mergePlatformReports, reportPlatformShards } from '../src/report-shards.ts';

const WORKTREE = join(import.meta.dirname, '..', '..', '..');
const WORKFLOW = readFileSync(join(WORKTREE, '.github', 'workflows', 'verify-e2e.yml'), 'utf8');

const scratch: string[] = [];
after(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  scratch.push(dir);
  return dir;
}

function makeReport(overrides: {
  id: string;
  startedAt: string;
  finishedAt: string;
  status?: 'passed' | 'failed';
  exitCode?: number;
  results: {
    id: string;
    file: string;
    title: string;
    status: 'passed' | 'failed' | 'flaky' | 'skipped';
    selected?: boolean;
  }[];
}): Report {
  const results = overrides.results.map(item => ({
    id: item.id,
    testId: item.id,
    kind: 'test' as const,
    targetId: 'ios',
    platform: 'ios',
    file: item.file,
    titlePath: [item.title],
    tags: [],
    selected: item.selected ?? true,
    status: item.status,
    attempts: item.status === 'skipped' ? [] : [{ index: 0, status: item.status === 'failed' ? 'failed' : 'passed', durationMs: 1000, artifacts: [], steps: [] }],
  }));
  return {
    schemaVersion: 'report-1',
    run: {
      id: overrides.id,
      specVersion: '1',
      runner: { name: 'e2e', version: '0.26.0' },
      project: { id: 'clerk-expo', configDigest: 'abc' },
      environment: { os: 'darwin', arch: 'arm64', node: '24.15.0' },
      startedAt: overrides.startedAt,
      finishedAt: overrides.finishedAt,
      durationMs: Date.parse(overrides.finishedAt) - Date.parse(overrides.startedAt),
      status: overrides.status ?? 'passed',
      exitCode: overrides.exitCode ?? 0,
      targets: [],
      limits: {},
      results,
      serialGroups: [],
      errors: [],
      summary: {
        discovered: results.length,
        selected: results.length,
        executed: results.filter(r => r.attempts.length > 0).length,
        passed: results.filter(r => r.status === 'passed').length,
        failed: results.filter(r => r.status === 'failed').length,
        interrupted: 0,
        flaky: results.filter(r => r.status === 'flaky').length,
        skipped: results.filter(r => r.status === 'skipped').length,
      },
      usage: { discoveredResults: results.length },
    },
  } as unknown as Report;
}

describe('shard report aggregation', () => {
  it('merges disjoint shard reports into one platform report with combined summary and worst status', () => {
    const shard1 = makeReport({
      id: 'run-1',
      startedAt: '2026-12-12T10:00:00.000Z',
      finishedAt: '2026-12-12T10:02:00.000Z',
      results: [
        { id: 't1', file: 'specs/features/a.e2e.ts', title: 'passes', status: 'passed' },
        { id: 't2', file: 'specs/features/b.e2e.ts', title: 'flaky', status: 'flaky' },
      ],
    });
    const shard2 = makeReport({
      id: 'run-2',
      startedAt: '2026-12-12T10:00:30.000Z',
      finishedAt: '2026-12-12T10:03:00.000Z',
      status: 'failed',
      exitCode: 1,
      results: [{ id: 't3', file: 'specs/features/c.e2e.ts', title: 'fails', status: 'failed' }],
    });

    const merged = mergePlatformReports([shard1, shard2]);
    assert.equal(merged.run.status, 'failed');
    assert.equal(merged.run.exitCode, 1);
    assert.equal(merged.run.startedAt, '2026-12-12T10:00:00.000Z');
    assert.equal(merged.run.finishedAt, '2026-12-12T10:03:00.000Z');
    assert.equal(merged.run.durationMs, 180_000);
    assert.deepEqual(
      merged.run.results.map(r => r.id),
      ['t1', 't2', 't3'],
    );
    assert.deepEqual(merged.run.summary, {
      discovered: 3,
      selected: 3,
      executed: 3,
      passed: 1,
      failed: 1,
      interrupted: 0,
      flaky: 1,
      skipped: 0,
    });
  });

  it('finds all shard report.json files and invokes the reporter once with the merged run', async () => {
    const dir = tempDir('verify-expo-shards-');
    const s1 = join(dir, 'verify-e2e-ios-shard-1', 'r1', 'e2e');
    const s2 = join(dir, 'verify-e2e-ios-shard-2', 'r2', 'e2e');
    mkdirSync(s1, { recursive: true });
    mkdirSync(s2, { recursive: true });
    writeFileSync(
      join(s1, 'report.json'),
      JSON.stringify(
        makeReport({
          id: 'r1',
          startedAt: '2026-12-12T10:00:00.000Z',
          finishedAt: '2026-12-12T10:01:00.000Z',
          results: [{ id: 'a1', file: 'specs/features/a.e2e.ts', title: 'one', status: 'passed' }],
        }),
      ),
    );
    writeFileSync(
      join(s2, 'report.json'),
      JSON.stringify(
        makeReport({
          id: 'r2',
          startedAt: '2026-12-12T10:00:05.000Z',
          finishedAt: '2026-12-12T10:02:00.000Z',
          results: [{ id: 'b1', file: 'specs/features/b.e2e.ts', title: 'two', status: 'passed' }],
        }),
      ),
    );

    assert.equal(findShardReportFiles(dir).length, 2);

    const seen: FinishedRun[] = [];
    const lines = await reportPlatformShards({
      platform: 'ios',
      evidenceDir: dir,
      jobResult: 'success',
      onRunFinished: async run => {
        seen.push(run);
        return [{ text: 'posted once' }];
      },
    });
    assert.deepEqual(lines, ['posted once']);
    assert.equal(seen.length, 1);
    assert.equal(seen[0]!.status, 'passed');
    assert.deepEqual(
      seen[0]!.report.run.results.map(r => r.id),
      ['a1', 'b1'],
    );
  });

  it('marks the merged report failed if a shard job failed before writing a report', async () => {
    const dir = tempDir('verify-expo-shards-crash-');
    const s1 = join(dir, 'verify-e2e-android-shard-1', 'r1', 'e2e');
    mkdirSync(s1, { recursive: true });
    writeFileSync(
      join(s1, 'report.json'),
      JSON.stringify(
        makeReport({
          id: 'r1',
          startedAt: '2026-12-12T10:00:00.000Z',
          finishedAt: '2026-12-12T10:01:00.000Z',
          results: [{ id: 'a1', file: 'specs/features/a.e2e.ts', title: 'one', status: 'passed' }],
        }),
      ),
    );

    let captured: FinishedRun | null = null;
    await reportPlatformShards({
      platform: 'android',
      evidenceDir: dir,
      jobResult: 'failure',
      onRunFinished: async run => {
        captured = run;
      },
    });
    assert.ok(captured !== null);
    assert.equal((captured as FinishedRun).status, 'failed');
    assert.equal((captured as FinishedRun).exitCode, 1);
    assert.equal((captured as FinishedRun).report.run.errors.length, 1);
  });

  it('skips reporting when no shard reports exist', async () => {
    const dir = tempDir('verify-expo-shards-empty-');
    let called = false;
    const lines = await reportPlatformShards({
      platform: 'ios',
      evidenceDir: dir,
      onRunFinished: async () => {
        called = true;
      },
    });
    assert.equal(called, false);
    assert.match(lines[0] ?? '', /no ios shard reports found/);
  });
});

describe('verify-e2e.yml platform decoupling and aggregated PR reporting', () => {
  const jobBlock = (name: string): string => {
    const marker = `\n  ${name}:\n`;
    const start = WORKFLOW.indexOf(marker);
    assert.notEqual(start, -1, `missing job ${name}`);
    const rest = WORKFLOW.slice(start + 1);
    const next = rest.slice(1).search(/\n {2}[\w-]+:\n/);
    return next === -1 ? rest : rest.slice(0, next + 1);
  };

  it('decouples iOS and Android prepare and shard jobs so neither blocks or skips the other', () => {
    assert.match(jobBlock('e2e-ios'), /^ {4}needs: prepare-ios$/m);
    assert.match(jobBlock('e2e-android'), /^ {4}needs: prepare-android$/m);
  });

  it('keeps --github-report and pull-requests: write off shard jobs and reports once per platform in report-pr', () => {
    for (const shardJob of ['e2e-ios', 'e2e-android']) {
      const text = jobBlock(shardJob);
      assert.ok(!text.includes('--github-report'), `${shardJob} must not pass --github-report`);
      assert.ok(!text.includes('pull-requests: write'), `${shardJob} must not request pull-requests: write`);
    }
    const report = jobBlock('report-pr');
    assert.match(report, /^ {6}pull-requests: write$/m);
    assert.ok(report.includes('report-shards.ts" ios'));
    assert.ok(report.includes('report-shards.ts" android'));
  });
});
