import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const srcDir = resolve(__dirname, '..');
const clientEntry = join(srcDir, 'index.ts');
const subpathImports: Record<string, string> = {
  '#components': join(srcDir, 'components.client.ts'),
};
const sourceExtensions = ['.ts', '.tsx', '.js', '.jsx'];

type ModuleInfo = {
  isServerActionModule: boolean;
  staticImports: string[];
};

const isNextHeaders = (specifier: string) => /^next\/headers(\.js)?$/.test(specifier);

const resolveRelative = (fromFile: string, specifier: string): string => {
  const base = resolve(dirname(fromFile), specifier);
  const withoutJsExtension = base.replace(/\.jsx?$/, '');
  const candidates = [
    base,
    ...sourceExtensions.map(ext => base + ext),
    ...['.ts', '.tsx'].map(ext => withoutJsExtension + ext),
    ...sourceExtensions.map(ext => join(base, `index${ext}`)),
  ];
  const match = candidates.find(
    candidate => sourceExtensions.some(ext => candidate.endsWith(ext)) && existsSync(candidate),
  );
  if (!match) {
    throw new Error(`Cannot resolve ${specifier} from ${relative(srcDir, fromFile)}`);
  }
  return match;
};

const isTypeOnlyImport = (node: ts.ImportDeclaration): boolean => {
  const clause = node.importClause;
  if (!clause) {
    return false;
  }
  if (clause.isTypeOnly) {
    return true;
  }
  const bindings = clause.namedBindings;
  return !clause.name && !!bindings && ts.isNamedImports(bindings) && bindings.elements.every(el => el.isTypeOnly);
};

const isTypeOnlyExport = (node: ts.ExportDeclaration): boolean => {
  if (node.isTypeOnly) {
    return true;
  }
  const clause = node.exportClause;
  return (
    !!clause && ts.isNamedExports(clause) && clause.elements.length > 0 && clause.elements.every(el => el.isTypeOnly)
  );
};

const readModule = (file: string): ModuleInfo => {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const first = source.statements[0];
  const isServerActionModule =
    !!first &&
    ts.isExpressionStatement(first) &&
    ts.isStringLiteral(first.expression) &&
    first.expression.text === 'use server';

  const staticImports: string[] = [];
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && !isTypeOnlyImport(statement)) {
      staticImports.push((statement.moduleSpecifier as ts.StringLiteral).text);
    } else if (ts.isExportDeclaration(statement) && statement.moduleSpecifier && !isTypeOnlyExport(statement)) {
      staticImports.push((statement.moduleSpecifier as ts.StringLiteral).text);
    }
  }

  const collectRequires = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'require' &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      staticImports.push(node.arguments[0].text);
    }
    ts.forEachChild(node, collectRequires);
  };
  collectRequires(source);

  return { isServerActionModule, staticImports };
};

const collectClientGraph = () => {
  const visited = new Map<string, ModuleInfo>();
  const importedBy = new Map<string, string>();
  const externals = new Map<string, string[]>();
  const queue = [clientEntry];

  while (queue.length > 0) {
    const file = queue.shift() as string;
    if (visited.has(file)) {
      continue;
    }
    const info = readModule(file);
    visited.set(file, info);

    for (const specifier of info.staticImports) {
      const target = subpathImports[specifier] ?? (specifier.startsWith('.') ? resolveRelative(file, specifier) : null);
      if (target === null) {
        externals.set(specifier, [...(externals.get(specifier) ?? []), relative(srcDir, file)]);
        continue;
      }
      if (!importedBy.has(target)) {
        importedBy.set(target, file);
      }
      queue.push(target);
    }
  }

  const chainTo = (file: string): string => {
    const chain = [relative(srcDir, file)];
    let current = importedBy.get(file);
    while (current) {
      chain.unshift(relative(srcDir, current));
      current = importedBy.get(current);
    }
    return chain.join(' -> ');
  };

  return { visited, externals, chainTo };
};

describe('client bundle boundary', () => {
  const { visited, externals, chainTo } = collectClientGraph();

  it('walks the client entry through the client ClerkProvider', () => {
    expect(visited.has(join(srcDir, 'client-boundary', 'ClerkProvider.tsx'))).toBe(true);
    expect(visited.has(join(srcDir, 'app-router', 'client', 'ClerkProvider.tsx'))).toBe(true);
    expect(visited.has(join(srcDir, 'pages', 'ClerkProvider.tsx'))).toBe(true);
  });

  it('does not statically import a "use server" module, so Pages Router builds do not bundle it', () => {
    const serverActionChains = [...visited.entries()]
      .filter(([, info]) => info.isServerActionModule)
      .map(([file]) => chainTo(file));

    expect(serverActionChains).toEqual([]);
  });

  it('does not statically import next/headers', () => {
    const importers = [...externals.entries()].filter(([specifier]) => isNextHeaders(specifier));

    expect(importers).toEqual([]);
  });
});
