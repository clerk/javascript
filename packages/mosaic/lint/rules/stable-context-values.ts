import path from 'node:path';

import { defineRule } from '@oxlint/plugins';
import type { ESTree, Scope, SourceCode } from '@oxlint/plugins';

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
        const provider = name.type === 'JSXMemberExpression' && name.property.name === 'Provider';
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
          const values = helper ? contextValues(expression, context.sourceCode) : [expression];
          for (const value of values) {
            if (isFresh(value, context.sourceCode.getScope(value), new Set())) {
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
    definition.node.imported.type !== 'Identifier' ||
    definition.node.imported.name !== 'Provider'
  ) {
    return false;
  }
  const declaration = definition.node.parent;
  return (
    declaration.type === 'ImportDeclaration' &&
    typeof declaration.source.value === 'string' &&
    /\/src\/primitives\/utils(?:\/context|\/index)?(?:\.tsx?)?$/.test(
      path.resolve(path.dirname(filename), declaration.source.value),
    )
  );
}

function resolveArray(
  value: ESTree.Node,
  scope: Scope,
  seen = new Set<ESTree.Node>(),
): ESTree.ArrayExpression | undefined {
  const node = unwrapExpression(value);
  if (seen.has(node)) {
    return undefined;
  }
  seen.add(node);
  if (node.type === 'ArrayExpression') {
    return node;
  }
  if (node.type === 'Identifier') {
    const variable = findVariable(scope, node.name);
    const definition = variable?.defs[0];
    if (
      variable &&
      definition?.node.type === 'VariableDeclarator' &&
      definition.node.id.type === 'Identifier' &&
      definition.node.init
    ) {
      return resolveArray(definition.node.init, variable.scope, seen);
    }
  }
  return undefined;
}

function contextValues(value: ESTree.Node, sourceCode: SourceCode): ESTree.Node[] {
  const values: ESTree.Node[] = [];
  for (const entry of resolveArray(value, sourceCode.getScope(value))?.elements ?? []) {
    if (!entry) {
      continue;
    }
    const tuple = resolveArray(entry, sourceCode.getScope(entry));
    const contextValue = tuple?.elements[1];
    if (contextValue) {
      values.push(contextValue);
    }
  }
  return values;
}

function isFresh(value: ESTree.Node, scope: Scope, seen: Set<ESTree.Node>): boolean {
  const node = unwrapExpression(value);
  if (seen.has(node)) {
    return false;
  }
  seen.add(node);
  switch (node.type) {
    case 'ObjectExpression':
    case 'ArrayExpression':
    case 'ArrowFunctionExpression':
    case 'FunctionExpression':
    case 'NewExpression':
      return hasEnclosingFunction(node);
    case 'ConditionalExpression':
      return isFresh(node.consequent, scope, seen) || isFresh(node.alternate, scope, seen);
    case 'LogicalExpression':
      return isFresh(node.left, scope, seen) || isFresh(node.right, scope, seen);
    case 'Identifier': {
      const variable = findVariable(scope, node.name);
      if (!variable || variable.scope.type === 'module' || variable.scope.type === 'global') {
        return false;
      }
      const definition = variable.defs[0];
      if (definition?.type === 'FunctionName' && definition.node.type === 'FunctionDeclaration') {
        return true;
      }
      return (
        definition?.node.type === 'VariableDeclarator' &&
        definition.node.id.type === 'Identifier' &&
        !!definition.node.init &&
        isFresh(definition.node.init, variable.scope, seen)
      );
    }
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
