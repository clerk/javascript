import fs from 'node:fs';
import path from 'node:path';

import { flakyPayload } from './verify-flaky.mjs';

export default class MosaicFlakyReporter {
  onTestRunEnd(modules) {
    const env = process.env;
    const dir = env.MOSAIC_FLAKY_DIR;
    if (!dir) {
      throw new Error('MOSAIC_FLAKY_DIR is required');
    }
    // Sign-in is still being built across a stack of PRs, so its flakes are left out for now.
    const flakes = modules.flatMap(module =>
      [...module.children.allTests()]
        .filter(
          test =>
            test.result().state === 'passed' &&
            test.diagnostic()?.retryCount > 0 &&
            !module.relativeModuleId.startsWith('src/features/sign-in/'),
        )
        .map(test => ({
          platform: test.project.name,
          file: module.relativeModuleId,
          title: test.fullName,
          error: test.result().errors?.[0]?.message ?? '',
        })),
    );
    const runUrl = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}/attempts/${env.GITHUB_RUN_ATTEMPT}`;
    const record = { runUrl, commit: env.GITHUB_SHA, flakes };
    const payload = flakyPayload([record], ['*:warning: Mosaic flaky tests*']);
    if (payload && payload.blocks.length > 50) {
      payload.blocks = payload.blocks.slice(0, 49);
      payload.blocks.push({
        type: 'section',
        text: { type: 'mrkdwn', text: 'More flaky tests are listed in the run artifact.' },
      });
    }
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'report.json'), `${JSON.stringify(record, null, 2)}\n`);
    fs.writeFileSync(path.join(dir, 'payload.json'), `${JSON.stringify(payload)}\n`);
  }
}
