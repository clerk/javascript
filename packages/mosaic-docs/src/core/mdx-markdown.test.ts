import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mdxToMarkdown } from './mdx-markdown.ts';

void test('drops Steps wrapper lines and keeps the steps', () => {
  const source = '# Setup\n\n<Steps>\n\n## Install\n\nRun it.\n\n</Steps>\n\n## Verify\n';
  assert.equal(mdxToMarkdown(source), '# Setup\n\n## Install\n\nRun it.\n\n## Verify\n');
});

void test('keeps Steps inside a code fence', () => {
  const source = '```mdx\n<Steps>\n\n## Install\n\n</Steps>\n```\n';
  assert.equal(mdxToMarkdown(source), source);
});

void test('drops export blocks', () => {
  const source = "export const metadata = {\n  title: 'Setup',\n};\n\n# Setup\n\nRun it.\n";
  assert.equal(mdxToMarkdown(source), '# Setup\n\nRun it.\n');
});

void test('keeps export lines inside a code fence', () => {
  const source = '```ts\nexport const a = 1;\n\n```\n';
  assert.equal(mdxToMarkdown(source), source);
});
