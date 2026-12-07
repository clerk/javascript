import { describe, expect, it } from 'vitest';

import { createHeadInjector } from '../head-injector';

const MARK = 0x01;
const PAYLOAD = '<meta name=clerk-property-marker>';
const encoder = new TextEncoder();
const SYMBOLS = ['<', '>', '/', '!', '-', '"', "'", '=', ' '];
const CHARS = [...SYMBOLS, ...'headbosycriptl'];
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

async function run(chunks: Uint8Array[], payload = Uint8Array.of(MARK)) {
  const writer = createHeadInjector(payload);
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

function allStrings(alphabet: string[], maxLength: number) {
  const out = [''];
  let previous = [''];
  for (let length = 1; length <= maxLength; length++) {
    previous = previous.flatMap(prefix => alphabet.map(symbol => prefix + symbol));
    out.push(...previous);
  }
  return out;
}

function compositions(bytes: Uint8Array) {
  const result: Uint8Array[][] = [];
  for (let mask = 0; mask < 1 << Math.max(0, bytes.length - 1); mask++) {
    const chunks: Uint8Array[] = [];
    let start = 0;
    for (let i = 1; i < bytes.length; i++) {
      if (mask & (1 << (i - 1))) {
        chunks.push(bytes.slice(start, i));
        start = i;
      }
    }
    chunks.push(bytes.slice(start));
    result.push(chunks);
  }
  return result;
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

async function payloadElement(html: string) {
  const output = new TextDecoder().decode(await run([encoder.encode(html)], encoder.encode(PAYLOAD)));
  return new DOMParser().parseFromString(output, 'text/html').querySelector('meta[name=clerk-property-marker]');
}

describe('createHeadInjector properties', () => {
  it('keeps every input byte, inserts at most once, and ignores chunking, for all strings of up to 3 characters over a 23-character alphabet', async () => {
    for (const html of allStrings(CHARS, 3)) {
      const bytes = encoder.encode(html);
      await checkInvariants(bytes, compositions(bytes));
    }
  });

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

  it('puts the payload in the document head for a typical page', async () => {
    const meta = await payloadElement('<!DOCTYPE html><html><head><title>t</title></head><body></body></html>');
    expect(meta?.parentElement?.tagName).toBe('HEAD');
  });

  it.fails('puts the payload in the head when a script uses the <!--<script> double-escaped state', async () => {
    const meta = await payloadElement('<head><script><!--<script></script></head>--></script></head><body>');
    expect(meta?.parentElement?.tagName).toBe('HEAD');
  });

  it.fails('creates the payload element when </head> sits inside an svg CDATA section', async () => {
    const meta = await payloadElement('<head><svg><![CDATA[></head>]]></svg><body>');
    expect(meta).not.toBeNull();
  });

  it.fails('creates the payload element when the only <body> follows an svg <title>', async () => {
    const meta = await payloadElement('<svg><title><body>');
    expect(meta).not.toBeNull();
  });

  it.fails('inserts nothing before a <body tag that the stream cuts off before it closes', async () => {
    const output = strip(await run([encoder.encode('<body ')]));
    expect(output.count).toBe(0);
  });
});
