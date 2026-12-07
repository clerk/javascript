import { afterEach, describe, expect, it, vi } from 'vitest';

import { CLERK_ASTRO_DATA, CLERK_ASTRO_SAFE_VARS, readHeadData } from '../../utils/head-data';
import { buildClerkHeadTags } from '../build-clerk-head-tags';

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

const PIECES = [
  'https://',
  'cdn.example.com',
  '/',
  'clerk.js',
  '?a=1',
  '"',
  "'",
  '`',
  '<',
  '>',
  '</head>',
  '<script>',
  ' ',
  '\t',
  '\n',
  ' ',
  ' ',
  '=',
  'é',
  '😀',
  'x',
  '$',
];

function hostile(random: () => number, pieces = PIECES) {
  return Array.from({ length: Math.floor(random() * 6) }, () => pieces[Math.floor(random() * pieces.length)]).join('');
}

function publishableKey(frontendApi: string) {
  return `pk_test_${Buffer.from(`${frontendApi}$`).toString('base64')}`;
}

function render(locals: Record<string, unknown>) {
  const tags = buildClerkHeadTags({ auth: () => locals.authResult, ...locals } as never);
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><head>${tags}</head><body></body>`, 'text/html');
  return { tags, doc };
}

const ENV_KEYS = [
  'PUBLIC_CLERK_JS_URL',
  'PUBLIC_CLERK_UI_URL',
  'PUBLIC_CLERK_PROXY_URL',
  'PUBLIC_CLERK_DOMAIN',
  'PUBLIC_CLERK_JS_VERSION',
  'PUBLIC_CLERK_UI_VERSION',
  'PUBLIC_CLERK_SIGN_IN_URL',
] as const;

describe('buildClerkHeadTags properties', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('emits only meta and link start tags with no quotes or end tags, and both data blobs decode, for 400 seeded hostile environments', () => {
    const random = seeded(20261208);
    for (let n = 0; n < 400; n++) {
      vi.unstubAllEnvs();
      for (const key of ENV_KEYS) {
        if (random() < 0.6) {
          vi.stubEnv(key, hostile(random));
        }
      }
      vi.stubEnv('PUBLIC_CLERK_PUBLISHABLE_KEY', publishableKey(hostile(random)));
      if (random() < 0.3) {
        vi.stubEnv('PUBLIC_CLERK_PREFETCH_UI', 'false');
      }
      const authResult = { userId: hostile(random), claims: { note: hostile(random) } };
      const { tags, doc } = render({ authResult, keylessClaimUrl: hostile(random) });

      expect(tags).not.toMatch(/["'`]|<\//);
      expect(doc.body.childNodes).toHaveLength(0);
      const elements = Array.from(doc.head.children);
      expect(elements.map(e => e.tagName).filter(t => t !== 'META' && t !== 'LINK')).toEqual([]);
      expect(elements.filter(e => e.tagName === 'META').map(e => e.getAttribute('name'))).toEqual([
        CLERK_ASTRO_DATA,
        CLERK_ASTRO_SAFE_VARS,
      ]);

      document.head.innerHTML = doc.head.innerHTML;
      expect(readHeadData(CLERK_ASTRO_DATA)).toEqual(authResult);
      expect(readHeadData<Record<string, unknown>>(CLERK_ASTRO_SAFE_VARS)?.domain).toBe(
        process.env.PUBLIC_CLERK_DOMAIN || undefined,
      );
      document.head.innerHTML = '';
    }
  });

  it('preloads exactly the clerk-js URL it is given when that URL is attribute-safe', () => {
    const random = seeded(7);
    const safe = ['https://', 'cdn.example.com', '/', 'clerk.js', '?a=1', '=', 'é', 'x', '$'];
    for (let n = 0; n < 200; n++) {
      vi.unstubAllEnvs();
      const url = `https://cdn.example.com/${hostile(random, safe)}`;
      vi.stubEnv('PUBLIC_CLERK_JS_URL', url);
      vi.stubEnv('PUBLIC_CLERK_PUBLISHABLE_KEY', publishableKey('clerk.example.com'));
      const { doc } = render({ authResult: {} });
      expect(doc.head.querySelector('link')?.getAttribute('href')).toBe(url);
    }
  });

  it.fails(
    'preloads exactly the clerk-js URL it is given when the URL contains a character reference such as &amp;',
    () => {
      const url = 'https://cdn.example.com/clerk.js?a=1&amp;b=2';
      vi.stubEnv('PUBLIC_CLERK_JS_URL', url);
      vi.stubEnv('PUBLIC_CLERK_PUBLISHABLE_KEY', publishableKey('clerk.example.com'));
      const { doc } = render({ authResult: {} });
      expect(doc.head.querySelector('link')?.getAttribute('href')).toBe(url);
    },
  );
});
