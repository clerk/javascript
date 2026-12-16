import { defineRule, type ESTree } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';
import { unwrapExpression } from '../shared/unwrap-expression.ts';

export const noPhysicalProperties = defineRule({
  meta: {
    type: 'problem',
    fixable: 'code',
    schema: [],
    messages: {
      direction:
        'Replace {{property}} with {{replacement}}. Review placement and transforms together before changing an anchor.',
      anchor:
        'Changing {{property}} to {{replacement}} can change transformed placement in RTL. Resolve the anchor and transform together; no automatic fix is safe here.',
      conflict: '{{property}} and {{replacement}} are both declared. Choose the intended value before migrating.',
      unverified:
        'The horizontal transform cannot be verified for RTL. Resolve the transform and inline anchor together.',
      value: 'Use {{replacement}} for {{property}} so the value follows writing direction.',
      centering:
        'This inline anchor may reverse without its transform in RTL. Use symmetric insets with auto margins, or matching opposite translations for each RTL condition.',
    },
  },
  createOnce(context) {
    function checkStyle(node: ESTree.Node): void {
      const style = unwrapExpression(node);
      if (style.type === 'ArrowFunctionExpression') {
        checkStyle(style.body);
        return;
      }
      if (style.type === 'BlockStatement') {
        for (const statement of style.body) {
          if (statement.type === 'ReturnStatement' && statement.argument) checkStyle(statement.argument);
        }
        return;
      }
      if (style.type !== 'ObjectExpression') return;
      const properties = styleProperties(style);
      const declarations = properties.filter(property => property.type === 'Property');
      const transforms = declarations.filter(property => propertyName(property.key, property.computed) === 'transform');
      const individualTransform = declarations.some(property =>
        ['translate', 'rotate', 'scale'].includes(propertyName(property.key, property.computed) ?? ''),
      );
      const unknownKeys = properties.some(
        property => property.type !== 'Property' || propertyName(property.key, property.computed) === undefined,
      );
      for (const declaration of declarations) {
        const name = propertyName(declaration.key, declaration.computed);
        if (name === undefined) continue;
        if (/^[:@&]/.test(name)) checkStyle(declaration.value);
        const replacement = logicalProperty(name);
        if (replacement) {
          const conflict = declarations.some(property => propertyName(property.key, property.computed) === replacement);
          const unsafeAnchor =
            (name === 'left' || name === 'right') &&
            (individualTransform ||
              transforms.some(transform =>
                branches(transform.value).some(branch => horizontalMotion(staticText(branch.node)).kind !== 'none'),
              ));
          context.report({
            node: declaration.key,
            messageId: conflict ? 'conflict' : unsafeAnchor ? 'anchor' : 'direction',
            data: { property: name, replacement },
            fix:
              conflict || unknownKeys || unsafeAnchor
                ? undefined
                : fixer => {
                    const key = declaration.key.type === 'Literal' ? JSON.stringify(replacement) : replacement;
                    return fixer.replaceText(declaration.key, declaration.shorthand ? `${key}: ${name}` : key);
                  },
          });
        }
        if (name === 'textAlign' || name === 'float' || name === 'clear') {
          for (const leaf of branches(declaration.value)) {
            const value = staticText(leaf.node);
            if (value !== 'left' && value !== 'right') continue;
            const side = value === 'left' ? 'start' : 'end';
            const replacement = name === 'textAlign' ? side : `inline-${side}`;
            context.report({
              node: leaf.node,
              messageId: 'value',
              data: { property: name, replacement },
              fix: fixer => fixer.replaceText(leaf.node, JSON.stringify(replacement)),
            });
          }
        }
        if (name === 'insetInlineStart' || name === 'insetInlineEnd') {
          const centered = branches(declaration.value).some(leaf =>
            ['50%', '-50%'].includes(staticText(leaf.node) ?? ''),
          );
          if (!centered) continue;
          if (individualTransform) {
            context.report({ node: declaration.key, messageId: 'unverified' });
            continue;
          }
          for (const transform of transforms) {
            const problem = centeringProblem(transform.value);
            if (problem) {
              context.report({ node: declaration.key, messageId: problem });
              break;
            }
          }
        }
      }
    }

    return {
      ImportDeclaration(node) {
        if (node.source.value !== '@stylexjs/stylex' || node.importKind === 'type') return;
        for (const variable of context.sourceCode.getDeclaredVariables(node)) {
          const definition = variable.defs[0]?.node;
          if (!definition || (definition.type === 'ImportSpecifier' && definition.importKind === 'type')) continue;
          const imported = definition.type === 'ImportSpecifier' ? propertyName(definition.imported, false) : undefined;
          for (const reference of variable.references) {
            let callee: ESTree.Node = reference.identifier;
            let method = imported;
            if (imported === undefined || imported === 'default') {
              const member = callee.parent;
              if (member.type !== 'MemberExpression' || member.object !== callee) continue;
              method = propertyName(member.property, member.computed);
              callee = member;
            }
            if (method !== 'create' && method !== 'keyframes') continue;
            const call = callee.parent;
            if (call.type !== 'CallExpression' || call.callee !== callee) continue;
            const argument = call.arguments[0];
            if (!argument) continue;
            const slots = unwrapExpression(argument);
            if (slots.type !== 'ObjectExpression') continue;
            for (const slot of styleProperties(slots)) {
              if (slot.type === 'Property') checkStyle(slot.value);
            }
          }
        }
      },
    };
  },
});

