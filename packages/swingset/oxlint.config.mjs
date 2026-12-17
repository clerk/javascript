import { defineConfig } from 'oxlint';

import rootConfig from '../../oxlint.config.mjs';

const [restrictedSeverity, restrictedImports] = rootConfig.rules['no-restricted-imports'];

export default defineConfig({
  ...rootConfig,
  overrides: [
    ...rootConfig.overrides,
    {
      files: ['src/**/*'],
      rules: {
        'turbo/no-undeclared-env-vars': ['error', { allowList: ['SWINGSET_DASHBOARD_URL'] }],
        'no-restricted-imports': [
          restrictedSeverity,
          {
            ...restrictedImports,
            patterns: [
              ...restrictedImports.patterns,
              {
                group: ['@clerk/mosaic/routing/*'],
                message: 'Import routing from @clerk/mosaic/routing. Everything else in the folder is internal.',
              },
            ],
          },
        ],
      },
    },
  ],
});
