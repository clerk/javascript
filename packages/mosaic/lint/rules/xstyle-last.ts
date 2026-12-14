import { defineRule } from '@oxlint/plugins';
import type { ESTree } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';
import { unwrapExpression } from '../shared/unwrap-expression.ts';

type Origin = 'stylex' | 'compose' | 'props' | 'caller' | undefined;

export const xstyleLast = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      callerLast: 'Compose the caller’s xstyle last in stylex.props so internal styles cannot override it.',
    },
  },
  createOnce(context) {
    function origin(value: ESTree.Node, seen = new Set<ESTree.Node>()): Origin {
      const node = unwrapExpression(value);
      if (seen.has(node)) {
        return undefined;
      }
      seen.add(node);
      if (node.type === 'ChainExpression') {
        return origin(node.expression, seen);
      }
      if (node.type === 'SpreadElement') {
        return origin(node.argument, seen);
      }
      if (node.type === 'MemberExpression') {
        return memberOrigin(origin(node.object, seen), propertyName(node.property, node.computed));
      }
      if (node.type !== 'Identifier') {
        return undefined;
      }
      let scope = context.sourceCode.getScope(node);
      while (!scope.set.has(node.name) && scope.upper) {
        scope = scope.upper;
      }
      const variable = scope.set.get(node.name);
      if (
        !variable ||
        variable.defs.length !== 1 ||
        variable.references.some(ref => {
          if (ref.isWrite() && !ref.init) {
            return true;
          }
          const member = ref.identifier.parent;
          if (member.type !== 'MemberExpression' || member.object !== ref.identifier) {
            return false;
          }
          const parent = member.parent;
          return (
            (parent.type === 'AssignmentExpression' && parent.left === member) ||
            parent.type === 'UpdateExpression' ||
            (parent.type === 'UnaryExpression' && parent.operator === 'delete')
          );
        })
      ) {
        return undefined;
      }
      const definition = variable.defs[0];
      if (definition.type === 'ImportBinding') {
        if (
          definition.parent?.type !== 'ImportDeclaration' ||
          definition.parent.source.value !== '@stylexjs/stylex' ||
          definition.parent.importKind === 'type'
        ) {
          return undefined;
        }
        const specifier = definition.node;
        if (specifier.type === 'ImportSpecifier') {
          if (specifier.importKind === 'type') {
            return undefined;
          }
          const name = propertyName(specifier.imported, false);
          return name === 'props' ? 'compose' : name === 'default' ? 'stylex' : undefined;
        }
        return 'stylex';
      }
      if (
        definition.type === 'Parameter' &&
        (definition.node.type === 'FunctionDeclaration' ||
          definition.node.type === 'FunctionExpression' ||
          definition.node.type === 'ArrowFunctionExpression')
      ) {
        const first = definition.node.params[0];
        const parameter = first?.type === 'AssignmentPattern' ? first.left : first;
        if (parameter === definition.name) {
          return 'props';
        }
        return destructuredOrigin(parameter, definition.name, 'props');
      }
      if (
        definition.node.type !== 'VariableDeclarator' ||
        definition.node.parent.type !== 'VariableDeclaration' ||
        definition.node.parent.kind !== 'const'
      ) {
        return undefined;
      }
      const declaration = definition.node;
      if (!declaration.init) {
        return undefined;
      }
      const source = origin(declaration.init, seen);
      return declaration.id === definition.name ? source : destructuredOrigin(declaration.id, definition.name, source);
    }

    return {
      CallExpression(node) {
        if (origin(node.callee) !== 'compose') {
          return;
        }
        const atoms = node.arguments.flatMap(flatten).filter(atom => {
          if (atom.type === 'UnaryExpression' && atom.operator === 'void') {
            return false;
          }
          if (atom.type !== 'Identifier' || atom.name !== 'undefined') {
            return true;
          }
          let scope = context.sourceCode.getScope(atom);
          while (!scope.set.has(atom.name) && scope.upper) {
            scope = scope.upper;
          }
          return (scope.set.get(atom.name)?.defs.length ?? 0) > 0;
        });
        const caller = atoms.findIndex(atom => origin(atom) === 'caller');
        if (caller !== -1 && atoms.slice(caller + 1).some(atom => origin(atom) !== 'caller')) {
          context.report({ node: atoms[caller], messageId: 'callerLast' });
        }
      },
    };
  },
});

function memberOrigin(object: Origin, property: string | undefined): Origin {
  if (object === 'stylex' && property === 'props') {
    return 'compose';
  }
  return object === 'props' && property === 'xstyle' ? 'caller' : undefined;
}

function destructuredOrigin(pattern: ESTree.Node | undefined, binding: ESTree.Node, source: Origin): Origin {
  if (pattern?.type === 'AssignmentPattern') {
    pattern = pattern.left;
  }
  if (pattern?.type !== 'ObjectPattern') {
    return undefined;
  }
  for (const property of pattern.properties) {
    if (property.type !== 'Property') {
      continue;
    }
    const value = property.value.type === 'AssignmentPattern' ? property.value.left : property.value;
    if (value === binding) {
      return memberOrigin(source, propertyName(property.key, property.computed));
    }
  }
  return undefined;
}

function flatten(value: ESTree.Node): ESTree.Node[] {
  const node = unwrapExpression(value);
  if (node.type === 'ArrayExpression') {
    return node.elements.flatMap(element => (element ? flatten(element) : []));
  }
  if (node.type === 'SpreadElement' && unwrapExpression(node.argument).type === 'ArrayExpression') {
    return flatten(node.argument);
  }
  if (node.type === 'Literal' && (node.value === null || node.value === false)) {
    return [];
  }
  return [node];
}
