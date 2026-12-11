import { defineRule } from '@oxlint/plugins';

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
    return {
      ExportNamedDeclaration(node) {
        if (node.declaration?.type !== 'VariableDeclaration') {
          return;
        }
        for (const declarator of node.declaration.declarations) {
          const init = declarator.init ? unwrapExpression(declarator.init) : null;
          if (
            init?.type === 'MemberExpression' &&
            !init.computed &&
            init.property.type === 'Identifier' &&
            init.property.name === 'Provider'
          ) {
            context.report({ node: declarator, messageId: 'exportContext' });
          }
        }
      },
    };
  },
});
