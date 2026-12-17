import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

import ts from 'typescript';
import { expect, it } from 'vitest';

import { DEFAULT_CONTEXTS } from '../packages/mosaic/lint/rules/default-context-ownership.ts';

it('keeps the default context registry in sync with component declarations', () => {
  const components = path.resolve(import.meta.dirname, '../packages/mosaic/src/components');
  const contexts: Record<string, string> = {};

  for (const file of globSync('**/*.{ts,tsx}', { cwd: components })) {
    if (file.includes('__tests__') || /\.test(?:-d)?\.tsx?$/.test(file)) {
      continue;
    }
    const source = ts.createSourceFile(
      file,
      readFileSync(path.join(components, file), 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    for (const statement of source.statements) {
      if (
        !ts.isVariableStatement(statement) ||
        !statement.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)
      ) {
        continue;
      }
      for (const declaration of statement.declarationList.declarations) {
        if (
          !ts.isIdentifier(declaration.name) ||
          declaration.name.text.startsWith('Internal') ||
          !declaration.initializer ||
          !ts.isCallExpression(declaration.initializer)
        ) {
          continue;
        }
        const type = declaration.initializer.typeArguments?.[0];
        if (
          type &&
          ts.isUnionTypeNode(type) &&
          type.types.some(
            member => ts.isLiteralTypeNode(member) && member.literal.kind === ts.SyntaxKind.NullKeyword,
          ) &&
          type.types.some(
            member =>
              ts.isTypeReferenceNode(member) && ts.isIdentifier(member.typeName) && member.typeName.text === 'Partial',
          )
        ) {
          expect(contexts).not.toHaveProperty(declaration.name.text);
          contexts[declaration.name.text] = file.split(path.sep)[0];
        }
      }
    }
  }

  expect(contexts).not.toEqual({});
  expect(DEFAULT_CONTEXTS).toEqual(contexts);
});
