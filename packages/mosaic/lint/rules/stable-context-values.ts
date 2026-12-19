import path from 'node:path';

import { defineRule } from '@oxlint/plugins';
import type { ESTree, Scope } from '@oxlint/plugins';

import { unwrapExpression } from '../shared/unwrap-expression.ts';

export const stableContextValues = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      stableValue:
        'Keep context values stable with a module constant, useMemo or useCallback. Fresh values re-render every reader.',
    },
  },
  createOnce(context) {
    return {
      JSXOpeningElement(node) {
        const name = node.name;
        const scope = context.sourceCode.getScope(node);
        const provider =
          name.type === 'JSXMemberExpression' &&
          name.property.name === 'Provider' &&
          name.object.type === 'JSXIdentifier' &&
          isContext(name.object.name, scope);
        const helper = name.type === 'JSXIdentifier' && isProviderHelper(name.name, scope, context.filename);
        if (!provider && !helper) {
          return;
        }
        for (const attribute of node.attributes) {
          if (
            attribute.type !== 'JSXAttribute' ||
            attribute.name.name !== (helper ? 'values' : 'value') ||
            attribute.value?.type !== 'JSXExpressionContainer'
          ) {
            continue;
          }
          const expression = attribute.value.expression;
          const values = helper ? contextValues(expression) : [expression];
          for (const value of values) {
            if (isFresh(value)) {
              context.report({ node: value, messageId: 'stableValue' });
            }
          }
        }
      },
    };
  },
});

function findVariable(scope: Scope, name: string) {
  for (let current: Scope | null = scope; current; current = current.upper) {
    const variable = current.set.get(name);
    if (variable) {
      return variable;
    }
  }
  return undefined;
}

function isProviderHelper(name: string, scope: Scope, filename: string): boolean {
  const definition = findVariable(scope, name)?.defs[0];
  if (
    definition?.node.type !== 'ImportSpecifier' ||
    definition.node.importKind === 'type' ||
    definition.node.imported.type !== 'Identifier' ||
    definition.node.imported.name !== 'Provider'
  ) {
    return false;
  }
  const declaration = definition.node.parent;
  return (
    declaration.type === 'ImportDeclaration' &&
    declaration.importKind !== 'type' &&
    typeof declaration.source.value === 'string' &&
    /\/src\/primitives\/utils(?:\/context|\/index)?(?:\.tsx?)?$/.test(
      path.resolve(path.dirname(filename), declaration.source.value).replaceAll('\\', '/'),
    )
  );
}

function isContext(name: string, scope: Scope): boolean {
  const variable = findVariable(scope, name);
  const definition = variable?.defs[0];
  if (definition?.node.type === 'ImportSpecifier') {
    const imported = definition.node.imported;
    return (
      definition.node.importKind !== 'type' &&
      definition.parent?.type === 'ImportDeclaration' &&
      definition.parent.importKind !== 'type' &&
      (imported.type === 'Identifier' ? imported.name : imported.value).endsWith('Context')
    );
  }
  if (definition?.node.type !== 'VariableDeclarator' || definition.node.init?.type !== 'CallExpression') {
    return false;
  }
  const callee = definition.node.init.callee;
  const identifier = callee.type === 'MemberExpression' ? callee.object : callee;
  if (identifier.type !== 'Identifier') {
    return false;
  }
  const factory = findVariable(variable?.scope ?? scope, identifier.name)?.defs[0];
  if (
    factory?.type !== 'ImportBinding' ||
    factory.parent?.type !== 'ImportDeclaration' ||
    factory.parent.source.value !== 'react' ||
    factory.parent.importKind === 'type' ||
    (factory.node.type === 'ImportSpecifier' && factory.node.importKind === 'type')
  ) {
    return false;
  }
  if (callee.type === 'Identifier' && factory.node.type === 'ImportSpecifier') {
    const imported = factory.node.imported;
    return (imported.type === 'Identifier' ? imported.name : imported.value) === 'createContext';
  }
  return (
    callee.type === 'MemberExpression' &&
    (factory.node.type !== 'ImportSpecifier' ||
      (factory.node.imported.type === 'Identifier' ? factory.node.imported.name : factory.node.imported.value) ===
        'default') &&
    !callee.computed &&
    callee.property.type === 'Identifier' &&
    callee.property.name === 'createContext'
  );
}

function contextValues(value: ESTree.Node): ESTree.Node[] {
  const node = unwrapExpression(value);
  if (node.type !== 'ArrayExpression') {
    return [];
  }
  const values: ESTree.Node[] = [];
  for (const entry of node.elements) {
    if (!entry) {
      continue;
    }
    const tuple = unwrapExpression(entry);
    if (tuple.type === 'ArrayExpression' && tuple.elements[1]) {
      values.push(tuple.elements[1]);
    }
  }
  return values;
}

function isFresh(value: ESTree.Node): boolean {
  const node = unwrapExpression(value);
  switch (node.type) {
    case 'ObjectExpression':
    case 'ArrayExpression':
    case 'ArrowFunctionExpression':
    case 'FunctionExpression':
    case 'NewExpression':
      return hasEnclosingFunction(node);
    case 'ConditionalExpression':
      return isFresh(node.consequent) || isFresh(node.alternate);
    case 'LogicalExpression':
      return (node.operator !== '&&' && isFresh(node.left)) || isFresh(node.right);
    default:
      return false;
  }
}

function hasEnclosingFunction(node: ESTree.Node): boolean {
  for (let current = node.parent; current; current = current.parent) {
    if (
      current.type === 'FunctionDeclaration' ||
      current.type === 'FunctionExpression' ||
      current.type === 'ArrowFunctionExpression'
    ) {
      return true;
    }
  }
  return false;
}
