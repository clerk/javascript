import { resolve } from 'node:path';

import stylexBabelPlugin from '@stylexjs/babel-plugin';
import stylexPlugin from '@stylexjs/rollup-plugin';
import { transform } from 'lightningcss';
import { defineConfig, type Rolldown } from 'tsdown';

import { baseSheet, optionalSheets, withoutBaseRules } from './scripts/stylex-sheets.mjs';
import { mosaicLightningCssTargets } from './stylex-lightningcss.config.mjs';

type StylexRule = [key: string, css: { ltr: string; rtl?: string | null }, priority: number];

const sheets = [baseSheet, ...optionalSheets];
const entryPath = (entry: string) => resolve(import.meta.dirname, entry);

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

      const rulesOf = (entry: string) => [...reachable(entryPath(entry))].flatMap(id => rulesById.get(id) ?? []);
      const baseRules = rulesOf(baseSheet.entry);
      const sheetRules = [
        [baseSheet.fileName, baseRules] as const,
        ...optionalSheets.map(
          ({ fileName, entry }) => [fileName, withoutBaseRules(baseRules, rulesOf(entry))] as const,
        ),
      ];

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
  entry: sheets.map(({ entry }) => entryPath(entry)),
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
    for (const { fileName } of sheets) {
      await cp(`./dist-css/${fileName}`, `./dist/${fileName}`);
    }
    await rm('./dist-css', { recursive: true, force: true });
    await rm('./dist/styles.partial.css', { force: true });
    await rm('./dist/index.js.map', { force: true });
  },
});
