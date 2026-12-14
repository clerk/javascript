import path from 'node:path';

import { defineRule } from '@oxlint/plugins';
import type { ESTree, Scope, SourceCode } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';

export const DEFAULT_CONTEXTS: Record<string, string> = {
  AvatarContext: 'avatar',
  BadgeContext: 'badge',
  ButtonContext: 'button',
  CardContext: 'card',
  CheckboxContext: 'checkbox',
  HeadingContext: 'heading',
  InputContext: 'input',
  InputGroupContext: 'input-group',
  ProviderButtonGroupContext: 'provider-button',
  RadioContext: 'radio',
  TextContext: 'text',
};

export const defaultContextOwnership = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      useContextProps:
        'Read default props with useContextProps: explicit props win over context, then component defaults.',
      ownDefaults:
        'Build this provider from its own props and state. Reading its outer defaults defeats nearest-provider reset semantics.',
    },
  },
  createOnce(context) {
    function importedCall(call: ESTree.CallExpression): string | undefined {
      const callee = call.callee;
      const identifier = callee.type === 'MemberExpression' ? callee.object : callee;
      if (identifier.type !== 'Identifier') {
        return;
      }
      for (
        let scope: ReturnType<typeof context.sourceCode.getScope> | null = context.sourceCode.getScope(identifier);
        scope;
        scope = scope.upper
      ) {
        const variable = scope.set.get(identifier.name);
        if (!variable) {
          continue;
        }
        for (const definition of variable.defs) {
          if (
            definition.type !== 'ImportBinding' ||
            definition.parent?.type !== 'ImportDeclaration' ||
            definition.parent.importKind === 'type' ||
            (definition.node.type === 'ImportSpecifier' && definition.node.importKind === 'type')
          ) {
            continue;
          }
          const source = definition.parent.source.value;
          if (
            callee.type === 'MemberExpression' &&
            source === 'react' &&
            (definition.node.type !== 'ImportSpecifier' ||
              (definition.node.imported.type === 'Identifier'
                ? definition.node.imported.name
                : definition.node.imported.value) === 'default')
          ) {
            return propertyName(callee.property, callee.computed);
          }
          if (callee.type === 'Identifier' && definition.node.type === 'ImportSpecifier') {
            const imported = definition.node.imported;
            const name = imported.type === 'Identifier' ? imported.name : imported.value;
            if (
              source === 'react' ||
              (name === 'useContextProps' &&
                source.startsWith('.') &&
                /\/src\/primitives\/utils(?:\/context|\/index)?(?:\.tsx?)?$/.test(
                  path.resolve(path.dirname(context.filename), source).replaceAll('\\', '/'),
                ))
            ) {
              return name;
            }
          }
        }
        return;
      }
    }

    function checkReferences(declaration: ESTree.Node) {
      for (const variable of context.sourceCode.getDeclaredVariables(declaration)) {
        const providers = variable.references.filter(reference =>
          isProvider(reference.identifier, context.sourceCode, context.filename),
        );
        for (const reference of variable.references) {
          const call = reference.identifier.parent;
          if (call.type !== 'CallExpression') {
            continue;
          }
          const name = importedCall(call);
          if (
            (name !== 'useContext' && name !== 'useContextProps') ||
            call.arguments[name === 'useContext' ? 0 : 1] !== reference.identifier
          ) {
            continue;
          }
          if (providers.some(provider => owner(provider.identifier) === owner(call))) {
            context.report({ node: call, messageId: 'ownDefaults' });
          } else if (name === 'useContext') {
            context.report({ node: call, messageId: 'useContextProps' });
          }
        }
      }
    }

    return {
      ImportDeclaration(node) {
        if (node.importKind === 'type' || !node.source.value.startsWith('.')) {
          return;
        }
        const source = path.resolve(path.dirname(context.filename), node.source.value).replaceAll('\\', '/');
        for (const specifier of node.specifiers) {
          if (specifier.type !== 'ImportSpecifier' || specifier.importKind === 'type') {
            continue;
          }
          const name = specifier.imported.type === 'Identifier' ? specifier.imported.name : specifier.imported.value;
          const component = DEFAULT_CONTEXTS[name];
          if (component && source.includes(`/src/components/${component}/`)) {
            checkReferences(specifier);
          } else if (component && source.endsWith(`/src/components/${component}`)) {
            checkReferences(specifier);
          }
        }
      },
      VariableDeclarator(node) {
        if (
          node.id.type !== 'Identifier' ||
          node.id.name.startsWith('Internal') ||
          node.init?.type !== 'CallExpression' ||
          importedCall(node.init) !== 'createContext'
        ) {
          return;
        }
        const type = node.init.typeArguments?.params[0];
        if (
          type?.type === 'TSUnionType' &&
          type.types.some(member => member.type === 'TSNullKeyword') &&
          type.types.some(
            member =>
              member.type === 'TSTypeReference' &&
              member.typeName.type === 'Identifier' &&
              member.typeName.name === 'Partial' &&
              member.typeArguments?.params[0]?.type === 'TSTypeReference' &&
              member.typeArguments.params[0].typeName.type === 'Identifier' &&
              /Props$/.test(member.typeArguments.params[0].typeName.name),
          )
        ) {
          checkReferences(node);
        }
      },
    };
  },
});

