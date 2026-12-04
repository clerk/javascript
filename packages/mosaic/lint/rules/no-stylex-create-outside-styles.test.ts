import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });

ruleTester.run('no-stylex-create-outside-styles', plugin.rules['no-stylex-create-outside-styles'], {
  valid: [
    `
      import * as stylex from '@stylexjs/stylex';
      import { styles } from './foo.styles';
      export const el = <div {...stylex.props(styles.root)} />;
    `,
  ],
  invalid: [
    {
      code: `
        import * as stylex from '@stylexjs/stylex';
        const styles = stylex.create({ root: { display: 'flex' } });
      `,
      errors: [{ messageId: 'moveToStylesFile' }],
    },
  ],
});
