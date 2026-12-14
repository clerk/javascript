import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const style = (body: string) => `import * as stylex from '@stylexjs/stylex'; stylex.create({ control: { ${body} } });`;

ruleTester.run('shared-focus-ring', plugin.rules['shared-focus-ring'], {
  valid: [
    `import * as stylex from '@stylexjs/stylex'; stylex.create({ outline: { color: { ':focus-visible': 'solid' } } });`,
    `import { create } from '@stylexjs/stylex'; consume({ root: { outline: { ':focus-visible': '2px solid red' } } }, create);`,
    style("outline: { default: 'none', ':focus-visible': 'none' }"),
    style("outlineWidth: { default: 2, ':focus-visible': 0 }"),
    style("outline: { ':focus-visible': '0 solid transparent' }"),
    style("outline: { ':focus-visible': 'solid 0 red' }"),
    style("outline: { ':focus-visible': 'red solid 0px' }"),
    style("outline: { ':focus-visible': 'red none 2px' }"),
    style("outline: { ':focus-visible': null }"),
    style("outline: '1px solid red'"),
    style("outline: { ':hover': '2px solid red' }"),
    style("outline: { ':not(:focus-visible)': '2px solid red' }"),
    style(`outline: { ':where([data-label=":focus-visible"])': '2px solid red' }`),
    style("outlineColor: { ':focus-visible': 'red' }, outlineOffset: { ':focus-visible': -2 }"),
    style(
      "borderColor: { ':focus-visible': 'red' }, boxShadow: { ':focus-visible': shadow }, zIndex: { ':focus-visible': 2 }",
    ),
    style("outline: { '@media (forced-colors: active)': { default: null, ':focus-visible': '2px solid CanvasText' } }"),
    style("outline: { ':focus-visible': { default: null, '@media (forced-colors: active)': '2px solid CanvasText' } }"),
    style("outline: { ':focus-visible': unknownValue }"),
    `import * as stylex from '@stylexjs/stylex'; const reset = 'none'; stylex.create({ root: { outline: { ':focus-visible': reset } } });`,
    `import * as stylex from 'another-library'; stylex.create({ root: { outline: { ':focus-visible': '2px solid red' } } });`,
    `import * as stylex from '@stylexjs/stylex'; function sample(stylex) { return stylex.create({ root: { outline: { ':focus-visible': '2px solid red' } } }); }`,
    `import { create } from '@stylexjs/stylex'; function sample(create) { return create({ root: { outline: { ':focus-visible': '2px solid red' } } }); }`,
    `import * as stylex from '@stylexjs/stylex'; stylex.props(focusOutline.visible); button.focus();`,
  ],
  invalid: [
    ...[
      "outline: { default: null, ':focus-visible': '2px solid red' }",
      "outlineStyle: { ':focus': 'solid' }",
      "outlineWidth: { ':is(:focus-visible *)': focusVars['--cl-focus-outline-width'] }",
      "outline: { ':focus-visible': 'solid 2px red' }",
      "outline: { ':focus-visible': 'solid 2px rgb(0 0 0)' }",
      "outline: { ':focus-visible': 'solid 2px rgb(0 0 0 / 0)' }",
      "outlineWidth: { ':focus-within': '2px' }",
      "outlineWidth: { ':focus-visible': '0.5rem' }",
      "outline: { ':has(:focus-visible)': `2px solid ${colorVars['--cl-color-ring']}` }",
      "outline: { ':focus-visible:where([data-invalid])': '2px dashed red' }",
      "outline: { ':not([data-disabled]):focus-visible': '2px solid red' }",
      "outline: { '@media (min-width: 600px)': { ':focus-visible': '2px solid red' } }",
      "outline: { ':focus-visible': { default: '2px solid red', '@media (forced-colors: active)': '2px solid CanvasText' } }",
      "outline: { '@media (forced-colors: active), (min-width: 600px)': { ':focus-visible': '2px solid red' } }",
      "outlineWidth: { ':focus-visible': focusVars['--cl-focus-outline-width'] }",
    ].map(body => ({ code: style(body), errors: [{ messageId: 'sharedRing' }] })),
    {
      code: `import { create as makeStyles } from '@stylexjs/stylex'; makeStyles({ root: { outline: { ':focus-visible': '2px solid red' } } });`,
      errors: [{ messageId: 'sharedRing' }],
    },
    {
      code: `import sx from '@stylexjs/stylex'; const ring = '2px solid red'; const root = { outline: { ':focus-visible': ring } } as const; sx['create']({ root });`,
      errors: [{ messageId: 'sharedRing' }],
    },
    {
      code: style("outlineStyle: { ':focus-visible': 'solid' }, outlineWidth: { ':focus-visible': '2px' }"),
      errors: [{ messageId: 'sharedRing' }, { messageId: 'sharedRing' }],
    },
  ],
});
