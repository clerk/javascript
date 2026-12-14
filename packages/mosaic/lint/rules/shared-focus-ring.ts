import type { ESTree } from '@oxlint/plugins';
import { defineRule } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';
import { unwrapExpression } from '../shared/unwrap-expression.ts';

export const sharedFocusRing = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      sharedRing:
        'Compose focusOutline.visible or focusOutline.within from styles/focus-outline.styles.ts instead of drawing a focus outline. Color and offset overrides, outline resets, and forced-colors fallbacks are allowed.',
    },
  },
  createOnce(context) {
    function resolve(node: ESTree.Node, seen = new Set<ESTree.Node>()): ESTree.Node {
      node = unwrapExpression(node);
      if (node.type !== 'Identifier' || seen.has(node)) {
        return node;
      }
      seen.add(node);
      const initialScope = context.sourceCode.getScope(node);
      for (let scope: typeof initialScope | null = initialScope; scope; scope = scope.upper) {
        const variable = scope.set.get(node.name);
        if (!variable) {
          continue;
        }
        const definition = variable.defs[0];
        if (
          definition?.parent?.type === 'VariableDeclaration' &&
          definition.parent.kind === 'const' &&
          definition.node.type === 'VariableDeclarator' &&
          definition.node.init
        ) {
          return resolve(definition.node.init, seen);
        }
        break;
      }
      return node;
    }

    function inspect(node: ESTree.Node, keys: string[] = [], seen = new Set<ESTree.Node>()) {
      node = resolve(node);
      if (node.type !== 'ObjectExpression' || seen.has(node)) {
        return;
      }
      const ancestors = new Set(seen).add(node);
      for (const property of node.properties) {
        if (property.type !== 'Property') {
          continue;
        }
        const key = propertyName(property.key, property.computed);
        if (key === undefined) {
          continue;
        }
        const path = [...keys, key];
        const value = resolve(property.value);
        if (value.type === 'ObjectExpression') {
          inspect(value, path, ancestors);
          continue;
        }
        const outline = path.slice(1).find(part => ['outline', 'outlineWidth', 'outlineStyle'].includes(part));
        if (
          outline &&
          path.some(isFocusSelector) &&
          !path.some(part => /^@media\s*\(forced-colors:\s*active\)$/.test(part)) &&
          drawsOutline(outline, value)
        ) {
          context.report({ node: property, messageId: 'sharedRing' });
        }
      }
    }

    return {
      ImportDeclaration(node) {
        if (node.source.value !== '@stylexjs/stylex' || node.importKind === 'type') {
          return;
        }
        for (const variable of context.sourceCode.getDeclaredVariables(node)) {
          const definition = variable.defs[0]?.node;
          const namedCreate =
            definition?.type === 'ImportSpecifier' &&
            propertyName(definition.imported, false) === 'create' &&
            definition.importKind !== 'type';
          const namespace =
            definition?.type === 'ImportNamespaceSpecifier' || definition?.type === 'ImportDefaultSpecifier';
          for (const reference of variable.references) {
            let callee: ESTree.Node = reference.identifier;
            let usage = reference.identifier.parent;
            if (
              namespace &&
              usage.type === 'MemberExpression' &&
              usage.object === reference.identifier &&
              propertyName(usage.property, usage.computed) === 'create'
            ) {
              callee = usage;
              usage = usage.parent;
            } else if (!namedCreate) {
              continue;
            }
            if (usage.type === 'CallExpression' && usage.callee === callee && usage.arguments[0]) {
              inspect(usage.arguments[0]);
            }
          }
        }
      },
    };
  },
});

function isFocusSelector(key: string): boolean {
  const selector = key.replace(/\[[^\]]*\]/g, '').replace(/:not\([^()]*\)/g, '');
  return key.startsWith(':') && !selector.includes(':not(') && /:focus(?:-visible|-within)?(?![\w-])/.test(selector);
}

function drawsOutline(property: string, value: ESTree.Node): boolean {
  if (value.type === 'MemberExpression') {
    return (
      propertyName(value.property, value.computed) ===
      `--cl-focus-outline-${property === 'outlineWidth' ? 'width' : 'style'}`
    );
  }
  const text =
    value.type === 'Literal'
      ? String(value.value)
      : value.type === 'TemplateLiteral'
        ? value.quasis.map(part => part.value.cooked ?? '').join(' ')
        : '';
  if (property === 'outlineWidth') {
    return /^(thin|medium|thick)$/.test(text) || (/^\d*\.?\d+(px|em|rem)?$/.test(text) && Number.parseFloat(text) > 0);
  }
  if (/(?:^|\s)(none|hidden|0(?:px|em|rem)?)(?=\s|$)/.test(text.replace(/\([^()]*\)/g, ''))) {
    return false;
  }
  return /\b(auto|solid|dashed|dotted|double|groove|ridge|inset|outset)\b/.test(text);
}
