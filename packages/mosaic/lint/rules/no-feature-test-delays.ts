import type { ESTree } from '@oxlint/plugins';
import { defineRule } from '@oxlint/plugins';

import { propertyName } from '../shared/property-name.ts';
import { unwrapExpression } from '../shared/unwrap-expression.ts';

export const noFeatureTestDelays = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      sleep: 'Wait for an observable outcome or control the pending request with holdRequests(), instead of sleeping.',
      timeout: 'Do not inflate feature-test timeouts. Control the request or clock that makes the test slow.',
    },
  },
  createOnce(context) {
    function importedFrom(node: ESTree.Node, sources: string[]): string | undefined {
      if (node.type !== 'Identifier') {
        return;
      }
      let scope: ReturnType<typeof context.sourceCode.getScope> | null = context.sourceCode.getScope(node);
      while (scope) {
        const variable = scope.set.get(node.name);
        if (variable) {
          for (const definition of variable.defs) {
            if (
              definition.type !== 'ImportBinding' ||
              definition.parent?.type !== 'ImportDeclaration' ||
              !sources.includes(String(definition.parent.source.value))
            ) {
              continue;
            }
            const specifier = definition.node;
            return specifier.type === 'ImportSpecifier' ? propertyName(specifier.imported, false) : '*';
          }
          return;
        }
        scope = scope.upper;
      }
    }

    function timeoutLimit(callee: ESTree.Node): number | undefined {
      if (
        callee.type === 'CallExpression' &&
        callee.callee.type === 'MemberExpression' &&
        propertyName(callee.callee.property, callee.callee.computed) === 'each'
      ) {
        return timeoutLimit(callee.callee.object);
      }
      if (callee.type === 'Identifier') {
        const testing = importedFrom(callee, ['@testing-library/react', '@testing-library/dom']);
        if (testing === 'waitFor' || testing?.startsWith('findBy') || testing?.startsWith('findAllBy')) {
          return 3000;
        }
        const vitest = importedFrom(callee, ['vitest']);
        if (vitest === 'it' || vitest === 'test') {
          return 5000;
        }
      }
      if (callee.type !== 'MemberExpression') {
        return;
      }
      const name = propertyName(callee.property, callee.computed);
      if (name === 'skip' || name === 'only' || name === 'concurrent' || name === 'sequential') {
        return timeoutLimit(callee.object);
      }
      if (callee.object.type === 'Identifier') {
        if (importedFrom(callee.object, ['vitest']) === '*' && (name === 'it' || name === 'test')) {
          return 5000;
        }
        const testing = importedFrom(callee.object, ['@testing-library/react', '@testing-library/dom']);
        if (
          (testing === 'screen' || testing === '*') &&
          (name === 'waitFor' || name?.startsWith('findBy') || name?.startsWith('findAllBy'))
        ) {
          return 3000;
        }
      }
      if (
        callee.object.type === 'CallExpression' &&
        callee.object.callee.type === 'Identifier' &&
        importedFrom(callee.object.callee, ['@testing-library/react', '@testing-library/dom']) === 'within' &&
        (name?.startsWith('findBy') || name?.startsWith('findAllBy'))
      ) {
        return 3000;
      }
    }

    function isGlobal(node: ESTree.Node): boolean {
      if (node.type !== 'Identifier') {
        return false;
      }
      let scope: ReturnType<typeof context.sourceCode.getScope> | null = context.sourceCode.getScope(node);
      while (scope) {
        const variable = scope.set.get(node.name);
        if (variable) {
          return variable.defs.length === 0;
        }
        scope = scope.upper;
      }
      return true;
    }

    return {
      NewExpression(node) {
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'Promise' || !isGlobal(node.callee)) {
          return;
        }
        const executor = node.arguments[0];
        if (executor?.type !== 'ArrowFunctionExpression' && executor?.type !== 'FunctionExpression') {
          return;
        }
        const resolve = executor.params[0];
        if (resolve?.type !== 'Identifier') {
          return;
        }
        if (!executor.body) {
          return;
        }
        let body: ESTree.Node = executor.body;
        if (body.type === 'BlockStatement' && body.body.length === 1) {
          body = body.body[0];
        }
        if (body.type === 'ExpressionStatement') {
          body = body.expression;
        } else if (body.type === 'ReturnStatement' && body.argument) {
          body = body.argument;
        }
        if (body.type !== 'CallExpression') {
          return;
        }
        const callee = body.callee;
        const timer =
          (callee.type === 'Identifier' && callee.name === 'setTimeout' && isGlobal(callee)) ||
          (callee.type === 'MemberExpression' &&
            callee.object.type === 'Identifier' &&
            ['window', 'globalThis'].includes(callee.object.name) &&
            isGlobal(callee.object) &&
            propertyName(callee.property, callee.computed) === 'setTimeout');
        let callback: ESTree.Node | undefined = body.arguments[0];
        if (callback?.type === 'ArrowFunctionExpression' || callback?.type === 'FunctionExpression') {
          let result = callback.body;
          if (result?.type === 'BlockStatement' && result.body.length === 1) {
            const statement = result.body[0];
            result = statement.type === 'ExpressionStatement' ? statement.expression : null;
          }
          callback = result?.type === 'CallExpression' && result.arguments.length === 0 ? result.callee : undefined;
        }
        if (timer && callback?.type === 'Identifier' && callback.name === resolve.name) {
          context.report({ node, messageId: 'sleep' });
        }
      },
      CallExpression(node) {
        const limit = timeoutLimit(node.callee);
        if (limit === undefined) {
          return;
        }
        for (const argument of node.arguments.slice(1)) {
          const value = unwrapExpression(argument);
          if (limit === 5000 && value.type === 'Literal' && typeof value.value === 'number' && value.value > limit) {
            context.report({ node: argument, messageId: 'timeout' });
          }
          if (value.type !== 'ObjectExpression') {
            continue;
          }
          for (const property of value.properties) {
            if (property.type !== 'Property' || propertyName(property.key, property.computed) !== 'timeout') {
              continue;
            }
            const duration = unwrapExpression(property.value);
            if (duration.type === 'Literal' && typeof duration.value === 'number' && duration.value > limit) {
              context.report({ node: property, messageId: 'timeout' });
            }
          }
        }
      },
    };
  },
});
