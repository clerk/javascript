import { defineRule } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';

export const stylexCreateFile = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      stylesFile: 'Move stylex.create calls to a colocated *.styles.ts file.',
    },
  },
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        if (
          context.filename.endsWith('.styles.ts') ||
          node.source.value !== '@stylexjs/stylex' ||
          node.importKind === 'type'
        ) {
          return;
        }
        for (const variable of context.sourceCode.getDeclaredVariables(node)) {
          const specifier = variable.defs[0]?.node;
          if (!specifier) {
            continue;
          }
          const namedCreate =
            specifier.type === 'ImportSpecifier' &&
            specifier.importKind !== 'type' &&
            propertyName(specifier.imported, false) === 'create';
          const namespace =
            specifier.type === 'ImportNamespaceSpecifier' ||
            specifier.type === 'ImportDefaultSpecifier' ||
            (specifier.type === 'ImportSpecifier' &&
              specifier.importKind !== 'type' &&
              propertyName(specifier.imported, false) === 'default');
          for (const reference of variable.references) {
            const identifier = reference.identifier;
            const usage = identifier.parent;
            const callee =
              namespace &&
              usage.type === 'MemberExpression' &&
              usage.object === identifier &&
              propertyName(usage.property, usage.computed) === 'create'
                ? usage
                : namedCreate
                  ? identifier
                  : undefined;
            if (callee?.parent.type === 'CallExpression' && callee.parent.callee === callee) {
              context.report({ node: callee.parent, messageId: 'stylesFile' });
            }
          }
        }
      },
    };
  },
});
