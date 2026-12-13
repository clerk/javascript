import { defineRule } from '@oxlint/plugins';
import type { ESTree, Scope } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';
import { unwrapExpression } from '../shared/unwrap-expression.ts';

type ScopeOf = (node: ESTree.Node) => Scope;

type ClassWrite = { node: ESTree.Node; value?: ESTree.Node; bag?: ESTree.Node };

export const noClassnameClobber = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      mergeClasses: 'This className overwrites an earlier className. Combine the prop bags with mergeStyleProps.',
    },
  },
  createOnce(context) {
    const scopeOf: ScopeOf = node => context.sourceCode.getScope(node);
    function checkWrites(writes: ClassWrite[]) {
      let previous: ClassWrite | undefined;
      for (const write of writes) {
        if (
          previous &&
          !(
            previous.bag !== undefined &&
            previous.bag === write.bag &&
            previous.value === undefined &&
            write.value === undefined
          ) &&
          !preservesClass(write.value, previous, scopeOf) &&
          !mergesPrevious(write.bag, previous, scopeOf)
        ) {
          context.report({ node: write.node, messageId: 'mergeClasses' });
        }
        previous = write;
      }
    }
    return {
      ObjectExpression(node) {
        checkWrites(objectWrites(node, scopeOf));
      },
      JSXOpeningElement(node) {
        checkWrites(
          node.attributes.flatMap(attribute =>
            attribute.type === 'JSXSpreadAttribute'
              ? classWrites(attribute.argument, scopeOf)
              : attribute.name.type === 'JSXIdentifier' && attribute.name.name === 'className'
                ? [
                    {
                      node: attribute,
                      value:
                        attribute.value?.type === 'JSXExpressionContainer'
                          ? attribute.value.expression
                          : (attribute.value ?? undefined),
                    },
                  ]
                : [],
          ),
        );
      },
    };
  },
});

function definition(node: ESTree.Node & { type: 'Identifier'; name: string }, scopeOf: ScopeOf) {
  for (let current: Scope | null = scopeOf(node); current; current = current.upper) {
    const variable = current.set.get(node.name);
    if (variable) {
      if (variable.defs.length !== 1 || variable.references.some(reference => reference.isWrite() && !reference.init)) {
        return undefined;
      }
      return variable.defs[0];
    }
  }
  return undefined;
}

function resolve(value: ESTree.Node, scopeOf: ScopeOf, seen = new Set<ESTree.Node>()): ESTree.Node {
  const node = unwrapExpression(value);
  if (node.type !== 'Identifier' || seen.has(node)) {
    return node;
  }
  seen.add(node);
  const binding = definition(node, scopeOf);
  if (binding?.node.type === 'VariableDeclarator' && binding.node.id.type === 'Identifier' && binding.node.init) {
    return resolve(binding.node.init, scopeOf, seen);
  }
  return node;
}

function imported(
  value: ESTree.Node,
  scopeOf: ScopeOf,
  seen = new Set<ESTree.Node>(),
): { source: string; name: string } | undefined {
  const node = resolve(value, scopeOf);
  if (seen.has(node)) {
    return undefined;
  }
  seen.add(node);
  if (node.type === 'MemberExpression') {
    const owner = imported(node.object, scopeOf, seen);
    const name = propertyName(node.property, node.computed);
    return owner && (owner.name === '*' || owner.name === 'default') && name
      ? { source: owner.source, name }
      : undefined;
  }
  if (node.type !== 'Identifier') {
    return undefined;
  }
  const binding = definition(node, scopeOf);
  if (binding?.node.type === 'VariableDeclarator' && binding.node.id.type === 'ObjectPattern' && binding.node.init) {
    const property = binding.node.id.properties.find(
      property => property.type === 'Property' && property.value === binding.name,
    );
    const owner = imported(binding.node.init, scopeOf, seen);
    const name = property?.type === 'Property' ? propertyName(property.key, property.computed) : undefined;
    return owner && (owner.name === '*' || owner.name === 'default') && name
      ? { source: owner.source, name }
      : undefined;
  }
  if (
    binding?.type !== 'ImportBinding' ||
    binding.parent?.type !== 'ImportDeclaration' ||
    binding.parent.importKind === 'type'
  ) {
    return undefined;
  }
  const specifier = binding.node;
  if (specifier.type === 'ImportSpecifier' && specifier.importKind === 'type') {
    return undefined;
  }
  return {
    source: String(binding.parent.source.value),
    name:
      specifier.type === 'ImportSpecifier'
        ? (propertyName(specifier.imported, false) ?? '')
        : specifier.type === 'ImportNamespaceSpecifier'
          ? '*'
          : 'default',
  };
}

