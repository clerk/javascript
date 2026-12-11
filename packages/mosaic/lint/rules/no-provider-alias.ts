import { defineRule } from '@oxlint/plugins';
import type { ESTree } from '@oxlint/plugins';

import { unwrapExpression } from '../shared/unwrap-expression.ts';

export const noProviderAlias = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      exportContext:
        'Export the context instead of a Provider alias. Callers write <XContext.Provider> or <Provider values>.',
    },
  },
  createOnce(context) {
    let aliases = new Set<string>();
    let exported: ESTree.ExportSpecifier[] = [];
    return {
      before() {
        aliases = new Set();
        exported = [];
      },
      VariableDeclarator(node) {
        if (node.id.type !== 'Identifier' || !node.init || !isProviderMember(unwrapExpression(node.init))) {
          return;
        }
        if (node.parent.parent?.type === 'ExportNamedDeclaration') {
          context.report({ node, messageId: 'exportContext' });
        } else {
          aliases.add(node.id.name);
        }
      },
      ExportNamedDeclaration(node) {
        if (node.source) {
          return;
        }
        for (const specifier of node.specifiers) {
          exported.push(specifier);
        }
      },
      'Program:exit'() {
        for (const specifier of exported) {
          if (specifier.local.type === 'Identifier' && aliases.has(specifier.local.name)) {
            context.report({ node: specifier, messageId: 'exportContext' });
          }
        }
      },
    };
  },
});

function isProviderMember(node: ESTree.Node): boolean {
  return (
    node.type === 'MemberExpression' &&
    !node.computed &&
    node.property.type === 'Identifier' &&
    node.property.name === 'Provider'
  );
}
