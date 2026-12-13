import type { ESTree } from '@oxlint/plugins';
import { defineRule } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';

type Branch = { node: ESTree.ObjectProperty; value: ESTree.Node; conditions: string[] };
const pressedStates = [':active', '[data-open]', '[data-pressed]'];

export const hoverActivePrecedence = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      excludePressed:
        'Media-wrapped hover can override the competing {{state}} value for this property. Exclude it with :not({{state}}) on the hover selector.',
    },
  },
  createOnce(context) {
    return {
      Property(node) {
        const name = propertyName(node.key, node.computed);
        if (!name || /^(default|:|@)/.test(name) || node.value.type !== 'ObjectExpression' || !insideCreate(node)) {
          return;
        }
        const branches = collectBranches(node.value);
        for (const hover of branches) {
          const selectors = hover.conditions.filter(condition => !condition.startsWith('@'));
          if (!selectors.some(selector => selectorStates(selector)?.includes(':hover'))) {
            continue;
          }
          const media = hover.conditions.filter(condition => condition.startsWith('@media'));
          if (!media.length) {
            continue;
          }
          for (const state of pressedStates) {
            if (
              selectors.some(selector =>
                [...selector.matchAll(/:not\(([^()]*)\)/g)].some(match =>
                  match[1].split(',').some(part => part.trim() === state),
                ),
              )
            ) {
              continue;
            }
            const competing = branches.some(
              active =>
                active.conditions.some(condition => selectorStates(condition)?.includes(state)) &&
                active.conditions
                  .filter(condition => condition.startsWith('@'))
                  .every(condition => hover.conditions.includes(condition)) &&
                media.some(condition => !active.conditions.includes(condition)) &&
                !sameValue(active.value, hover.value) &&
                JSON.stringify(context.sourceCode.getTokens(active.value).map(token => token.value)) !==
                  JSON.stringify(context.sourceCode.getTokens(hover.value).map(token => token.value)),
            );
            if (competing) {
              context.report({ node: hover.node.key, messageId: 'excludePressed', data: { state } });
              break;
            }
          }
        }
      },
    };
  },
});

function collectBranches(object: ESTree.ObjectExpression, conditions: string[] = []): Branch[] {
  return object.properties.flatMap(node => {
    if (node.type !== 'Property') {
      return [];
    }
    const key = propertyName(node.key, node.computed);
    if (!key || (key !== 'default' && !key.startsWith('@') && selectorStates(key) === undefined)) {
      return [];
    }
    const path = key === 'default' ? conditions : [...conditions, key];
    if (node.value.type === 'ObjectExpression') {
      return collectBranches(node.value, path);
    }
    return node.value.type === 'Literal' && node.value.value === null
      ? []
      : [{ node, value: node.value, conditions: path }];
  });
}

function selectorStates(selector: string): string[] | undefined {
  const positive = selector.replace(/:not\([^()]*\)/g, '').replace(/:where\((\[[^\]]+\])\)/g, '$1');
  return /^(?::[\w-]+|\[[\w-]+(?:=["']?[\w-]+["']?)?\])*$/.test(positive)
    ? (positive.match(/\[[^\]]+\]|:[\w-]+/g) ?? [])
    : undefined;
}

function insideCreate(node: ESTree.Node): boolean {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === 'CallExpression') {
      return (
        parent.callee.type === 'MemberExpression' &&
        parent.callee.object.type === 'Identifier' &&
        parent.callee.object.name === 'stylex' &&
        propertyName(parent.callee.property, parent.callee.computed) === 'create'
      );
    }
  }
  return false;
}

function sameValue(left: ESTree.Node, right: ESTree.Node): boolean {
  if (left.type === 'Literal' && right.type === 'Literal') {
    return left.value === right.value;
  }
  if (left.type === 'Identifier' && right.type === 'Identifier') {
    return left.name === right.name;
  }
  if (left.type === 'MemberExpression' && right.type === 'MemberExpression') {
    const key = propertyName(left.property, left.computed);
    return (
      key !== undefined && key === propertyName(right.property, right.computed) && sameValue(left.object, right.object)
    );
  }
  return false;
}
