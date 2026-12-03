import { resolve } from 'node:path';

import stylexBabelPlugin from '@stylexjs/babel-plugin';
import stylexPlugin from '@stylexjs/rollup-plugin';
import { transform } from 'lightningcss';
import { defineConfig, type Rolldown } from 'tsdown';

import { mosaicLightningCssTargets } from './stylex-lightningcss.config.mjs';

type StylexRule = [key: string, css: { ltr: string; rtl?: string | null }, priority: number];

// Each sheet holds the rules its entry reaches that no earlier sheet holds.
const sheets = {
  'styles.css': resolve(import.meta.dirname, 'src/styles/index.ts'),
  'chart.css': resolve(import.meta.dirname, 'src/styles/chart.ts'),
};

function stylexSheets(): Rolldown.Plugin {
  const stylex = stylexPlugin({ useCSSLayers: true });
  const rulesById = new Map<string, StylexRule[]>();

  return {
    name: 'mosaic-stylex-sheets',
    buildStart() {
      rulesById.clear();
    },
    async transform(code, id) {
      const result = await stylex.transform.call(this, code, id);
      const rules = result?.meta?.stylex as StylexRule[] | undefined;
      if (rules?.length) {
        rulesById.set(id, rules);
      }
      return result;
    },
    generateBundle() {
      const reachable = (entry: string) => {
        const seen = new Set<string>();
        const queue = [entry];
        for (const id of queue) {
          const info = this.getModuleInfo(id);
          if (seen.has(id) || !info) {
            continue;
          }
          seen.add(id);
          queue.push(...info.importedIds, ...info.dynamicallyImportedIds);
        }
        return seen;
      };

      const claimed = new Set<string>();
      const sheetRules = Object.entries(sheets).map(([fileName, entry]) => {
        const rules = [...reachable(entry)].flatMap(id => rulesById.get(id) ?? []).filter(([key]) => !claimed.has(key));
        rules.forEach(([key]) => claimed.add(key));
        return [fileName, rules] as const;
      });

      // StyleX names a layer `priorityN` by its position among the priority levels the sheet
      // contains. An empty rule at every level gives each sheet the same levels, so a layer name
      // means one priority in every sheet and the sheets share one `@layer` order statement.
      const levels = new Set(
        sheetRules.flatMap(([, rules]) => rules.map(([, , priority]) => Math.floor(priority / 1000))),
      );
      const placeholders = [...levels].map((level): StylexRule => [`level-${level}`, { ltr: '' }, level * 1000]);

      for (const [fileName, rules] of sheetRules) {
        const css = stylexBabelPlugin.processStylexRules([...placeholders, ...rules], { useLayers: true });
        const { code } = transform({
          filename: fileName,
          code: Buffer.from(css),
          targets: mosaicLightningCssTargets,
        });
        this.emitFile({ type: 'asset', fileName, source: code.toString() });
      }
    },
  };
}

export default defineConfig({
  entry: Object.values(sheets),
  outDir: './dist-css',
  format: ['esm'],
  dts: false,
  clean: true,
  target: 'es2022',
  platform: 'browser',
  minify: false,
  sourcemap: false,
  tsconfig: './tsconfig.json',
  deps: {
    neverBundle: ['react', 'react-dom', '@stylexjs/stylex', /^@clerk\/headless(\/.*)?$/, /^@clerk\/shared(\/.*)?$/],
    onlyBundle: false,
  },
  plugins: [stylexSheets()],
  onSuccess: async () => {
    const { cp, rm } = await import('node:fs/promises');
    for (const fileName of Object.keys(sheets)) {
      await cp(`./dist-css/${fileName}`, `./dist/${fileName}`);
    }
    await rm('./dist-css', { recursive: true, force: true });
    await rm('./dist/styles.partial.css', { force: true });
    await rm('./dist/index.js.map', { force: true });
  },
});
