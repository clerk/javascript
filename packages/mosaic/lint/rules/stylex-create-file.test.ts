import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });

ruleTester.run('stylex-create-file', plugin.rules['stylex-create-file'], {
  valid: [
    {
      filename: '/src/button.styles.ts',
      code: "import * as sx from '@stylexjs/stylex'; sx.create({});",
    },
    {
      filename: 'C:\\src\\button.styles.ts',
      code: "import { create as css } from '@stylexjs/stylex'; css({});",
    },
    "import * as stylex from '@stylexjs/stylex'; stylex.props({});",
    "import * as stylex from './other'; stylex.create({});",
    "import { create } from './other'; create({});",
    'const stylex = { create: value => value }; stylex.create({});',
    "import * as sx from '@stylexjs/stylex'; function read(sx) { return sx.create({}); }",
    "import { create as css } from '@stylexjs/stylex'; function read(css) { return css({}); }",
    "import * as sx from '@stylexjs/stylex'; const create = 'props'; sx[create]({});",
    "import * as sx from '@stylexjs/stylex'; consume(sx.create);",
    "import { create } from '@stylexjs/stylex'; consume(create);",
    "import type { create } from '@stylexjs/stylex'; type Factory = typeof create;",
    "import { type create } from '@stylexjs/stylex'; type Factory = typeof create;",
  ],
  invalid: [
    ...['button.tsx', 'button.ts', 'button.js', 'button.jsx', 'button.stylex.ts', 'button.styles.tsx'].map(
      filename => ({
        filename: `/src/${filename}`,
        code: "import * as stylex from '@stylexjs/stylex'; stylex.create({});",
        errors: [{ messageId: 'stylesFile' }],
      }),
    ),
    ...[
      "import * as sx from '@stylexjs/stylex'; sx.create({});",
      "import sx from '@stylexjs/stylex'; sx.create({});",
      "import { default as sx } from '@stylexjs/stylex'; sx.create({});",
      "import { create } from '@stylexjs/stylex'; create({});",
      "import { create as css } from '@stylexjs/stylex'; css({});",
      "import * as sx from '@stylexjs/stylex'; sx['create']({});",
      "import * as sx from '@stylexjs/stylex'; function read(sx) { sx.create({}); } sx.create({});",
      "import { create } from '@stylexjs/stylex'; function read(create) { create({}); } create({});",
    ].map(code => ({ code, errors: [{ messageId: 'stylesFile' }] })),
  ],
});
