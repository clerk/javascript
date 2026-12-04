import { defineRule } from '@oxlint/plugins';
import type { ESTree } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';

const ALLOWED_HIDE_PROPS = new Set(['hidePersonal', 'hide', 'hideTrigger']);
const ALLOWED_BOOLEAN_RENDER_PROPS = new Set(['renderBranding']);

function includesBooleanType(node: ESTree.TSType | undefined): boolean {
  if (!node) {
    return false;
  }
  if (node.type === 'TSBooleanKeyword') {
    return true;
  }
  if (node.type === 'TSLiteralType' && node.literal.type === 'Literal' && typeof node.literal.value === 'boolean') {
    return true;
  }
  if (node.type === 'TSUnionType') {
    return node.types.some(member => includesBooleanType(member));
  }
  return false;
}

export const publicVisibilityProps = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      noHideProp: 'Name visibility props positively (`show*`) instead of `{{name}}`.',
      noBooleanRenderProp: '`{{name}}` must not accept a boolean; use `show*` for visibility toggles.',
    },
  },
  createOnce(context) {
    return {
      TSPropertySignature(node) {
        const name = propertyName(node.key, node.computed);
        if (!name) {
          return;
        }
        if (
          /^hide[A-Z]/.test(name) &&
          !ALLOWED_HIDE_PROPS.has(name) &&
          includesBooleanType(node.typeAnnotation?.typeAnnotation)
        ) {
          context.report({ node: node.key, messageId: 'noHideProp', data: { name } });
        }
        if (
          /^render[A-Z]/.test(name) &&
          !ALLOWED_BOOLEAN_RENDER_PROPS.has(name) &&
          includesBooleanType(node.typeAnnotation?.typeAnnotation)
        ) {
          context.report({ node: node.key, messageId: 'noBooleanRenderProp', data: { name } });
        }
      },
    };
  },
});
