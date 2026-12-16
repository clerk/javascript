import fs from 'node:fs';
import path from 'node:path';

import exclusions from './mosaic-flaky-exclusions.json' with { type: 'json' };
import { flakeKey, flakyPayload } from './verify-flaky.mjs';

export function notification(record, history, now, patterns = []) {
  const cutoff = now - 24 * 60 * 60 * 1000;
  const recent = new Map(history.filter(([, timestamp]) => timestamp > cutoff));
  const flakes = record.flakes.filter(
    flake => !recent.has(flakeKey(flake)) && !patterns.some(pattern => path.posix.matchesGlob(flake.file, pattern)),
  );
  const keys = [...new Set(flakes.map(flakeKey))];
  if (!keys.length) {
    return null;
  }

  const overflow = keys.length > 49;
  const shown = new Set(overflow ? keys.slice(0, 48) : keys);
  const visible = flakes.filter(flake => shown.has(flakeKey(flake)));
  const heading = ['*:warning: Mosaic flaky tests*'];
  if (record.prUrl) {
    heading.push(`*Pull request:* <${record.prUrl}|#${record.prUrl.split('/').at(-1)}>`);
  }
  const payload = flakyPayload([{ ...record, flakes: visible }], heading);
  if (overflow) {
    payload.blocks.push({
      type: 'section',
      text: { type: 'mrkdwn', text: 'More flaky tests are listed in the run artifact.' },
    });
  }
  for (const key of shown) {
    recent.set(key, now);
  }
  return { payload, history: [...recent] };
}

if (import.meta.main) {
  const report = JSON.parse(fs.readFileSync(path.join(process.env.RUNNER_TEMP, 'mosaic-flaky/report.json'), 'utf8'));
  const file = path.join(process.env.RUNNER_TEMP, 'notified.json');
  const history = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  const added = new Set(fs.readFileSync(path.join(process.env.RUNNER_TEMP, 'mosaic-added'), 'utf8').split('\0'));
  const flakes = report.flakes.filter(flake => !added.has(flake.file));
  for (const file of new Set(report.flakes.map(flake => flake.file))) {
    if (added.has(file)) {
      const name = file.replace(/[%:,\r\n]/g, encodeURIComponent);
      console.log(
        `::warning file=packages/mosaic/${name}::A test in this new file passed only on retry. See the Mosaic flake report.`,
      );
    }
  }
  const result = notification({ ...report, flakes, prUrl: process.env.PR_URL }, history, Date.now(), exclusions);
  if (result) {
    fs.writeFileSync(file, JSON.stringify(result.history));
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `payload=${JSON.stringify(result.payload)}\n`);
  }
}
