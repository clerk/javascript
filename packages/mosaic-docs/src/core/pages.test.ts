import assert from 'node:assert/strict';
import { test } from 'node:test';

import { groupPages, orderPages, parseMetadata } from './pages.ts';

void test('parses a title, a description and an optional order', () => {
  assert.deepEqual(parseMetadata('setup', { title: 'Setup', description: 'Install it.', order: 1 }), {
    title: 'Setup',
    description: 'Install it.',
    order: 1,
  });
  assert.deepEqual(parseMetadata('setup', { title: 'Setup', description: 'Install it.' }), {
    title: 'Setup',
    description: 'Install it.',
  });
});

void test('parses an optional group', () => {
  assert.deepEqual(parseMetadata('contexts', { title: 'Contexts', description: 'Set defaults.', group: 'Guides' }), {
    title: 'Contexts',
    description: 'Set defaults.',
    group: 'Guides',
  });
});

void test('names the page when its metadata is missing or wrong', () => {
  assert.throws(() => parseMetadata('setup', undefined), /setup: export metadata with a title and a description/);
  assert.throws(() => parseMetadata('setup', { title: 'Setup' }), /setup: metadata\.description must be a string/);
  assert.throws(
    () => parseMetadata('setup', { title: 'Setup', description: 'Install it.', order: '1' }),
    /setup: metadata\.order must be a number/,
  );
  assert.throws(
    () => parseMetadata('setup', { title: 'Setup', description: 'Install it.', group: 1 }),
    /setup: metadata\.group must be a string/,
  );
});

void test('puts pages with an order first, lowest first, then the rest by title', () => {
  const pages = [{ title: 'Agents' }, { title: 'Theming', order: 2 }, { title: 'Setup', order: 1 }, { title: 'About' }];
  assert.deepEqual(
    orderPages(pages).map(page => page.title),
    ['Setup', 'Theming', 'About', 'Agents'],
  );
});

void test('breaks an order tie by title', () => {
  const pages = [
    { title: 'Theming', order: 1 },
    { title: 'Agents', order: 1 },
  ];
  assert.deepEqual(
    orderPages(pages).map(page => page.title),
    ['Agents', 'Theming'],
  );
});

void test('groups pages in the order their groups first appear', () => {
  const setup = { group: 'Get started', href: '/docs/setup' };
  const button = { group: 'Components', href: '/docs/components/button' };
  const agents = { group: 'Get started', href: '/docs/agents' };
  assert.deepEqual(groupPages([setup, button, agents]), [
    { title: 'Get started', pages: [setup, agents] },
    { title: 'Components', pages: [button] },
  ]);
});

void test('rejects two pages with the same href', () => {
  assert.throws(
    () =>
      groupPages([
        { group: 'Get started', href: '/docs/components' },
        { group: 'Components', href: '/docs/components' },
      ]),
    /Two pages share \/docs\/components/,
  );
});
