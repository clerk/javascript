import { fileURLToPath } from 'node:url';

import createMDX from '@next/mdx';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

import { watchGuides } from './scripts/generate-docs.mjs';

/** @type {import('next').NextConfig} */
const nextConfig = {
  pageExtensions: ['ts', 'tsx', 'mdx'],
  headers() {
    return [{ source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] }];
  },
  redirects() {
    return [
      { source: '/docs', destination: '/docs/setup', permanent: true },
      { source: '/docs.md', destination: '/docs/setup.md', permanent: true },
    ];
  },
  rewrites() {
    return [{ source: '/docs/:path*.md', destination: '/llms.mdx/docs/:path*' }];
  },
};

const withMDX = createMDX({
  options: {
    remarkPlugins: [fileURLToPath(new URL('./src/core/remark-headings.ts', import.meta.url))],
  },
});

export default function config(phase) {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    watchGuides();
  }
  return withMDX(nextConfig);
}
