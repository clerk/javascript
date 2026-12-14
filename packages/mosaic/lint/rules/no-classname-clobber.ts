import { defineRule } from '@oxlint/plugins';
import type { ESTree, Scope } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';
import { unwrapExpression } from '../shared/unwrap-expression.ts';

type Analysis = {
  scopeOf: (node: ESTree.Node) => Scope;
  summaries: Map<ESTree.Node, ClassWrite[]>;
  cycles: number;
};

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
    const analysis: Analysis = {
      scopeOf: node => context.sourceCode.getScope(node),
      summaries: new Map(),
      cycles: 0,
    };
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
          !preservesClass(write.value, previous, analysis) &&
          !mergesPrevious(write.bag, previous, analysis)
        ) {
          context.report({ node: write.node, messageId: 'mergeClasses' });
        }
        previous = write;
      }
    }
    return {
      before() {
        analysis.summaries.clear();
        analysis.cycles = 0;
      },
      ObjectExpression(node) {
        checkWrites(objectWrites(node, analysis));
      },
      JSXOpeningElement(node) {
        checkWrites(
          node.attributes.flatMap(attribute =>
            attribute.type === 'JSXSpreadAttribute'
              ? classWrites(attribute.argument, analysis)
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

function definition(node: ESTree.Node & { type: 'Identifier'; name: string }, analysis: Analysis) {
  for (let current: Scope | null = analysis.scopeOf(node); current; current = current.upper) {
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

function resolve(value: ESTree.Node, analysis: Analysis, seen = new Set<ESTree.Node>()): ESTree.Node {
  const node = unwrapExpression(value);
  if (node.type !== 'Identifier' || seen.has(node)) {
    return node;
  }
  seen.add(node);
  const binding = definition(node, analysis);
  if (binding?.node.type === 'VariableDeclarator' && binding.node.id.type === 'Identifier' && binding.node.init) {
    return resolve(binding.node.init, analysis, seen);
  }
  return node;
}

function imported(
  value: ESTree.Node,
  analysis: Analysis,
  seen = new Set<ESTree.Node>(),
): { source: string; name: string } | undefined {
  const node = resolve(value, analysis);
  if (seen.has(node)) {
    return undefined;
  }
  seen.add(node);
  if (node.type === 'MemberExpression') {
    const owner = imported(node.object, analysis, seen);
    const name = propertyName(node.property, node.computed);
    return owner && (owner.name === '*' || owner.name === 'default') && name
      ? { source: owner.source, name }
      : undefined;
  }
  if (node.type !== 'Identifier') {
    return undefined;
  }
  const binding = definition(node, analysis);
  if (binding?.node.type === 'VariableDeclarator' && binding.node.id.type === 'ObjectPattern' && binding.node.init) {
    const property = binding.node.id.properties.find(
      property => property.type === 'Property' && property.value === binding.name,
    );
    const owner = imported(binding.node.init, analysis, seen);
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

function classWrites(value: ESTree.Node, analysis: Analysis, seen = new Set<ESTree.Node>()): ClassWrite[] {
  const node = resolve(value, analysis);
  if (seen.has(node)) {
    analysis.cycles++;
    return [];
  }
  const cached = analysis.summaries.get(node);
  if (cached) {
    return cached.map(write => ({ ...write, node: value }));
  }
  const cycles = analysis.cycles;
  const writes = summarizeClasses(node, analysis, new Set(seen).add(node));
  if (cycles === analysis.cycles) {
    analysis.summaries.set(node, writes);
  }
  return writes.map(write => ({ ...write, node: value }));
}

function summarizeClasses(node: ESTree.Node, analysis: Analysis, visited: Set<ESTree.Node>): ClassWrite[] {
  if (node.type === 'ObjectExpression') {
    const last = objectWrites(node, analysis, visited).at(-1);
    return last ? [last] : [];
  }
  if (node.type !== 'CallExpression') {
    return [];
  }
  const callee = imported(node.callee, analysis);
  if (!callee) {
    return [];
  }
  if (callee.source === '@stylexjs/stylex' && callee.name === 'props') {
    return [{ node, bag: node }];
  }
  if (callee.name === 'themeProps' && /^(?:\.\.?\/)+props(?:\.ts)?$/.test(callee.source)) {
    return [{ node, bag: node }];
  }
  if (isMerge(callee) && node.arguments.some(argument => classWrites(argument, analysis, visited).length > 0)) {
    return [{ node, bag: node }];
  }
  return [];
}

function preservesClass(
  value: ESTree.Node | undefined,
  previous: ClassWrite,
  analysis: Analysis,
  seen = new Set<ESTree.Node>(),
): boolean {
  if (!value) {
    return false;
  }
  const node = resolve(value, analysis);
  if (seen.has(node)) {
    return false;
  }
  const visited = new Set(seen).add(node);
  const earlier = previous.value && resolve(previous.value, analysis);
  if (
    node === earlier ||
    (node.type === 'Identifier' &&
      earlier?.type === 'Identifier' &&
      definition(node, analysis) !== undefined &&
      definition(node, analysis) === definition(earlier, analysis))
  ) {
    return true;
  }
  if (node.type === 'Identifier') {
    const binding = definition(node, analysis);
    if (binding?.node.type === 'VariableDeclarator' && binding.node.id.type === 'ObjectPattern' && binding.node.init) {
      const property = binding.node.id.properties.find(
        property => property.type === 'Property' && property.value === binding.name,
      );
      if (property?.type === 'Property' && propertyName(property.key, property.computed) === 'className') {
        return sameClassBag(binding.node.init, previous, analysis);
      }
    }
  }
  if (node.type === 'MemberExpression' && propertyName(node.property, node.computed) === 'className') {
    return sameClassBag(node.object, previous, analysis);
  }
  if (node.type === 'TemplateLiteral') {
    return node.expressions.some(expression => preservesClass(expression, previous, analysis, visited));
  }
  return (
    node.type === 'BinaryExpression' &&
    node.operator === '+' &&
    (preservesClass(node.left, previous, analysis, visited) || preservesClass(node.right, previous, analysis, visited))
  );
}

function objectWrites(node: ESTree.ObjectExpression, analysis: Analysis, seen = new Set<ESTree.Node>()): ClassWrite[] {
  return node.properties.flatMap(property => {
    if (property.type === 'SpreadElement') {
      return classWrites(property.argument, analysis, seen);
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

function mergesPrevious(bag: ESTree.Node | undefined, previous: ClassWrite, analysis: Analysis): boolean {
  if (bag?.type !== 'CallExpression') {
    return false;
  }
  const callee = imported(bag.callee, analysis);
  return (
    callee !== undefined &&
    isMerge(callee) &&
    bag.arguments.some(argument => {
      const writes = classWrites(argument, analysis);
      return writes.some(
        write =>
          (previous.bag !== undefined && write.bag === previous.bag) || preservesClass(write.value, previous, analysis),
      );
    })
  );
}

function sameClassBag(value: ESTree.Node, previous: ClassWrite, analysis: Analysis): boolean {
  return previous.bag !== undefined && classWrites(value, analysis).some(write => write.bag === previous.bag);
}