function styleProperties(style: ESTree.ObjectExpression): ESTree.ObjectExpression['properties'] {
  return style.properties.flatMap(property => {
    if (property.type !== 'SpreadElement') return [property];
    const value = unwrapExpression(property.argument);
    return value.type === 'ObjectExpression' ? styleProperties(value) : [property];
  });
}

function logicalProperty(name: string): string | undefined {
  if (name === 'left') return 'insetInlineStart';
  if (name === 'right') return 'insetInlineEnd';
  const edge = /^(margin|padding|border)(Left|Right)(Width|Style|Color)?$/.exec(name);
  if (edge) return `${edge[1]}Inline${edge[2] === 'Left' ? 'Start' : 'End'}${edge[3] ?? ''}`;
  const corner = /^border(Top|Bottom)(Left|Right)Radius$/.exec(name);
  if (corner) return `border${corner[1] === 'Top' ? 'Start' : 'End'}${corner[2] === 'Left' ? 'Start' : 'End'}Radius`;
  return undefined;
}

type Branch = { node: ESTree.Node; conditions: string[] };

function branches(node: ESTree.Node, conditions: string[] = []): Branch[] {
  const value = unwrapExpression(node);
  if (value.type !== 'ObjectExpression') return [{ node: value, conditions }];
  return value.properties.flatMap(property => {
    if (property.type !== 'Property') return [{ node: property, conditions }];
    const key = propertyName(property.key, property.computed);
    return branches(property.value, key === 'default' ? conditions : [...conditions, key ?? '?']);
  });
}

function staticText(node: ESTree.Node): string | undefined {
  if (node.type === 'Literal') return String(node.value);
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0)
    return node.quasis[0]?.value.cooked ?? undefined;
  return undefined;
}

function isRtl(condition: string): boolean {
  return /^:dir\(\s*rtl\s*\)$/.test(condition);
}

function centeringProblem(node: ESTree.Node): 'centering' | 'unverified' | undefined {
  const values = branches(node).map(branch => ({ ...branch, motion: horizontalMotion(staticText(branch.node)) }));
  if (values.some(branch => branch.motion.kind === 'unknown')) return 'unverified';
  for (const branch of values) {
    const motion = branch.motion;
    if (motion.kind !== 'shift' || branch.conditions.some(isRtl)) continue;
    const conditions = branch.conditions.filter(condition => !isRtl(condition)).sort();
    if (conditions.includes('?')) return 'unverified';
    const overrides = values.filter(
      other =>
        other.conditions.some(isRtl) &&
        JSON.stringify(other.conditions.filter(condition => !isRtl(condition)).sort()) === JSON.stringify(conditions),
    );
    if (
      overrides.length === 0 ||
      overrides.some(
        other =>
          other.motion.kind !== 'shift' || other.motion.amount !== -motion.amount || other.motion.unit !== motion.unit,
      )
    )
      return 'centering';
  }
  return undefined;
}

type Motion = { kind: 'none' } | { kind: 'unknown' } | { kind: 'shift'; amount: number; unit: string };

function horizontalMotion(text: string | undefined): Motion {
  if (text === 'none' || text === 'null' || text === '') return { kind: 'none' };
  if (text === undefined) return { kind: 'unknown' };
  const steps = transformSteps(text);
  if (steps === undefined) return { kind: 'unknown' };
  let motion: Motion = { kind: 'none' };
  let rotated = false;
  for (const step of steps) {
    if (/^(rotate(?:[xyz]|3d)?|skew[xy]?|perspective)$/.test(step.name)) {
      rotated = true;
      continue;
    }
    if (!rotated && /^(translate|scale)[yz]$/.test(step.name)) continue;
    if (rotated || !['translate', 'translatex', 'translate3d'].includes(step.name)) return { kind: 'unknown' };
    const coordinate = /^\s*([+-]?(?:\d+\.?\d*|\.\d+))([a-z%]*)\s*(?:,|$)/i.exec(step.arguments);
    if (!coordinate) return { kind: 'unknown' };
    const amount = Number(coordinate[1]);
    if (amount === 0) continue;
    if (motion.kind !== 'none') return { kind: 'unknown' };
    motion = { kind: 'shift', amount, unit: coordinate[2].toLowerCase() };
  }
  return motion;
}

function transformSteps(text: string): { name: string; arguments: string }[] | undefined {
  const steps: { name: string; arguments: string }[] = [];
  const opening = /\s*([a-z][a-z0-9]*)\s*\(/iy;
  let cursor = 0;
  while (text.slice(cursor).trim() !== '') {
    opening.lastIndex = cursor;
    const match = opening.exec(text);
    if (!match) return undefined;
    const start = opening.lastIndex;
    cursor = start;
    let depth = 1;
    while (cursor < text.length && depth > 0) {
      if (text[cursor] === '(') depth++;
      if (text[cursor] === ')') depth--;
      cursor++;
    }
    if (depth !== 0) return undefined;
    steps.push({ name: match[1].toLowerCase(), arguments: text.slice(start, cursor - 1) });
  }
  return steps;
}
