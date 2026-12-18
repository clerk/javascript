import { resolve } from 'node:path';

import stylex from '@stylexjs/unplugin/vite';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import type { BrowserCommand } from 'vitest/node';

import { mosaicLightningCssTargets } from './stylex-lightningcss.config.mjs';

const mosaicPath = resolve(import.meta.dirname, 'src');

function createStylexPlugin({ runtimeInjection = false } = {}) {
  return stylex({
    dev: true,
    runtimeInjection,
    unstable_moduleResolution: { type: 'commonJS', rootDir: mosaicPath },
    lightningcssOptions: { targets: mosaicLightningCssTargets },
  });
}
const parkPointer: BrowserCommand<[]> = async ({ page }) => {
  await page.mouse.move(-1, -1);
};
const browserCommands = { parkPointer };
const pointerSetup = resolve(import.meta.dirname, 'vitest.setup.pointer.mts');

/**
 * Chromium encodes PNG and JPEG from a canvas only during main thread idle time, and on a busy page it waits up to 5.7s
 * before encoding anyway, past the 5s test timeout. Chromium turns this off for its own web tests the same way. See
 * canvas_async_blob_creator.cc in Blink.
 */
function chromiumWithoutIdleEncoding() {
  return playwright({ launchOptions: { args: ['--enable-blink-features=NoIdleEncodingForWebTests'] } });
}

const featureTests = 'src/**/*.feature.test.tsx';
const visualTests = 'src/**/*.visual.test.tsx';
const webkitTests = 'src/**/*.webkit.test.tsx';
const browserTests = 'src/**/*.browser.test.tsx';
const happyDomTests = 'src/**/*.happy-dom.test.?(c|m)[jt]s?(x)';
const browserDependencies = [
  '@clerk/clerk-js',
  '@wallet-standard/core',
  '@testing-library/jest-dom/matchers',
  '@testing-library/react',
  '@testing-library/user-event',
  'msw',
  'msw/browser',
];

export default defineConfig({
  plugins: [react({ jsxRuntime: 'automatic' })],
  test: {
    watch: false,
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        resources: 'usable',
      },
    },
    globals: false,
    restoreMocks: true,
    unstubGlobals: true,
    exclude: ['node_modules/**', 'dist/**'],
    testTimeout: 5000,
    // Primitives ran as their own package on happy-dom with no setup beyond matchers, so they
    // never picked up the requestAnimationFrame mock in the Mosaic setup (it changes floating-ui's
    // focus-on-open timing). Keeping them on their own project here, instead of folding them into
    // the jsdom project, preserves that behavior post-move.
    projects: [
      {
        extends: true,
        test: {
          name: 'primitives',
          environment: 'happy-dom',
          include: [
            'src/primitives/**/*.test.?(c|m)[jt]s?(x)',
            'src/primitives/**/*.spec.?(c|m)[jt]s?(x)',
            happyDomTests,
          ],
          exclude: [webkitTests, browserTests, visualTests],
          setupFiles: ['./src/primitives/test-utils/vitest.setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'lint-rules',
          environment: 'node',
          include: ['lint/**/*.test.ts', '../../scripts/mosaic-default-contexts.test.mts'],
          setupFiles: ['./lint/vitest.setup.ts'],
        },
      },
      {
        extends: true,
        plugins: [createStylexPlugin()],
        test: {
          name: 'mosaic',
          include: ['**/*.test.?(c|m)[jt]s?(x)', '**/*.spec.?(c|m)[jt]s?(x)'],
          exclude: [
            'lint/**',
            'src/primitives/**',
            happyDomTests,
            featureTests,
            webkitTests,
            browserTests,
            visualTests,
          ],
          setupFiles: [resolve(import.meta.dirname, 'vitest.setup.mts')],
        },
      },
      {
        extends: true,
        plugins: [createStylexPlugin({ runtimeInjection: true })],
        publicDir: 'test/public',
        server: {
          warmup: {
            clientFiles: ['./src/**/*.modal-content.tsx'],
          },
        },
        optimizeDeps: {
          include: [...browserDependencies, '@stylexjs/stylex/lib/stylex-inject'],
        },
        test: {
          name: 'feature',
          include: [featureTests],
          setupFiles: [resolve(import.meta.dirname, 'vitest.setup.browser.mts'), pointerSetup],
          browser: {
            enabled: true,
            commands: browserCommands,
            headless: true,
            provider: chromiumWithoutIdleEncoding(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
      {
        extends: true,
        plugins: [createStylexPlugin()],
        publicDir: 'test/public',
        optimizeDeps: { include: [...browserDependencies, 'qrcode.react'] },
        test: {
          name: 'visual',
          include: [visualTests],
          setupFiles: [
            resolve(import.meta.dirname, 'vitest.setup.browser.mts'),
            resolve(import.meta.dirname, 'vitest.setup.visual.mts'),
            pointerSetup,
          ],
          browser: {
            enabled: true,
            commands: browserCommands,
            headless: true,
            viewport: { width: 1280, height: 900 },
            provider: playwright({
              contextOptions: {
                colorScheme: 'light',
                deviceScaleFactor: 1,
                locale: 'en-US',
                timezoneId: 'UTC',
                reducedMotion: 'reduce',
              },
            }),
            instances: [{ browser: 'chromium' }],
            expect: {
              toMatchScreenshot: {
                comparatorName: 'pixelmatch',
                comparatorOptions: { threshold: 0, allowedMismatchedPixelRatio: 0 },
              },
            },
          },
        },
      },
      {
        extends: true,
        plugins: [createStylexPlugin()],
        test: {
          name: 'webkit',
          include: [webkitTests],
          setupFiles: [pointerSetup],
          browser: {
            enabled: true,
            commands: browserCommands,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'webkit' }],
          },
        },
      },
      {
        extends: true,
        plugins: [createStylexPlugin({ runtimeInjection: true })],
        optimizeDeps: { include: [...browserDependencies, '@stylexjs/stylex/lib/stylex-inject', 'axe-core'] },
        test: {
          name: 'browser',
          include: [browserTests],
          setupFiles: [pointerSetup],
          browser: {
            enabled: true,
            commands: browserCommands,
            headless: true,
            provider: chromiumWithoutIdleEncoding(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
