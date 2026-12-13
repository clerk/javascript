import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const styles = (properties: string) =>
  `import * as stylex from '@stylexjs/stylex'; stylex.create({ root: { ${properties} } });`;

ruleTester.run('hover-active-precedence', plugin.rules['hover-active-precedence'], {
  valid: [
    styles(
      `transitionDuration: { ':active': durationVars["--cl-duration-instant"], '@media (hover: hover)': { ':hover': durationVars['--cl-duration-instant'] } }`,
    ),
    styles(`transitionDuration: { ':active': "0s", '@media (hover: hover)': { ':hover': '0s' } }`),
    styles(`color: { ':active': 'red', '@media (hover: hover)': { ':not(:active)': { ':hover': 'blue' } } }`),
    styles(
      `color: { ':where([data-pressed])': 'red', '@media (hover: hover)': { ':hover:not([data-pressed])': 'blue' } }`,
    ),
    styles(`color: { ':active': 'red', '@media (hover: hover)': { ':hover:not(:active)': 'blue' } }`),
    styles(`color: { ':active': 'red', '@media (hover: hover)': { ':hover:not(:disabled, :active)': 'blue' } }`),
    styles(
      `transitionDuration: { ':active': durationVars['--cl-duration-instant'], '@media (hover: hover)': { ':hover': durationVars[ '--cl-duration-instant' ] } }`,
    ),
    styles(`color: { ':active': 'red' }, backgroundColor: { '@media (hover: hover)': { ':hover': 'blue' } }`),
    styles(`color: { ':active': 'red', ':hover': 'blue' }`),
    styles(`color: { '@media (hover: hover)': { ':active': 'red', ':hover': 'blue' } }`),
    styles(`color: { ':not(:active)': 'red', '@media (hover: hover)': { ':hover': 'blue' } }`),
    styles(`color: { ':active': null, '@media (hover: hover)': { ':hover': 'blue' } }`),
    styles(
      `color: { [stylex.when.ancestor(':active', marker)]: 'red', '@media (hover: hover)': { ':hover': 'blue' } }`,
    ),
    styles(`color: { ':active': 'red', '@media (hover: hover)': { [hoverSelector]: 'blue' } }`),
    styles(`color: { ':has(:active)': 'red', '@media (hover: hover)': { ':hover': 'blue' } }`),
    styles(`color: { '@media (width < 600px)': { ':active': 'red' }, '@media (hover: hover)': { ':hover': 'blue' } }`),
    `const object = { color: { ':active': 'red', '@media (hover: hover)': { ':hover': 'blue' } } };`,
  ],
  invalid: [
    {
      code: styles(
        `color: { ':active': 'red', '@media (hover: hover)': { ':not([data-disabled])': { ':hover': 'blue' } } }`,
      ),
      errors: [{ messageId: 'excludePressed' }],
    },
    {
      code: styles(`color: { ':active': 'red', '@media (hover: hover)': { ':hover:not([data-disabled])': 'blue' } }`),
      errors: [{ messageId: 'excludePressed', data: { state: ':active' } }],
    },
    {
      code: styles(
        `color: { ':active': 'red', '@media (hover: hover)': { '@supports (color: red)': { ':hover': 'blue' } } }`,
      ),
      errors: [{ messageId: 'excludePressed' }],
    },
    {
      code: styles(`color: { ':active': { default: 'red' }, ':hover': { '@media (hover: hover)': 'blue' } }`),
      errors: [{ messageId: 'excludePressed' }],
    },
    {
      code: styles(`color: { [':active']: 'red', ['@media (hover: hover)']: { [':hover']: 'blue' } }`),
      errors: [{ messageId: 'excludePressed' }],
    },
    {
      code: styles(
        `color: { ':where([data-open])': 'red', '@media (hover: hover)': { ':hover:not(:active)': 'blue' } }`,
      ),
      errors: [{ messageId: 'excludePressed', data: { state: '[data-open]' } }],
    },
    {
      code: styles(`color: { ':where([data-pressed])': 'red', '@media (hover: hover)': { ':hover': 'blue' } }`),
      errors: [{ messageId: 'excludePressed', data: { state: '[data-pressed]' } }],
    },
    {
      code: styles(`transitionDuration: { ':active': '0s', '@media (hover: hover)': { ':hover': '1s' } }`),
      errors: [{ messageId: 'excludePressed' }],
    },
  ],
});
