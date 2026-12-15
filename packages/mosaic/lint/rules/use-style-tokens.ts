import { defineRule } from '@oxlint/plugins';
import type { ESTree, Scope } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';
import { unwrapExpression } from '../shared/unwrap-expression.ts';

export const useStyleTokens = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      token:
        'Use a Mosaic {{group}} token for {{property}}, or derive the value from a token. Preserve intentional off-scale values with a reasoned suppression; do not round to a token.',
    },
  },
  createOnce(context) {
    let reported = new Set<ESTree.Node>();
    let inspected = new Map<ESTree.Node, Set<string | undefined>>();
    let inspectedStyles = new Set<ESTree.Node>();

    function localValue(node: ESTree.Node): ESTree.Node | undefined {
      if (node.type !== 'Identifier') {
        return;
      }
      for (let scope: Scope | null = context.sourceCode.getScope(node); scope; scope = scope.upper) {
        const variable = scope.set.get(node.name);
        if (!variable) {
          continue;
        }
        const definition = variable.defs.length === 1 ? variable.defs[0] : undefined;
        if (
          definition?.node.type === 'VariableDeclarator' &&
          definition.node.id.type === 'Identifier' &&
          definition.node.parent.type === 'VariableDeclaration' &&
          definition.node.parent.kind === 'const'
        ) {
          return definition.node.init ?? undefined;
        }
        return;
      }
    }

    function inspect(value: ESTree.Node, property?: string) {
      const node = unwrapExpression(value);
      const properties = inspected.get(node) ?? new Set<string | undefined>();
      if (properties.has(property)) {
        return;
      }
      properties.add(property);
      inspected.set(node, properties);
      const local = localValue(node);
      if (local) {
        inspect(local, property);
      } else if (node.type === 'ObjectExpression') {
        for (const entry of node.properties) {
          if (entry.type === 'SpreadElement') {
            inspect(entry.argument, property);
          } else if (entry.type === 'Property') {
            const key = propertyName(entry.key, entry.computed);
            inspect(entry.value, property ?? (key && tokenGroup(key) ? key : undefined));
          }
        }
      } else if (node.type === 'ArrowFunctionExpression') {
        inspect(node.body, property);
      } else if (node.type === 'BlockStatement') {
        for (const statement of node.body) {
          if (statement.type === 'ReturnStatement' && statement.argument) {
            inspect(statement.argument, property);
          }
        }
      } else if (node.type === 'ConditionalExpression') {
        inspect(node.consequent, property);
        inspect(node.alternate, property);
      } else if (node.type === 'LogicalExpression') {
        if (node.operator !== '&&') {
          inspect(node.left, property);
        }
        inspect(node.right, property);
      } else if (property) {
        const literal =
          node.type === 'Literal'
            ? node.value
            : node.type === 'TemplateLiteral' && node.expressions.length === 0
              ? node.quasis[0]?.value.cooked
              : node.type === 'UnaryExpression' &&
                  node.operator === '-' &&
                  node.argument.type === 'Literal' &&
                  typeof node.argument.value === 'number'
                ? -node.argument.value
                : undefined;
        if (
          (typeof literal === 'string' || typeof literal === 'number') &&
          !allowedLiteral(property, literal) &&
          !reported.has(node)
        ) {
          reported.add(node);
          context.report({ node, messageId: 'token', data: { property, group: tokenGroup(property) } });
        }
      }
    }

    function inspectStyles(value: ESTree.Node) {
      const node = unwrapExpression(value);
      if (inspectedStyles.has(node)) {
        return;
      }
      inspectedStyles.add(node);
      const local = localValue(node);
      if (local) {
        inspectStyles(local);
      } else if (node.type === 'ObjectExpression') {
        for (const entry of node.properties) {
          if (entry.type === 'Property') {
            inspect(entry.value);
          } else if (entry.type === 'SpreadElement') {
            inspectStyles(entry.argument);
          }
        }
      }
    }

    return {
      before() {
        reported = new Set();
        inspected = new Map();
        inspectedStyles = new Set();
      },
      ImportDeclaration(node) {
        if (node.source.value !== '@stylexjs/stylex' || node.importKind === 'type') {
          return;
        }
        for (const variable of context.sourceCode.getDeclaredVariables(node)) {
          const definition = variable.defs[0]?.node;
          if (definition?.type === 'ImportSpecifier' && definition.importKind === 'type') {
            continue;
          }
          for (const reference of variable.references) {
            let usage: ESTree.Node = reference.identifier;
            if (definition?.type === 'ImportSpecifier' && propertyName(definition.imported, false) !== 'default') {
              if (
                propertyName(definition.imported, false) !== 'create' &&
                propertyName(definition.imported, false) !== 'keyframes'
              ) {
                continue;
              }
            } else {
              const member = usage.parent;
              if (
                member.type !== 'MemberExpression' ||
                member.object !== usage ||
                !['create', 'keyframes'].includes(propertyName(member.property, member.computed) ?? '')
              ) {
                continue;
              }
              usage = member;
            }
            const call = usage.parent;
            if (call.type === 'CallExpression' && call.callee === usage && call.arguments[0]) {
              inspectStyles(call.arguments[0]);
            }
          }
        }
      },
    };
  },
});

