import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, test } from 'vitest';

const mosaicRoot = path.resolve(import.meta.dirname, '../..');
const srcRoot = path.join(mosaicRoot, 'src');

function globSrc(pattern: string): string[] {
  return globSync(pattern, { cwd: srcRoot })
    .map(file => file.replaceAll('\\', '/'))
    .sort();
}

describe('Mosaic filesystem & architecture invariants', () => {
  test('never places standalone *.machine.ts files under src/features', () => {
    expect(globSrc('features/**/*.machine.ts')).toEqual([]);
  });

  test('never places *.styles.ts files under src/primitives', () => {
    expect(globSrc('primitives/**/*.styles.ts')).toEqual([]);
  });

  test('keeps only component directories directly under src/components', () => {
    const strayFiles = readdirSync(path.join(srcRoot, 'components'), { withFileTypes: true })
      .filter(entry => !entry.isDirectory())
      .map(entry => entry.name);
    expect(strayFiles).toEqual([]);
  });

  test('enforces test file placement rules', () => {
    const allTests = globSrc('**/*.test.{ts,tsx}');
    const featureOrBlockOutsideTestsDir = allTests.filter(
      file => /^(features|blocks)\//.test(file) && !file.includes('/__tests__/'),
    );
    expect(featureOrBlockOutsideTestsDir).toEqual([]);

    const typeTestsInsideTestsDir = globSrc('**/__tests__/**/*.test-d.{ts,tsx}');
    expect(typeTestsInsideTestsDir).toEqual([]);

    const siblingCounts = new Map<string, string[]>();
    for (const file of allTests) {
      if (file.includes('/__tests__/')) {
        continue;
      }
      const dir = path.posix.dirname(file);
      const list = siblingCounts.get(dir) ?? [];
      list.push(file);
      siblingCounts.set(dir, list);
    }

    const dirsWithBoth = [...siblingCounts.keys()].filter(dir => existsSync(path.join(srcRoot, dir, '__tests__')));
    expect(dirsWithBoth).toEqual([]);
  });

  test('mounts every *.messages.ts catalog in src/localization/registry.ts', () => {
    const registrySource = readFileSync(path.join(srcRoot, 'localization/registry.ts'), 'utf8');
    const catalogs = globSrc('**/*.messages.ts');
    const unmounted = catalogs.filter(catalog => {
      const noExt = catalog.replace(/\.ts$/, '');
      const base = path.posix.basename(noExt);
      return !registrySource.includes(base);
    });
    expect(unmounted).toEqual([]);
  });

  test('imports every styled component from src/styles/index.ts', () => {
    const barrel = readFileSync(path.join(srcRoot, 'styles/index.ts'), 'utf8');
    const styledComponents = readdirSync(path.join(srcRoot, 'components'), { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
      .filter(name => globSrc(`components/${name}/**/*.styles.ts`).length > 0);

    const missing = styledComponents.filter(name => !barrel.includes(`../components/${name}`));
    expect(missing).toEqual([]);
  });

  test('validates *.doc.ts slots, prop type hygiene, and hook doc exports', async () => {
    const docFiles = globSrc('**/*.doc.ts');
    const failures: string[] = [];

    for (const file of docFiles) {
      const mod = (await import(pathToFileURL(path.join(srcRoot, file)).href)) as { default: Record<string, unknown> };
      const doc = mod.default;

      if (file.startsWith('hooks/')) {
        const implFile = file.replace(/\.doc\.ts$/, '.ts');
        if (!existsSync(path.join(srcRoot, implFile))) {
          failures.push(`${file}: missing sibling implementation ${implFile}`);
        } else if (typeof doc.name === 'string') {
          const implSource = readFileSync(path.join(srcRoot, implFile), 'utf8');
          if (!implSource.includes(`export function ${doc.name}`) && !implSource.includes(`export const ${doc.name}`)) {
            failures.push(`${file}: hook "${doc.name}" is not exported from ${implFile}`);
          }
        }
      }

      if (doc.parts && typeof doc.parts === 'object') {
        for (const [partName, part] of Object.entries(doc.parts as Record<string, Record<string, unknown>>)) {
          if (typeof part.slot === 'string' && !/^cl-[a-z0-9-]+$/.test(part.slot)) {
            failures.push(`${file} (${partName}): slot "${part.slot}" must start with "cl-"`);
          }
          if (part.props && typeof part.props === 'object') {
            const ownPropsName = `${partName.replace(/\./g, '')}Props`;
            for (const [propName, prop] of Object.entries(part.props as Record<string, Record<string, unknown>>)) {
              if (typeof prop.type === 'string') {
                if (prop.type.includes(`${ownPropsName}[`)) {
                  failures.push(
                    `${file} (${partName}.${propName}): avoid self-referential indexed-access type "${prop.type}"`,
                  );
                }
                if (!prop.type.includes('=>') && /\|\s*undefined\s*$/.test(prop.type)) {
                  failures.push(`${file} (${partName}.${propName}): omit trailing "| undefined" in "${prop.type}"`);
                }
              }
            }
          }
        }
      }
    }

    expect(failures).toEqual([]);
  });

  test('wires every playground part and __element declared in *.doc.ts into mosaic-docs playgrounds.tsx', async () => {
    const playgroundsPath = path.resolve(mosaicRoot, '../mosaic-docs/src/examples/playgrounds.tsx');
    const playgroundsSource = readFileSync(playgroundsPath, 'utf8');
    const docFiles = globSrc('**/*.doc.ts');
    const missing: string[] = [];

    function collectElements(value: unknown, out: Set<string>) {
      if (Array.isArray(value)) {
        for (const item of value) {
          collectElements(item, out);
        }
      } else if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;
        if (typeof record.__element === 'string') {
          out.add(record.__element);
        }
        for (const child of Object.values(record)) {
          collectElements(child, out);
        }
      }
    }

    function isRegistered(name: string): boolean {
      return (
        playgroundsSource.includes(`'${name}':`) ||
        playgroundsSource.includes(`"${name}":`) ||
        new RegExp(`\\b${name}\\s*[,:]`).test(playgroundsSource)
      );
    }

    for (const file of docFiles) {
      const mod = (await import(pathToFileURL(path.join(srcRoot, file)).href)) as { default: Record<string, unknown> };
      const playground = mod.default.playground as { part?: string; defaults?: unknown } | undefined;
      if (!playground) {
        continue;
      }
      const needed = new Set<string>();
      if (typeof playground.part === 'string') {
        needed.add(playground.part);
      }
      collectElements(playground.defaults, needed);
      for (const name of needed) {
        if (!isRegistered(name)) {
          missing.push(
            `${file}: playground references "${name}" which is not registered in packages/mosaic-docs/src/examples/playgrounds.tsx`,
          );
        }
      }
    }

    expect(missing).toEqual([]);
  });
});
