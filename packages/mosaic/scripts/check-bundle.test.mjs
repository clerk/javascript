import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const script = resolve(import.meta.dirname, 'check-bundle.mjs');

const validDist = {
  'index.js': `'use client';\nimport { a } from "@clerk/shared/react";\nimport { b } from "@floating-ui/react";\nexport { a, b };\n`,
  'ui.js': `'use client';\nimport { Root } from "./components/thing/thing.js";\nexport { Root };\n`,
  'components/thing.js': `import { thing_parts_exports } from "./thing/thing.parts.js";\nexport { thing_parts_exports as Thing };\n`,
  'components/thing/thing.parts.js': `import { Root } from "./thing.js";\nexport { Root };\n`,
  'components/thing/thing.js': `'use client';\nimport React from "react";\nfunction Root() {}\nexport { Root };\n`,
  'icons/glyphs/thing.js': `'use client';\nimport { glyph } from "../glyph.js";\nconst Thing = glyph("thing");\nexport { Thing };\n`,
  'icons/glyph.js': `import * as React from "react";\nfunction glyph() {}\nexport { glyph };\n`,
  'components/thing/thing.styles.js': `const styles = {\n\troot: {\n\t\tk1xSpc: "x3nfvp2",\n\t\tkWkggS: "x1wquz4v x11105b",\n\t\t$$css: true\n\t}\n};\nexport { styles };\n`,
  'styles.css': `@layer priority2{.x3nfvp2{display:inline-flex}}\n@layer priority3{.x1wquz4v{background-color:red}.x11105b:checked{background-color:blue}}\n`,
  'chart.css': '',
};

const chartStyles = `const styles = {\n\tbar: {\n\t\tk1xSpc: "x3nfvp2",\n\t\tkMwMTN: "xchart1",\n\t\t$$css: true\n\t}\n};\nexport { styles };\n`;

function checkBundle(dist) {
  const packageDir = mkdtempSync(join(tmpdir(), 'mosaic-check-bundle-'));
  writeFileSync(
    join(packageDir, 'package.json'),
    JSON.stringify({
      exports: {
        '.': { types: './dist/index.d.ts', import: './dist/index.js' },
        './ui': { types: './dist/ui.d.ts', import: './dist/ui.js' },
        './components/thing': { types: './dist/components/thing.d.ts', import: './dist/components/thing.js' },
        './icons/glyphs/thing': { types: './dist/icons/glyphs/thing.d.ts', import: './dist/icons/glyphs/thing.js' },
      },
    }),
  );
  for (const [file, source] of Object.entries(dist)) {
    mkdirSync(dirname(join(packageDir, 'dist', file)), { recursive: true });
    writeFileSync(join(packageDir, 'dist', file), source);
  }
  return spawnSync(process.execPath, [script, packageDir], { encoding: 'utf8' });
}

describe('check-bundle', () => {
  it('passes when every React module behind an entry is a client module', () => {
    expect(checkBundle(validDist).status).toBe(0);
  });

  it('fails when a component entry starts with use client', () => {
    const result = checkBundle({
      ...validDist,
      'components/thing.js': `'use client';\n${validDist['components/thing.js']}`,
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('components/thing.js starts with');
  });

  it('fails when a React module two re-exports past an entry has no use client', () => {
    const result = checkBundle({
      ...validDist,
      'components/thing/thing.parts.js': `import { Root } from "./indirect.js";\nexport { Root };\n`,
      'components/thing/indirect.js': `import { Root } from "./thing-server.js";\nexport { Root };\n`,
      'components/thing/thing-server.js': `import React from "react";\nfunction Root() {}\nexport { Root };\n`,
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('components/thing/thing-server.js');
  });

  it('fails when a module outside a client boundary imports a React library', () => {
    const result = checkBundle({
      ...validDist,
      'components/thing/thing.parts.js': `import { useFloating } from "@floating-ui/react";\nimport { Root } from "./thing.js";\nexport { Root, useFloating };\n`,
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('components/thing/thing.parts.js');
  });

  it('fails when a glyph entry does not start with use client', () => {
    const result = checkBundle({
      ...validDist,
      'icons/glyphs/thing.js': validDist['icons/glyphs/thing.js'].replace("'use client';\n", ''),
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('icons/glyphs/thing.js');
  });

  it('fails when a component uses a StyleX class that styles.css does not define', () => {
    const result = checkBundle({
      ...validDist,
      'styles.css': `@layer priority2{.x3nfvp2{display:inline-flex}}\n`,
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('components/thing/thing.styles.js');
    expect(result.stderr).toContain('src/styles/index.ts');
  });

  it('fails when a component outside the chart uses a StyleX class only chart.css defines', () => {
    const result = checkBundle({
      ...validDist,
      'styles.css': `@layer priority2{.x3nfvp2{display:inline-flex}}\n`,
      'chart.css': `@layer priority3{.x1wquz4v{background-color:red}.x11105b:checked{background-color:blue}}\n`,
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('components/thing/thing.styles.js');
    expect(result.stderr).toContain('src/styles/index.ts');
  });

  it('passes when chart.css defines the chart StyleX classes that styles.css does not', () => {
    const result = checkBundle({
      ...validDist,
      'components/chart/chart.styles.js': chartStyles,
      'chart.css': `@layer priority3{.xchart1{fill:red}}\n`,
    });
    expect(result.status).toBe(0);
  });

  it('fails when neither styles.css nor chart.css defines a chart StyleX class', () => {
    const result = checkBundle({ ...validDist, 'components/chart/chart.styles.js': chartStyles });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('components/chart/chart.styles.js');
    expect(result.stderr).toContain('src/styles/chart.ts');
  });
});