function tokenGroup(property: string): string | undefined {
  if (/^(color|backgroundColor|(?:border.*|outline|textDecoration|caret|accent)Color|fill|stroke)$/.test(property)) {
    return 'color';
  }
  if (/^border.*Radius$/.test(property)) {
    return 'radius';
  }
  if (
    /^(?:padding|margin)(?:Top|Right|Bottom|Left|Block|Inline|BlockStart|BlockEnd|InlineStart|InlineEnd)?$/.test(
      property,
    ) ||
    /^(gap|rowGap|columnGap)$/.test(property)
  ) {
    return 'spacing';
  }
  if (/^(fontSize|lineHeight|fontWeight|fontFamily)$/.test(property)) {
    return 'typography';
  }
  if (property === 'boxShadow') {
    return 'shadow';
  }
  if (/^transition(?:Duration|Delay|TimingFunction)$/.test(property)) {
    return 'motion';
  }
}

function allowedLiteral(property: string, value: string | number): boolean {
  const text = String(value).trim();
  if (
    /^(inherit|initial|unset|revert|revert-layer)$/.test(text) ||
    /^[+-]?(?:0+(?:\.0*)?|\.0+)(?:[a-z%]+)?$/i.test(text)
  ) {
    return true;
  }
  if (/\bvar\(/.test(text)) {
    return true;
  }
  const group = tokenGroup(property);
  if (group === 'motion' && !/[()]/.test(text) && text.includes(',')) {
    return text.split(',').every(part => allowedLiteral(property, part));
  }
  if (group === 'color') {
    if (/^(color-mix|light-dark|oklch|rgb|hsl)\(/i.test(text) && /\bcurrentcolor\b/i.test(text)) {
      return true;
    }
    return /^(transparent|currentcolor|none|Canvas|CanvasText|LinkText|VisitedText|ActiveText|ButtonFace|ButtonText|ButtonBorder|Field|FieldText|Highlight|HighlightText|SelectedItem|SelectedItemText|Mark|MarkText|GrayText|AccentColor|AccentColorText)$/i.test(
      text,
    );
  }
  if (group === 'radius' && !/[()]/.test(text) && /[\s/]/.test(text)) {
    return text.split(/[\s/]+/).every(part => allowedLiteral(property, part));
  }
  if (group === 'spacing' && !/[()]/.test(text) && /\s/.test(text)) {
    return text.split(/\s+/).every(part => allowedLiteral(property, part));
  }
  if (group === 'spacing' && /^-?(?:\d*\.)?\d+(em|lh|ch)$/.test(text)) {
    return true;
  }
  if (group === 'spacing' || group === 'radius' || property === 'fontSize') {
    return /^(auto|normal)$/.test(text) || /^-?(?:\d*\.)?\d+%$/.test(text) || /^(calc|min|max|clamp)\(/.test(text);
  }
  if (property === 'lineHeight') {
    return text === '1' || text === 'normal' || /^(calc|min|max|clamp)\(/.test(text);
  }
  return (group === 'shadow' && text === 'none') || (property === 'transitionTimingFunction' && text === 'linear');
}
