import { describe, expect, it } from 'vitest';

import { createHeadInjector } from '../head-injector';

const MARK = 0x01;
const encoder = new TextEncoder();
const SYMBOLS = ['<', '>', '/', '!', '-', '"', "'", '=', ' '];
const TOKENS = [
  ...SYMBOLS,
  '\n',
  '?',
  'x',
  'head',
  'HEAD',
  'body',
  'script',
  'style',
  'title',
  'textarea',
  'noscript',
  'plaintext',
  'é',
  '😀',
  '<!--',
  '-->',
  '</',
  '<head>',
  '</head>',
  '<body>',
  '<script>',
  '</script>',
];

async function run(chunks: Uint8Array[]) {
  const writer = createHeadInjector(Uint8Array.of(MARK));
  const reader = writer.readable.getReader();
  const write = (async () => {
    const w = writer.writable.getWriter();
    for (const chunk of chunks) {
      await w.write(chunk);
    }
    await w.close();
  })();
  const parts: number[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    parts.push(...value);
  }
  await write;
  return Uint8Array.from(parts);
}

function strip(output: Uint8Array) {
  const kept: number[] = [];
  let count = 0;
  let position = -1;
  output.forEach(byte => {
    if (byte === MARK) {
      count++;
      position = position === -1 ? kept.length : position;
    } else {
      kept.push(byte);
    }
  });
  return { count, position, rest: kept };
}

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function checkInvariants(input: Uint8Array, splits: Uint8Array[][]) {
  const whole = strip(await run([input]));
  expect(whole.rest).toEqual(Array.from(input));
  expect(whole.count).toBeLessThanOrEqual(1);
  for (const chunks of splits) {
    expect(strip(await run(chunks)), chunks.map(c => c.length).join(',')).toEqual(whole);
  }
}

describe('createHeadInjector properties', () => {
  it('keeps every input byte, inserts at most once, and ignores chunking, for 300 seeded random token strings', async () => {
    const random = seeded(20261208);
    for (let n = 0; n < 300; n++) {
      const length = 1 + Math.floor(random() * 30);
      const html = Array.from({ length }, () => TOKENS[Math.floor(random() * TOKENS.length)]).join('');
      const bytes = encoder.encode(html);
      const oneByte = Array.from(bytes, b => Uint8Array.of(b));
      const a = Math.floor(random() * (bytes.length + 1));
      const b = a + Math.floor(random() * (bytes.length + 1 - a));
      await checkInvariants(bytes, [oneByte, [bytes.slice(0, a), bytes.slice(a, b), bytes.slice(b)]]);
    }
  });
});
