import { defineRule } from '@oxlint/plugins';

const INTERNAL_CONTEXT = /^Internal\w*Context$/;

export const noInternalContextExport = defineRule({
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      keepPrivate: 'An Internal*Context passes values from a root to its parts. Keep it out of public exports.',
    },
  },
  createOnce(context) {
    return {
      ExportSpecifier(node) {
        const names = [node.local, node.exported].map(name => (name.type === 'Identifier' ? name.name : name.value));
        if (names.some(name => INTERNAL_CONTEXT.test(name))) {
          context.report({ node, messageId: 'keepPrivate' });
        }
      },
    };
  },
});
