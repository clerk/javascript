import fs from 'node:fs';
import path from 'node:path';

export default class MosaicFlakyReporter {
  onTestRunEnd(modules) {
    const env = process.env;
    const dir = env.MOSAIC_FLAKY_DIR;
    if (!dir) {
      throw new Error('MOSAIC_FLAKY_DIR is required');
    }
    const flakes = modules.flatMap(module =>
      [...module.children.allTests()]
        .filter(test => test.result().state === 'passed' && test.diagnostic()?.retryCount > 0)
        .map(test => ({
          platform: test.project.name,
          file: module.relativeModuleId,
          title: test.fullName,
          error: test.result().errors?.[0]?.message ?? '',
        })),
    );
    const runUrl = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}/attempts/${env.GITHUB_RUN_ATTEMPT}`;
    const record = { runUrl, commit: env.GITHUB_SHA, flakes };
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'report.json'), `${JSON.stringify(record, null, 2)}\n`);
    if (flakes.length && env.GITHUB_OUTPUT) {
      fs.appendFileSync(env.GITHUB_OUTPUT, 'has-flakes=true\n');
    }
  }
}
