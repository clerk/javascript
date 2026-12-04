import { defineRule } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';

export const noStylexCreateOutsideStyles = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      moveToStylesFile: 'Define StyleX atoms in a sibling `*.styles.ts` file instead of calling `stylex.create` here.',
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          node.callee.type === 'MemberExpression' &&
          node.callee.object.type === 'Identifier' &&
          node.callee.object.name === 'stylex' &&
          propertyName(node.callee.property, node.callee.computed) === 'create'
        ) {
          context.report({ node, messageId: 'moveToStylesFile' });
        }
      },
    };
  },
});
