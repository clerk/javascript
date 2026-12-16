import type { ESTree } from '@oxlint/plugins';
import { defineRule } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';
import { unwrapExpression } from '../shared/unwrap-expression.ts';

function isCopyName(name: string | undefined): boolean {
  return (
    name !== undefined &&
    (/^(?:children|alt|text|title|placeholder|label|description|message|hint|tooltip|summary|confirmationValue)$/.test(
      name,
    ) ||
      /(?:Label|Text|Title|Placeholder|Description|Message|Hint|Tooltip|Summary)$/.test(name) ||
      /^aria-(?:label|description|placeholder|roledescription|valuetext|braillelabel|brailleroledescription)$/.test(
        name,
      ))
  );
}

export const noUnlocalizedJsx = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      localize:
        'Keep literals out of rendered text and copy-named fields. Read feature-owned *.messages.ts catalogs with useMessages, or accept caller copy. Use fill, plural or rich for interpolation.',
    },
  },
  createOnce(context) {
    let checked = new Set<ESTree.Node>();
    let skeleton = false;

    function check(node: ESTree.Node): void {
      if (checked.has(node)) {
        return;
      }
      checked.add(node);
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
            check(statement);
          }
          break;
        case 'ReturnStatement':
          if (value.argument) {
            check(value.argument);
          }
          break;
        case 'IfStatement':
          check(value.consequent);
          if (value.alternate) {
            check(value.alternate);
          }
          break;
        case 'SwitchStatement':
          for (const branch of value.cases) {
            for (const statement of branch.consequent) {
              check(statement);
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
      before() {
        checked = new Set();
        skeleton = context.filename.endsWith('.skeleton.tsx');
      },
      VariableDeclarator(node) {
        if (!skeleton && node.id.type === 'Identifier' && isCopyName(node.id.name) && node.init) {
          check(node.init);
        }
      },
      Property(node) {
        if (!skeleton && isCopyName(propertyName(node.key, node.computed))) {
          check(node.value);
        }
      },
      AssignmentPattern(node) {
        if (
          !skeleton &&
          node.parent.type === 'Property' &&
          isCopyName(propertyName(node.parent.key, node.parent.computed))
        ) {
          check(node.right);
        }
      },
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
        if (isCopyName(node.name.name) || node.name.name === 'messages') {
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
