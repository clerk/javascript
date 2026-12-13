import type { ESTree } from '@oxlint/plugins';
import { defineRule } from '@oxlint/plugins';

import { unwrapExpression } from '../shared/unwrap-expression.ts';

const copyProps = new Set([
  'children',
  'aria-label',
  'aria-description',
  'aria-roledescription',
  'aria-valuetext',
  'alt',
  'title',
  'placeholder',
  'label',
  'description',
  'message',
  'errorMessage',
  'pendingLabel',
  'actionLabel',
  'cancelLabel',
  'confirmationValue',
  'addLabel',
  'ariaLabel',
  'clearLabel',
  'copiedLabel',
  'countLabel',
  'countryPopupLabel',
  'countrySearchLabel',
  'countrySearchPlaceholder',
  'countryTriggerLabel',
  'editLabel',
  'emptyLabel',
  'fieldLabel',
  'firstPageLabel',
  'globalErrorMessage',
  'hidePasswordLabel',
  'itemToStringLabel',
  'lastPageLabel',
  'longLabel',
  'nextPageLabel',
  'noResultsMessage',
  'pageSizeLabel',
  'previousPageLabel',
  'rangeLabel',
  'removeLabel',
  'requiredLabel',
  'selectAllLabel',
  'shortLabel',
  'showLabel',
  'showPasswordLabel',
  'showTriggerLabel',
  'stepLabel',
  'switchLabel',
  'triggerLabel',
]);

export const noUnlocalizedJsx = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      localize:
        'Move user-facing copy to a *.messages.ts catalog and read it with useMessages, or accept copy from the caller. Use fill, plural or rich for interpolation.',
    },
  },
  createOnce(context) {
    function check(node: ESTree.Node): void {
      const value = unwrapExpression(node);
      switch (value.type) {
        case 'Literal':
        case 'JSXText':
          if (typeof value.value === 'string' && /\p{L}/u.test(value.value)) {
            context.report({ node: value, messageId: 'localize' });
          }
          break;
        case 'TemplateLiteral':
          if (value.quasis.some(part => /\p{L}/u.test(part.value.cooked ?? part.value.raw))) {
            context.report({ node: value, messageId: 'localize' });
          }
          for (const expression of value.expressions) {
            check(expression);
          }
          break;
        case 'ConditionalExpression':
          check(value.consequent);
          check(value.alternate);
          break;
        case 'LogicalExpression':
          if (value.operator !== '&&') {
            check(value.left);
          }
          check(value.right);
          break;
        case 'BinaryExpression':
          if (value.operator === '+') {
            check(value.left);
            check(value.right);
          }
          break;
        case 'ArrayExpression':
          for (const element of value.elements) {
            if (element) {
              check(element);
            }
          }
          break;
        case 'BlockStatement':
          for (const statement of value.body) {
            if (statement.type === 'ReturnStatement' && statement.argument) {
              check(statement.argument);
            }
          }
          break;
        case 'FunctionExpression':
        case 'ArrowFunctionExpression':
          if (value.body) {
            check(value.body);
          }
          break;
        case 'ObjectExpression':
          for (const property of value.properties) {
            if (property.type === 'Property') {
              check(property.value);
            }
          }
          break;
      }
    }

    return {
      JSXText(node) {
        if (!isTechnicalElement(node.parent)) {
          check(node);
        }
      },
      JSXExpressionContainer(node) {
        if (
          (node.parent.type === 'JSXElement' || node.parent.type === 'JSXFragment') &&
          !isTechnicalElement(node.parent)
        ) {
          check(node.expression);
        }
      },
      JSXAttribute(node) {
        if (node.name.type !== 'JSXIdentifier' || !node.value) {
          return;
        }
        if (copyProps.has(node.name.name) || node.name.name === 'messages') {
          check(node.value.type === 'JSXExpressionContainer' ? node.value.expression : node.value);
        }
      },
    };
  },
});

function isTechnicalElement(node: ESTree.Node): boolean {
  return (
    node.type === 'JSXElement' &&
    node.openingElement.name.type === 'JSXIdentifier' &&
    ['script', 'style'].includes(node.openingElement.name.name)
  );
}
