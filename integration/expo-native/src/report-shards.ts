import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { github } from '@e2e-dev/github';
import { protectGitHubTokens } from '@clerk/internal-mobile-e2e/core/github-report';
import type { Platform } from '@clerk/internal-mobile-e2e/core/types';
import { redact } from '@clerk/internal-mobile-e2e/specs/support/secret';
import type { FinishedRun, Report } from 'e2e';

const PACKAGE_DIR = fileURLToPath(new URL('../', import.meta.url));
const POST_TIMEOUT_MS = 60_000;

export function findShardReportFiles(evidenceDir: string): readonly string[] {
  if (!existsSync(evidenceDir)) return [];
  return globSync('**/e2e*/report.json', { cwd: evidenceDir })
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map(file => join(evidenceDir, file));
}

function summarize(
  results: readonly Report['run']['results'][number][],
  serialGroups: readonly Report['run']['serialGroups'][number][],
): Report['run']['summary'] {
  const ranMembers = new Set<string>();
  for (const group of serialGroups) {
    for (const attempt of group.attempts) {
      for (const member of attempt.members) {
        if (member.status !== 'skipped' || member.skip?.cause === 'explicit') {
          ranMembers.add(`${group.id}\u0000${member.testId}`);
        }
      }
    }
  }
  const summary = {
    discovered: results.length,
    selected: 0,
    executed: 0,
    passed: 0,
    failed: 0,
    interrupted: 0,
    flaky: 0,
    skipped: 0,
  };
  for (const result of results) {
    if (
      result.attempts.length > 0 ||
      (result.serialGroupId !== undefined && ranMembers.has(`${result.serialGroupId}\u0000${result.testId}`))
    ) {
      summary.executed += 1;
    }
    if (result.selected === false) continue;
    summary.selected += 1;
    switch (result.status) {
      case 'passed':
        summary.passed += 1;
        break;
      case 'flaky':
        summary.flaky += 1;
        break;
      case 'failed':
      case 'timed-out':
        summary.failed += 1;
        break;
      case 'interrupted':
        summary.interrupted += 1;
        break;
      case 'skipped':
        summary.skipped += 1;
        break;
    }
  }
  return summary;
}

const STATUS_SEVERITY: Readonly<Record<string, number>> = {
  passed: 0,
  interrupted: 1,
  'timed-out': 2,
  failed: 3,
};

export function mergePlatformReports(
  reports: readonly [Report, ...Report[]],
  extraErrors: readonly Report['run']['errors'][number][] = [],
): Report {
  const resultMap = new Map<string, Report['run']['results'][number]>();
  const serialGroupMap = new Map<string, Report['run']['serialGroups'][number]>();
  for (const report of reports) {
    for (const result of report.run.results) {
      const seen = resultMap.get(result.id);
      if (seen === undefined || (result.selected !== false && seen.selected === false)) {
        resultMap.set(result.id, result);
      }
    }
    for (const group of report.run.serialGroups) {
      if (!serialGroupMap.has(group.id)) serialGroupMap.set(group.id, group);
    }
  }
  const results = [...resultMap.values()].sort((a, b) => {
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    const titleA = a.titlePath.join('\u0000');
    const titleB = b.titlePath.join('\u0000');
    if (titleA !== titleB) return titleA < titleB ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  const serialGroups = [...serialGroupMap.values()];
  const errors = [...reports.flatMap(report => report.run.errors), ...extraErrors];
  const summary = summarize(results, serialGroups);
  const first = reports[0];
  let worst = first.run;
  for (const report of reports.slice(1)) {
    if ((STATUS_SEVERITY[report.run.status] ?? 3) > (STATUS_SEVERITY[worst.status] ?? 3)) {
      worst = report.run;
    }
  }
  const hasFailure = summary.failed > 0 || errors.length > 0;
  const status = hasFailure && worst.status === 'passed' ? 'failed' : worst.status;
  const exitCode = hasFailure && worst.exitCode === 0 ? 1 : worst.exitCode;
  const starts = reports.map(report => report.run.startedAt).sort();
  const finishes = reports
    .map(report => report.run.finishedAt)
    .filter((value): value is string => value !== undefined)
    .sort();
  const startedAt = starts[0] ?? first.run.startedAt;
  const finishedAt = finishes.at(-1) ?? first.run.finishedAt;
  const durationMs =
    finishedAt !== undefined && !Number.isNaN(Date.parse(finishedAt)) && !Number.isNaN(Date.parse(startedAt))
      ? Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt))
      : reports.reduce((sum, report) => sum + (report.run.durationMs ?? 0), 0);

  return {
    ...first,
    run: {
      ...first.run,
      startedAt,
      ...(finishedAt === undefined ? {} : { finishedAt }),
      durationMs,
      status,
      exitCode,
      results,
      serialGroups,
      errors,
      summary,
    },
  };
}

export interface ReportShardsOptions {
  readonly platform: Platform;
  readonly evidenceDir: string;
  readonly jobResult?: string;
  readonly packageDir?: string;
  readonly onRunFinished?: (
    run: FinishedRun,
    signal: AbortSignal,
  ) => Promise<readonly { readonly text: string }[] | void>;
}

export async function reportPlatformShards({
  platform,
  evidenceDir,
  jobResult,
  packageDir = PACKAGE_DIR,
  onRunFinished,
}: ReportShardsOptions): Promise<readonly string[]> {
  protectGitHubTokens(process.env);
  const files = findShardReportFiles(evidenceDir);
  if (files.length === 0) return [`not reported: no ${platform} shard reports found in ${evidenceDir}`];
  const parsed = files.map(file => JSON.parse(readFileSync(file, 'utf8')) as Report);
  const [first, ...rest] = parsed;
  if (first === undefined) return [`not reported: no ${platform} shard reports found in ${evidenceDir}`];

  const extraErrors: Report['run']['errors'][number][] =
    jobResult === 'failure' && parsed.every(report => report.run.status === 'passed')
      ? [
          {
            category: 'infrastructure',
            code: 'SHARD_FAILED',
            message: `One or more ${platform} shards failed before writing a report.`,
            retryable: false,
          },
        ]
      : [];

  const report = mergePlatformReports([first, ...rest], extraErrors);
  const firstFile = files[0]!;
  const run: FinishedRun = {
    report,
    status: report.run.status,
    exitCode: report.run.exitCode,
    projectRoot: packageDir,
    reportPath: firstFile,
    outputDir: dirname(firstFile),
    artifactsRoot: join(dirname(firstFile), 'results'),
    aiTracePath: undefined,
    traces: new Map(),
    redact,
  };
  const finish = onRunFinished ?? github({ key: platform }).onRunFinished!;
  const rows = await finish(run, AbortSignal.timeout(POST_TIMEOUT_MS));
  return (rows ?? []).map(row => row.text);
}

if (import.meta.main) {
  const [platform, evidenceDir, jobResult] = process.argv.slice(2);
  if ((platform !== 'ios' && platform !== 'android') || !evidenceDir) {
    console.error('usage: report-shards.ts <ios|android> <evidenceDir> [jobResult]');
    process.exit(2);
  }
  const lines = await reportPlatformShards({ platform, evidenceDir, jobResult });
  for (const line of lines) console.log(line);
}
