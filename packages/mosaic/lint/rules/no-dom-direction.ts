import { defineRule } from '@oxlint/plugins';
import type { ESTree, Scope } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';
import { unwrapExpression } from '../shared/unwrap-expression.ts';

type Source = 'element' | 'document' | 'window' | 'style' | 'computedStyle' | 'react' | 'refFactory' | 'ref';

export const noDomDirection = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      useContext:
        'Read direction with useContext(DirectionContext), then use readingDirectionKeys for arrow keys. Do not derive reading direction from the DOM.',
    },
  },
  createOnce(context) {
    function source(value: ESTree.Node, seen = new Set<ESTree.Node>()): Source | undefined {
      if (value.type === 'TSAsExpression') {
        const type = context.sourceCode.getText(value.typeAnnotation);
        if (/^(?:HTML\w*Element|SVG\w*Element|Element)(?:\s*\|\s*(?:null|undefined))*$/.test(type)) {
          return 'element';
        }
      }
      const node = unwrapExpression(value);
      if (seen.has(node)) {
        return undefined;
      }
      seen.add(node);
      if (node.type === 'ChainExpression') {
        return source(node.expression, seen);
      }
      if (node.type === 'Identifier') {
        const variable = findVariable(context.sourceCode.getScope(node), node.name);
        const definition = variable?.defs[0];
        if (!definition) {
          if (node.name === 'document') return 'document';
          if (node.name === 'window' || node.name === 'globalThis') return 'window';
          if (node.name === 'getComputedStyle') return 'computedStyle';
          return undefined;
        }
        if (
          (definition.node.type === 'ImportDefaultSpecifier' || definition.node.type === 'ImportNamespaceSpecifier') &&
          definition.node.parent.type === 'ImportDeclaration' &&
          definition.node.parent.source.value === 'react'
        ) {
          return 'react';
        }
        if (definition.node.type === 'ImportSpecifier' && definition.node.parent.type === 'ImportDeclaration') {
          const imported = propertyName(definition.node.imported, definition.node.imported.type !== 'Identifier');
          const path = definition.node.parent.source.value;
          if (path === 'react' && (imported === 'useRef' || imported === 'createRef')) return 'refFactory';
          if (imported === 'getComputedStyle' && typeof path === 'string' && /\/(?:utils\/dom|utils)$/.test(path)) {
            return 'computedStyle';
          }
        }
        const name = definition.name;
        if (name.type === 'Identifier' && name.typeAnnotation) {
          const type = context.sourceCode.getText(name.typeAnnotation);
          if (/^:\s*(?:HTML\w*Element|SVG\w*Element|Element)(?:\s*\|\s*(?:null|undefined))*$/.test(type)) {
            return 'element';
          }
          if (/^:\s*CSSStyleDeclaration$/.test(type)) return 'style';
        }
        if (
          definition.node.type === 'VariableDeclarator' &&
          definition.node.id.type === 'Identifier' &&
          definition.node.init &&
          !variable?.references.some(reference => reference.isWrite() && !reference.init)
        ) {
          return source(definition.node.init, seen);
        }
        return undefined;
      }
      if (node.type === 'MemberExpression') {
        const owner = source(node.object, seen);
        const key = propertyName(node.property, node.computed);
        if (owner === 'react' && (key === 'useRef' || key === 'createRef')) return 'refFactory';
        if (owner === 'ref' && key === 'current') return 'element';
        if (owner === 'window' && key === 'getComputedStyle') return 'computedStyle';
        if (owner === 'window' && key === 'document') return 'document';
        if (owner === 'document' && ['body', 'documentElement', 'activeElement'].includes(key ?? '')) return 'element';
        if (owner === 'element' && key === 'ownerDocument') return 'document';
        if (owner === 'document' && key === 'defaultView') return 'window';
        if (owner === 'element' && key === 'style') return 'style';
        if (owner === 'element' && ['parentElement', 'firstElementChild', 'nextElementSibling'].includes(key ?? ''))
          return 'element';
      }
      if (node.type === 'CallExpression') {
        const callee = source(node.callee, new Set(seen));
        if (callee === 'computedStyle') return 'style';
        const refType = node.typeArguments?.params[0];
        if (
          callee === 'refFactory' &&
          refType &&
          /^(?:HTML\w*Element|SVG\w*Element|Element)(?:\s*\|\s*(?:null|undefined))*$/.test(
            context.sourceCode.getText(refType),
          )
        ) {
          return 'ref';
        }
        if (node.callee.type === 'MemberExpression') {
          const owner = source(node.callee.object, seen);
          const key = propertyName(node.callee.property, node.callee.computed);
          if (
            (owner === 'document' || owner === 'element') &&
            ['querySelector', 'getElementById', 'createElement', 'closest'].includes(key ?? '')
          ) {
            return 'element';
          }
        }
      }
      return undefined;
    }

    return {
      MemberExpression(node) {
        if (node.parent.type === 'AssignmentExpression' && node.parent.left === node && node.parent.operator === '=') {
          return;
        }
        const key = propertyName(node.property, node.computed);
        if (
          (key === 'direction' && source(node.object) === 'style') ||
          (key === 'dir' && source(node.object) === 'element')
        ) {
          context.report({ node, messageId: 'useContext' });
        }
      },
      CallExpression(node) {
        if (node.callee.type !== 'MemberExpression') return;
        const key = propertyName(node.callee.property, node.callee.computed);
        const argument = node.arguments[0];
        if (argument?.type !== 'Literal') return;
        if (
          (key === 'getPropertyValue' && argument.value === 'direction' && source(node.callee.object) === 'style') ||
          (['getAttribute', 'getAttributeNode'].includes(key ?? '') &&
            argument.value === 'dir' &&
            source(node.callee.object) === 'element')
        ) {
          context.report({ node, messageId: 'useContext' });
        }
      },
      VariableDeclarator(node) {
        if (node.id.type !== 'ObjectPattern' || !node.init) return;
        const owner = source(node.init);
        for (const property of node.id.properties) {
          if (property.type !== 'Property') continue;
          const key = propertyName(property.key, property.computed);
          if ((owner === 'style' && key === 'direction') || (owner === 'element' && key === 'dir')) {
            context.report({ node: property, messageId: 'useContext' });
          }
        }
      },
    };
  },
});

function findVariable(scope: Scope, name: string) {
  for (let current: Scope | null = scope; current; current = current.upper) {
    const variable = current.set.get(name);
    if (variable) return variable;
  }
  return undefined;
}
