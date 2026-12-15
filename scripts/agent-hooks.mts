import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

export type HookFormat = 'exit-code' | 'antigravity';

export interface HookContext {
  format: HookFormat;
  payload: Record<string, unknown>;
  positionals: string[];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseJsonObject(raw: string): Record<string, unknown> {
  if (!raw.trim()) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function readStdin(): string {
  try {
    if (process.stdin.isTTY) {
      return '';
    }
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

export function readHookContext(options?: { allowPositionals?: boolean }): HookContext {
  const { values, positionals } = parseArgs({
    options: {
      format: { type: 'string', default: 'exit-code' },
    },
    allowPositionals: options?.allowPositionals ?? false,
  });

  const format: HookFormat = values.format === 'antigravity' ? 'antigravity' : 'exit-code';
  const payload = parseJsonObject(readStdin());
  return { format, payload, positionals };
}

export function exitClean(format: HookFormat): never {
  if (format === 'antigravity') {
    process.stdout.write('{}\n');
  }
  process.exit(0);
}

export function exitBlocked(format: HookFormat, reason: string): never {
  if (format === 'antigravity') {
    process.stdout.write(`${JSON.stringify({ decision: 'continue', reason })}\n`);
    process.exit(0);
  }
  process.stderr.write(`${reason}\n`);
  process.exit(2);
}

export function findGitRoot(cwd: string): { root: string; stderr: '' } | { root: null; stderr: string } {
  const result = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' });
  if (result.status !== 0) {
    return { root: null, stderr: result.stderr };
  }
  return { root: result.stdout.trim(), stderr: '' };
}

export function extractEditedFilePaths(payload: Record<string, unknown>, format: HookFormat): string[] {
  if (format === 'antigravity') {
    if (payload.error) {
      return [];
    }
    const toolCall = isRecord(payload.toolCall) ? payload.toolCall : null;
    const args = toolCall && isRecord(toolCall.args) ? toolCall.args : null;
    if (!args) {
      return [];
    }
    if (typeof args.Path === 'string' && args.Path) {
      return [path.resolve(args.Path)];
    }
    if (typeof args.TargetFile === 'string' && args.TargetFile) {
      return [path.resolve(args.TargetFile)];
    }
    return [];
  }

  const baseDir = typeof payload.cwd === 'string' && payload.cwd ? payload.cwd : process.cwd();
  const paths = new Set<string>();
  const toolInput = isRecord(payload.tool_input) ? payload.tool_input : null;

  if (toolInput) {
    if (typeof toolInput.file_path === 'string' && toolInput.file_path) {
      paths.add(path.resolve(baseDir, toolInput.file_path));
    }
    if (typeof toolInput.path === 'string' && toolInput.path) {
      paths.add(path.resolve(baseDir, toolInput.path));
    }
    if (Array.isArray(toolInput.paths)) {
      for (const item of toolInput.paths) {
        if (typeof item === 'string' && item) {
          paths.add(path.resolve(baseDir, item));
        }
      }
    }
  }

  const patchText =
    typeof payload.tool_input === 'string'
      ? payload.tool_input
      : toolInput
        ? typeof toolInput.patch === 'string'
          ? toolInput.patch
          : typeof toolInput.input === 'string'
            ? toolInput.input
            : typeof toolInput.command === 'string'
              ? toolInput.command
              : ''
        : '';

  if (patchText) {
    for (const line of patchText.split(/\r?\n/)) {
      const match = /^\*\*\* (?:Add File|Create File|Update File|Move to): (.+)$/.exec(line);
      if (match?.[1]) {
        const target = match[1].trim();
        if (target) {
          paths.add(path.resolve(baseDir, target));
        }
      }
    }
  }

  return Array.from(paths);
}
