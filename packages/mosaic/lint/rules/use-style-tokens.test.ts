import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const styles = (body: string) =>
  `import * as sx from '@stylexjs/stylex'; export const styles = sx.create({ root: { ${body} } });`;

const sharedSpreads = Array.from(
  { length: 25 },
  (_, index) => `const p${index + 1} = { ...p${index}, ...p${index} };`,
).join('\n');

ruleTester.run('use-style-tokens', plugin.rules['use-style-tokens'], {
  valid: [
    styles(`transitionDuration: '0s, 0ms'`),
    styles(`transitionDelay: '0s, 0s'`),
    styles(`transitionTimingFunction: 'linear, linear'`),
    styles(`color: 'yes' && colors['--cl-color-brand']`),
    `import * as sx from '@stylexjs/stylex'; const enabled = 'yes'; sx.create({ root: { color: enabled && colors.brand } });`,
    styles(`borderRadius: '50% 25%'`),
    styles(`borderRadius: '50% 25% / 10% 0'`),
    styles(`borderStartStartRadius: '50% 25%'`),
    styles(`padding: '0 0', margin: '0 auto', paddingInline: '0 1em', gap: '0 10%'`),
    `import * as sx from '@stylexjs/stylex'; const p0 = { gap: 0 }; ${sharedSpreads} sx.create({ root: p25 });`,
    `import * as sx from '@stylexjs/stylex'; const a = { ...b }; const b = { ...a }; sx.create({ root: a });`,
    `import * as sx from '@stylexjs/stylex'; const { gap } = { gap: 'var(--cl-spacing)', label: 'unrelated' }; export const s = sx.create({ root: { gap } });`,
    `import * as sx from '@stylexjs/stylex'; const { gap } = { gap: '12px' }; export const s = sx.create({ root: { gap } });`,
    `import { default as sx } from '@stylexjs/stylex'; function demo(sx) { return sx.create({ root: { color: 'red' } }); }`,
    `import { default as sx } from 'another-library'; sx.create({ root: { color: 'red' } });`,
    `import { type create } from '@stylexjs/stylex'; type Factory = typeof create;`,
    styles(`color: colors['--cl-color-brand'], padding: space['2'], borderRadius: radius['--cl-radius-md']`),
    styles(`color: 'currentColor', backgroundColor: 'transparent', outlineColor: 'CanvasText', fill: 'none'`),
    styles(`margin: 'auto', padding: 0, gap: '0.0px', borderRadius: '50%', fontSize: '100%', lineHeight: 1`),
    styles(`width: '37px', height: '80vh', inset: '-2px', borderWidth: '1px', opacity: 0.5, zIndex: 10`),
    styles(`padding: 'calc(100% - 2px)', borderRadius: 'max(0px, calc(var(--_cl-radius) - 1px))'`),
    styles(
      `marginInlineStart: '0.25em', paddingInlineEnd: '1.25em', borderColor: 'color-mix(in oklab, currentColor 20%, transparent)'`,
    ),
    styles(`color: 'color-mix(in oklab, var(--cl-color-brand) 20%, transparent)'`),
    styles('gap: `calc(${space["2"]} * 2)`'),
    styles(
      `fontFamily: 'inherit', fontWeight: 'inherit', boxShadow: 'none', transitionDuration: '0s', transitionTimingFunction: 'linear'`,
    ),
    `import * as sx from '@stylexjs/stylex'; export const s = sx.create({ color: { color: 'inherit' }, size: (size: number) => ({ padding: size }) });`,
    `const data = { color: 'red', padding: '8px' }; other.create(data);`,
    `import * as sx from '@stylexjs/stylex'; export const s = sx.defineVars({ color: 'red' });`,
    `import * as sx from '@stylexjs/stylex'; function demo(sx) { return sx.create({ root: { color: 'red' } }); }`,
    `import { create } from 'another-library'; create({ root: { color: 'red' } });`,
    `import * as sx from '@stylexjs/stylex'; const size = '12px'; export const s = sx.create({ root: (size: string) => ({ padding: size }) });`,
    styles(`'--_cl-runtime-width': '13px', animationDuration: '600ms', animationTimingFunction: 'step-end'`),
  ],
  invalid: [
    {
      code: `import * as sx from '@stylexjs/stylex'; const p0 = { gap: '12px' }; ${sharedSpreads} sx.create({ root: p25 });`,
      errors: [{ messageId: 'token' }],
    },
    {
      code: `import * as sx from '@stylexjs/stylex'; const p0 = { root: { gap: '12px' } }; ${sharedSpreads} sx.create(p25);`,
      errors: [{ messageId: 'token' }],
    },
    {
      code: `import * as sx from '@stylexjs/stylex'; const size = '50%'; sx.create({ root: { padding: size, color: size } });`,
      errors: [{ messageId: 'token' }],
    },
    {
      code: `import * as sx from '@stylexjs/stylex'; const shared = { color: 'red' }; sx.create(shared); sx.create({ root: shared });`,
      errors: [{ messageId: 'token' }],
    },
    {
      code: `import * as sx from '@stylexjs/stylex'; const a = { ...b, gap: '12px' }; const b = { ...a, color: 'red' }; sx.create({ root: a });`,
      errors: [{ messageId: 'token' }, { messageId: 'token' }],
    },
    {
      code: `import { default as sx } from '@stylexjs/stylex'; export const s = sx.create({ root: { color: 'red' } });`,
      errors: [{ messageId: 'token' }],
    },
    {
      code: `import { default as sx } from '@stylexjs/stylex'; export const s = sx.keyframes({ from: { color: 'red' } });`,
      errors: [{ messageId: 'token' }],
    },
    {
      code: `import * as sx from '@stylexjs/stylex'; const atoms = { root: { padding: '12px' } }; export const s = sx.create({ ...atoms });`,
      errors: [{ messageId: 'token' }],
    },
    {
      code: `import * as sx from '@stylexjs/stylex'; export const s = sx.create({ root: (width: number) => { return { width, color: 'red' }; } });`,
      errors: [{ messageId: 'token' }],
    },
    {
      code: `import * as sx from '@stylexjs/stylex'; const red = 'red'; export const s = sx.create({ a: { color: red }, b: { color: red } });`,
      errors: [{ messageId: 'token' }],
    },
    ...[
      `color: '#fff'`,
      `color: 'red' || colors.brand`,
      `color: 'red' ?? colors.brand`,
      `color: 'yes' && 'red'`,
      `padding: '0 12px'`,
      `margin: '12px auto'`,
      `gap: '0 0.5rem'`,
      `backgroundColor: 'red'`,
      `borderInlineStartColor: 'rgb(0 0 0)'`,
      `borderRadius: '6px'`,
      `borderRadius: '50% 6px'`,
      `borderRadius: '50% / 6px'`,
      `borderStartStartRadius: 6`,
      `paddingInline: '8px'`,
      `marginTop: -4`,
      `gap: '0.5rem'`,
      `fontSize: '14px'`,
      `fontWeight: 500`,
      `fontFamily: 'Arial'`,
      `lineHeight: 1.5`,
      `boxShadow: '0 1px 2px black'`,
      `transitionDuration: '150ms'`,
      `transitionDuration: '0s, 150ms'`,
      `transitionDelay: '100ms, 0s'`,
      `transitionTimingFunction: 'linear, ease-out'`,
      `transitionTimingFunction: 'linear, cubic-bezier(0, 0, 1, 1)'`,
      `transitionTimingFunction: 'ease-out'`,
      `color: 'color-mix(in oklab, red 20%, transparent)'`,
      'padding: `12px`',
      `padding: { default: 0, '@media (width > 400px)': { default: null, ':hover': '12px' } }`,
      `color: enabled ? 'red' : colors['--cl-color-brand']`,
      `color: enabled && 'red'`,
      `'::before': { color: 'red' }`,
    ].map(body => ({ code: styles(body), errors: [{ messageId: 'token' }] })),
    {
      code: `import { create as make } from '@stylexjs/stylex'; const gap = '12px'; const base = { gap }; export const s = make({ root: { ...base } });`,
      errors: [{ messageId: 'token' }],
    },
    {
      code: `import sx from '@stylexjs/stylex'; export const s = sx['create']({ root: { color: 'red' } satisfies object });`,
      errors: [{ messageId: 'token' }],
    },
    {
      code: `import { keyframes } from '@stylexjs/stylex'; export const s = keyframes({ from: { color: 'red' }, to: { color: 'blue' } });`,
      errors: [{ messageId: 'token' }, { messageId: 'token' }],
    },
  ],
});
