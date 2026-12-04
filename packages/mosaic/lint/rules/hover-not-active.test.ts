import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });

ruleTester.run('hover-not-active', plugin.rules['hover-not-active'], {
  valid: [
    `
      export const styles = {
        base: {
          backgroundColor: {
            default: 'transparent',
            ':active:not(:disabled)': 'red',
            '@media (hover: hover)': {
              default: null,
              ':hover:not(:active, :disabled)': 'blue',
            },
          },
        },
      };
    `,
    `
      export const styles = {
        base: {
          transitionDuration: {
            default: '150ms',
            ':not([data-disabled]):active': '0s',
            '@media (hover: hover)': {
              default: null,
              ':not([data-disabled]):hover': '0s',
            },
          },
        },
      };
    `,
  ],
  invalid: [
    {
      code: `
        export const styles = {
          base: {
            backgroundColor: {
              default: 'transparent',
              ':active:not(:disabled)': 'red',
              '@media (hover: hover)': {
                default: null,
                ':hover:not(:disabled)': 'blue',
              },
            },
          },
        };
      `,
      errors: [{ messageId: 'excludeActive' }],
    },
  ],
});