function classWrites(value: ESTree.Node, scopeOf: ScopeOf, seen = new Set<ESTree.Node>()): ClassWrite[] {
  const node = resolve(value, scopeOf);
  if (seen.has(node)) {
    return [];
  }
  const visited = new Set(seen).add(node);
  if (node.type === 'ObjectExpression') {
    const last = objectWrites(node, scopeOf, visited).at(-1);
    return last ? [{ ...last, node: value, bag: node }] : [];
  }
  if (node.type !== 'CallExpression') {
    return [];
  }
  const callee = imported(node.callee, scopeOf);
  if (!callee) {
    return [];
  }
  if (callee.source === '@stylexjs/stylex' && callee.name === 'props') {
    return [{ node: value, bag: node }];
  }
  if (callee.name === 'themeProps' && /^(?:\.\.?\/)+props(?:\.ts)?$/.test(callee.source)) {
    return [{ node: value, bag: node }];
  }
  if (isMerge(callee) && node.arguments.some(argument => classWrites(argument, scopeOf, visited).length > 0)) {
    return [{ node: value, bag: node }];
  }
  return [];
}

function preservesClass(
  value: ESTree.Node | undefined,
  previous: ClassWrite,
  scopeOf: ScopeOf,
  seen = new Set<ESTree.Node>(),
): boolean {
  if (!value) {
    return false;
  }
  const node = resolve(value, scopeOf);
  if (seen.has(node)) {
    return false;
  }
  const visited = new Set(seen).add(node);
  const earlier = previous.value && resolve(previous.value, scopeOf);
  if (
    node === earlier ||
    (node.type === 'Identifier' &&
      earlier?.type === 'Identifier' &&
      definition(node, scopeOf) !== undefined &&
      definition(node, scopeOf) === definition(earlier, scopeOf))
  ) {
    return true;
  }
  if (node.type === 'MemberExpression' && propertyName(node.property, node.computed) === 'className') {
    return previous.bag !== undefined && resolve(node.object, scopeOf) === previous.bag;
  }
  if (node.type === 'TemplateLiteral') {
    return node.expressions.some(expression => preservesClass(expression, previous, scopeOf, visited));
  }
  return (
    node.type === 'BinaryExpression' &&
    node.operator === '+' &&
    (preservesClass(node.left, previous, scopeOf, visited) || preservesClass(node.right, previous, scopeOf, visited))
  );
}

function objectWrites(node: ESTree.ObjectExpression, scopeOf: ScopeOf, seen = new Set<ESTree.Node>()): ClassWrite[] {
  return node.properties.flatMap(property => {
    if (property.type === 'SpreadElement') {
      return classWrites(property.argument, scopeOf, seen);
    }
    return propertyName(property.key, property.computed) === 'className'
      ? [{ node: property, value: property.value, bag: node }]
      : [];
  });
}

function isMerge(callee: { source: string; name: string }): boolean {
  return (
    (callee.name === 'mergeStyleProps' && /^(?:\.\.?\/)+props(?:\.ts)?$/.test(callee.source)) ||
    (callee.name === 'mergeProps' && /^\.\.?\/.*(?:utils|utils\/use-render)(?:\.tsx?)?$/.test(callee.source))
  );
}

function mergesPrevious(bag: ESTree.Node | undefined, previous: ClassWrite, scopeOf: ScopeOf): boolean {
  if (bag?.type !== 'CallExpression') {
    return false;
  }
  const callee = imported(bag.callee, scopeOf);
  return (
    callee !== undefined &&
    isMerge(callee) &&
    bag.arguments.some(argument => {
      const writes = classWrites(argument, scopeOf);
      return writes.some(
        write =>
          (previous.bag !== undefined && write.bag === previous.bag) || preservesClass(write.value, previous, scopeOf),
      );
    })
  );
}