function owner(node: ESTree.Node): ESTree.Node | undefined {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (
      parent.type === 'FunctionDeclaration' ||
      parent.type === 'FunctionExpression' ||
      parent.type === 'ArrowFunctionExpression'
    ) {
      return parent;
    }
  }
  return undefined;
}

function isProvider(node: ESTree.Node, sourceCode: SourceCode, filename: string): boolean {
  const parent = node.parent;
  if (parent?.type === 'JSXMemberExpression') {
    if (parent.object !== node || parent.property.name !== 'Provider' || parent.parent.type !== 'JSXOpeningElement') {
      return false;
    }
    const value = parent.parent.attributes.find(
      attribute => attribute.type === 'JSXAttribute' && attribute.name.name === 'value',
    );
    return !(
      value?.type === 'JSXAttribute' &&
      value.value?.type === 'JSXExpressionContainer' &&
      value.value.expression.type === 'Literal' &&
      value.value.expression.value === null
    );
  }
  if (
    parent?.type !== 'ArrayExpression' ||
    parent.elements[0] !== node ||
    (parent.elements[1]?.type === 'Literal' && parent.elements[1].value === null)
  ) {
    return false;
  }
  const values = parent.parent;
  const container = values?.parent;
  if (
    values?.type !== 'ArrayExpression' ||
    container?.type !== 'JSXExpressionContainer' ||
    container.parent.type !== 'JSXAttribute' ||
    container.parent.name.name !== 'values'
  ) {
    return false;
  }
  const opening = container.parent.parent;
  if (opening.type !== 'JSXOpeningElement' || opening.name.type !== 'JSXIdentifier') {
    return false;
  }
  for (let scope: Scope | null = sourceCode.getScope(opening); scope; scope = scope.upper) {
    const variable = scope.set.get(opening.name.name);
    if (!variable) {
      continue;
    }
    const definition = variable.defs[0];
    if (
      definition?.node.type !== 'ImportSpecifier' ||
      definition.node.importKind === 'type' ||
      definition.parent?.type !== 'ImportDeclaration' ||
      definition.parent.importKind === 'type'
    ) {
      return false;
    }
    const imported = definition.node.imported;
    const source = definition.parent.source.value;
    return (
      (imported.type === 'Identifier' ? imported.name : imported.value) === 'Provider' &&
      source.startsWith('.') &&
      /\/src\/primitives\/utils(?:\/context|\/index)?(?:\.tsx?)?$/.test(
        path.resolve(path.dirname(filename), source).replaceAll('\\', '/'),
      )
    );
  }
  return false;
}
