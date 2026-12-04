import { defineRule } from '@oxlint/plugins';
import type { ESTree } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';

export const hoverNotActive = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      excludeActive:
        "Exclude `:active` from `:hover` when `:active` declares a different value on the same property (e.g. ':hover:not(:active):not(:disabled)').",
    },
  },
  createOnce(context) {
    return {
      ObjectExpression(node) {
        const activeValues = new Set<string>();
        let hoverMediaObject: ESTree.ObjectExpression | null = null;

        for (const prop of node.properties) {
          if (prop.type !== 'Property') {
            continue;
          }
          const key = propertyName(prop.key, prop.computed);
          if (!key) {
            continue;
          }
          if (key.includes(':active') && !key.includes(':hover')) {
            activeValues.add(context.sourceCode.getText(prop.value));
          }
          if (key === '@media (hover: hover)' && prop.value.type === 'ObjectExpression') {
            hoverMediaObject = prop.value;
          }
        }

        if (activeValues.size === 0 || !hoverMediaObject) {
          return;
        }

        for (const prop of hoverMediaObject.properties) {
          if (prop.type !== 'Property') {
            continue;
          }
          const key = propertyName(prop.key, prop.computed);
          if (!key || !key.includes(':hover') || /:not\([^)]*:active/.test(key)) {
            continue;
          }
          const hoverValue = context.sourceCode.getText(prop.value);
          if ([...activeValues].some(activeValue => activeValue !== hoverValue)) {
            context.report({ node: prop.key, messageId: 'excludeActive' });
          }
        }
      },
    };
  },
});
