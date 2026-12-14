import path from 'node:path';

import { defineRule } from '@oxlint/plugins';
import type { ESTree, Scope } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';
import { unwrapExpression } from '../shared/unwrap-expression.ts';

type ScopeOf = (node: ESTree.Node) => Scope;

export const noClassnameClobber = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      mergeClasses: 'Keep className composition in one mergeStyleProps call instead of separate JSX attributes.',
    },
  },
  createOnce(context) {
    const scopeOf: ScopeOf = node => context.sourceCode.getScope(node);
    return {
      JSXOpeningElement(node) {
        let classSources = 0;
        for (const attribute of node.attributes) {
          const suppliesClass =
            attribute.type === 'JSXSpreadAttribute'
              ? hasClassName(attribute.argument, scopeOf, context.filename)
              : attribute.name.type === 'JSXIdentifier' && attribute.name.name === 'className';
          if (suppliesClass && ++classSources > 1) {
            context.report({ node: attribute, messageId: 'mergeClasses' });
          }
        }
      },
    };
  },
});

function hasClassName(value: ESTree.Node, scopeOf: ScopeOf, filename: string): boolean {
  const node = unwrapExpression(value);
  if (node.type === 'ObjectExpression') {
    return node.properties.some(
      property => property.type === 'Property' && propertyName(property.key, property.computed) === 'className',
    );
  }
  if (node.type !== 'CallExpression') {
    return false;
  }
  const callee = imported(node.callee, scopeOf);
  if (!callee) {
    return false;
  }
  if (callee.source === '@stylexjs/stylex' && callee.name === 'props') {
    return true;
  }
  const source = callee.source.startsWith('.')
    ? path.resolve(path.dirname(filename), callee.source).replaceAll('\\', '/')
    : '';
  const props = /\/src\/props(?:\.ts)?$/.test(source);
  if (callee.name === 'themeProps' && props) {
    return true;
  }
  const merge =
    (callee.name === 'mergeStyleProps' && props) ||
    (callee.name === 'mergeProps' && /\/src\/primitives\/utils(?:\/use-render|\/index)?(?:\.tsx?)?$/.test(source));
  return merge && node.arguments.some(argument => hasClassName(argument, scopeOf, filename));
}

function definition(node: ESTree.Node & { type: 'Identifier'; name: string }, scopeOf: ScopeOf) {
  for (let current: Scope | null = scopeOf(node); current; current = current.upper) {
    const variable = current.set.get(node.name);
    if (variable) {
      if (variable.defs.length !== 1 || variable.references.some(reference => reference.isWrite() && !reference.init)) {
        return undefined;
      }
      return variable.defs[0];
    }
  }
  return undefined;
}

function imported(value: ESTree.Node, scopeOf: ScopeOf): { source: string; name: string } | undefined {
  const node = unwrapExpression(value);
  if (node.type === 'MemberExpression') {
    const owner = imported(node.object, scopeOf);
    const name = propertyName(node.property, node.computed);
    return owner && (owner.name === '*' || owner.name === 'default') && name
      ? { source: owner.source, name }
      : undefined;
  }
  if (node.type !== 'Identifier') {
    return undefined;
  }
  const binding = definition(node, scopeOf);
  if (
    binding?.type !== 'ImportBinding' ||
    binding.parent?.type !== 'ImportDeclaration' ||
    binding.parent.importKind === 'type'
  ) {
    return undefined;
  }
  const specifier = binding.node;
  if (specifier.type === 'ImportSpecifier' && specifier.importKind === 'type') {
    return undefined;
  }
  return {
    source: String(binding.parent.source.value),
    name:
      specifier.type === 'ImportSpecifier'
        ? (propertyName(specifier.imported, false) ?? '')
        : specifier.type === 'ImportNamespaceSpecifier'
          ? '*'
          : 'default',
  };
}
