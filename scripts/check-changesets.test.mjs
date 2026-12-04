import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { checkChangesets } from './check-changesets.mjs';

function makeFixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'check-changesets-'));
  for (const [relPath, content] of Object.entries(files)) {
    const full = join(dir, relPath);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, content);
  }
  return dir;
}

describe('checkChangesets', () => {
  it('passes valid empty and published changesets', () => {
    const dir = makeFixture({
      'packages/shared/package.json': JSON.stringify({ name: '@clerk/shared', version: '1.0.0' }),
      'packages/mosaic-docs/package.json': JSON.stringify({ name: '@clerk/mosaic-docs', private: true }),
      '.changeset/empty.md': '---\n---\n',
      '.changeset/valid.md': "---\n'@clerk/shared': patch\n---\n\nFix retry timing.\n",
    });
    try {
      assert.deepEqual(checkChangesets(dir), []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejects private packages, nested .changeset dirs, and empty bodies', () => {
    const dir = makeFixture({
      'packages/mosaic-docs/package.json': JSON.stringify({ name: '@clerk/mosaic-docs', private: true }),
      'packages/shared/package.json': JSON.stringify({ name: '@clerk/shared', version: '1.0.0' }),
      'packages/shared/.changeset/bad.md': '---\n---\n',
      '.changeset/private.md': "---\n'@clerk/mosaic-docs': patch\n---\n\nOops.\n",
      '.changeset/empty-body.md': "---\n'@clerk/shared': patch\n---\n",
    });
    try {
      const failures = checkChangesets(dir);
      assert.equal(failures.length, 3);
      assert.match(failures[0], /packages\/shared\/\.changeset/);
      assert.match(failures[1], /empty-body\.md/);
      assert.match(failures[2], /private package "@clerk\/mosaic-docs"/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('enforces minor bump and prefix for @clerk/mosaic 0.x breaking changesets', () => {
    const dir = makeFixture({
      'packages/mosaic/package.json': JSON.stringify({ name: '@clerk/mosaic', version: '0.2.0' }),
      '.changeset/bad-mosaic.md': "---\n'@clerk/mosaic': patch\n---\n\nSome intro.\n**Breaking:** Renamed prop.\n",
    });
    try {
      const failures = checkChangesets(dir);
      assert.equal(failures.length, 2);
      assert.match(failures[0], /must use "minor" bump/);
      assert.match(failures[1], /must begin with "\*\*Breaking:\*\*"/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
