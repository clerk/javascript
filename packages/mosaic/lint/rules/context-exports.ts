import { defineRule } from '@oxlint/plugins';

const CONTEXT = /Context$/;
const INTERNAL_CONTEXT = /^Internal\w*Context$/;

export const contextExports = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      keepPrivate: 'An Internal*Context passes values from a root to its parts. Keep it out of public exports.',
      keepName: 'Export a context under its own <Name>Context name, never renamed or as a namespace member.',
    },
  },
  createOnce(context) {
    return {
      ExportSpecifier(node) {
        const [local, exported] = [node.local, node.exported].map(name =>
          name.type === 'Identifier' ? name.name : name.value,
        );
        if (INTERNAL_CONTEXT.test(local) || INTERNAL_CONTEXT.test(exported)) {
          context.report({ node, messageId: 'keepPrivate' });
        } else if (CONTEXT.test(local) && local !== exported) {
          context.report({ node, messageId: 'keepName' });
        }
      },
    };
  },
});
