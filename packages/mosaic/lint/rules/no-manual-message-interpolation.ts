import { defineRule } from '@oxlint/plugins';
import type { ESTree } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';

const BANNED_METHODS = new Set(['replace', 'replaceAll', 'split']);

function rootIdentifierName(node: ESTree.Expression | ESTree.Super): string | null {
  let current: ESTree.Expression | ESTree.Super | ESTree.PrivateIdentifier = node;
  while (current.type === 'MemberExpression') {
    current = current.object;
  }
  return current.type === 'Identifier' ? current.name : null;
}

export const noManualMessageInterpolation = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      useHelpers:
        'Format localized copy with `fill`, `plural`, or `rich` from `src/localization` instead of calling `.{{method}}()` on a message string.',
    },
  },
  createOnce(context) {
    const messageBindings = new Set<string>();

    return {
      VariableDeclarator(node) {
        if (
          node.init?.type === 'CallExpression' &&
          node.init.callee.type === 'Identifier' &&
          node.init.callee.name === 'useMessages' &&
          node.id.type === 'Identifier'
        ) {
          messageBindings.add(node.id.name);
        }
      },
      CallExpression(node) {
        if (node.callee.type !== 'MemberExpression') {
          return;
        }
        const method = propertyName(node.callee.property, node.callee.computed);
        if (!method || !BANNED_METHODS.has(method)) {
          return;
        }
        const root = rootIdentifierName(node.callee.object);
        if (root && messageBindings.has(root)) {
          context.report({ node: node.callee.property, messageId: 'useHelpers', data: { method } });
        }
      },
    };
  },
});
