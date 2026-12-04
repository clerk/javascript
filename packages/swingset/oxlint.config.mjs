import { defineConfig } from 'oxlint';

import rootConfig from '../../oxlint.config.mjs';

export default defineConfig({
  ...rootConfig,
  overrides: [
    ...rootConfig.overrides,
    {
      files: ['src/**/*'],
      rules: {
        'turbo/no-undeclared-env-vars': ['error', { allowList: ['SWINGSET_DASHBOARD_URL'] }],
      },
    },
    {
      files: ['src/lib/registry.ts'],
      rules: {
        'eslint-compat/no-restricted-syntax': [
          'error',
          {
            selector: 'ImportNamespaceSpecifier',
            message:
              'Use explicit named imports instead of `import *` in registry.ts so stories stay statically checkable.',
          },
        ],
      },
    },
    {
      files: ['src/stories/**/*.stories.tsx'],
      rules: {
        'eslint-compat/no-restricted-syntax': [
          'error',
          {
            selector: 'ImportDeclaration[source.value=/^@clerk\\/mosaic/] > ImportNamespaceSpecifier',
            message: 'Use named imports from `@clerk/mosaic/*` instead of `import *` in stories.',
          },
        ],
      },
    },
    {
      files: ['src/app/(clerk)/live/**/page.tsx'],
      rules: {
        'eslint-compat/no-restricted-syntax': [
          'error',
          {
            selector: "JSXOpeningElement[name.name='h1']",
            message: 'Use `LivePageHeader` instead of a bare `<h1>` on live sandbox pages.',
          },
        ],
      },
    },
  ],
});
