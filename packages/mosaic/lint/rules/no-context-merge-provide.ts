import { defineRule } from '@oxlint/plugins';
import type { ESTree } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';

interface ScopeState {
  bindings: Map<string, string>;
  provided: { ctxName: string; valueExpr: ESTree.Expression }[];
}

function getContextProviderInfo(
  node: ESTree.JSXOpeningElement,
): { ctxName: string; valueExpr: ESTree.Expression } | null {
  if (node.name.type !== 'JSXMemberExpression') {
    return null;
  }
  if (node.name.property.name !== 'Provider' || node.name.object.type !== 'JSXIdentifier') {
    return null;
  }
  for (const attr of node.attributes) {
    if (
      attr.type === 'JSXAttribute' &&
      attr.name.type === 'JSXIdentifier' &&
      attr.name.name === 'value' &&
      attr.value?.type === 'JSXExpressionContainer' &&
      attr.value.expression.type !== 'JSXEmptyExpression'
    ) {
      return { ctxName: node.name.object.name, valueExpr: attr.value.expression };
    }
  }
  return null;
}

function getUseContextArg(node: ESTree.CallExpression): string | null {
  if (node.arguments.length === 0) {
    return null;
  }
  const callee = node.callee;
  const isDirect = callee.type === 'Identifier' && callee.name === 'useContext';
  const isMember =
    callee.type === 'MemberExpression' &&
    callee.object.type === 'Identifier' &&
    callee.object.name === 'React' &&
    propertyName(callee.property, callee.computed) === 'useContext';
  if (!isDirect && !isMember) {
    return null;
  }
  const arg = node.arguments[0];
  return arg.type === 'Identifier' ? arg.name : null;
}

function collectSpreadIdentifiers(expr: ESTree.Expression, out: ESTree.SpreadElement[]) {
  if (expr.type === 'ObjectExpression') {
    for (const prop of expr.properties) {
      if (prop.type === 'SpreadElement') {
        out.push(prop);
      }
    }
  } else if (expr.type === 'CallExpression' && expr.callee.type === 'Identifier' && expr.callee.name === 'useMemo') {
    const fn = expr.arguments[0];
    if (fn && (fn.type === 'ArrowFunctionExpression' || fn.type === 'FunctionExpression') && fn.body) {
      if (fn.body.type === 'ObjectExpression') {
        collectSpreadIdentifiers(fn.body, out);
      } else if (fn.body.type === 'BlockStatement') {
        for (const stmt of fn.body.body) {
          if (stmt.type === 'ReturnStatement' && stmt.argument) {
            collectSpreadIdentifiers(stmt.argument, out);
          }
        }
      }
    }
  }
}

export const noContextMergeProvide = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      noMerge:
        'Do not merge outer `{{name}}` into `{{name}}.Provider`; provide fresh defaults so nested containers reset.',
    },
  },
  createOnce(context) {
    const stack: ScopeState[] = [];

    function pushScope() {
      stack.push({ bindings: new Map(), provided: [] });
    }

    function popScope() {
      const scope = stack.pop();
      if (!scope) {
        return;
      }
      for (const { ctxName, valueExpr } of scope.provided) {
        const spreads: ESTree.SpreadElement[] = [];
        collectSpreadIdentifiers(valueExpr, spreads);
        for (const spread of spreads) {
          if (spread.argument.type === 'Identifier' && scope.bindings.get(spread.argument.name) === ctxName) {
            context.report({ node: spread, messageId: 'noMerge', data: { name: ctxName } });
          }
        }
      }
    }

    return {
      FunctionDeclaration: pushScope,
      'FunctionDeclaration:exit': popScope,
      FunctionExpression: pushScope,
      'FunctionExpression:exit': popScope,
      ArrowFunctionExpression: pushScope,
      'ArrowFunctionExpression:exit': popScope,
      VariableDeclarator(node) {
        const scope = stack.at(-1);
        if (!scope || node.id.type !== 'Identifier' || node.init?.type !== 'CallExpression') {
          return;
        }
        const ctxName = getUseContextArg(node.init);
        if (ctxName) {
          scope.bindings.set(node.id.name, ctxName);
        }
      },
      JSXOpeningElement(node) {
        const scope = stack.at(-1);
        if (!scope) {
          return;
        }
        const info = getContextProviderInfo(node);
        if (info) {
          scope.provided.push(info);
        }
      },
    };
  },
});
