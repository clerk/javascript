import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const stylex = "import * as stylex from '@stylexjs/stylex';";

ruleTester.run('xstyle-last', plugin.rules['xstyle-last'], {
  valid: [
    `import { type default as sx } from '@stylexjs/stylex'; function Part({ xstyle }) { return sx.props(xstyle, styles.base); }`,
    `${stylex} function Part({ xstyle }) { return stylex.props(xstyle, undefined, void 0); }`,
    `${stylex} function Part({ xstyle }) { return stylex.props([xstyle, undefined], void sideEffect()); }`,
    `${stylex} function Part(props) { props.xstyle = styles.base; return stylex.props(props.xstyle, styles.base); }`,
    `${stylex} function Part(props) { delete props.xstyle; return stylex.props(props.xstyle, styles.base); }`,
    `import { props as compose } from '@stylexjs/stylex'; function Part({ xstyle }) { return function inner(compose) { return compose(xstyle, styles.base); }; }`,
    `${stylex} function Part({ xstyle }) { const { props: compose } = unrelated; return compose(xstyle, styles.base); }`,
    `${stylex} function Part({ xstyle }) { return stylex.props(styles.base, ...xstyle); }`,

    `${stylex} function Part({ xstyle }) { return stylex.props(styles.base, xstyle); }`,
    `${stylex} function Part({ xstyle }) { return stylex.props([styles.base, [xstyle]], false, null); }`,
    `${stylex} const xstyle = styles.local; stylex.props(xstyle, styles.base);`,
    `${stylex} function Part({ xstyle }) { { const xstyle = styles.local; stylex.props(xstyle, styles.base); } }`,
    `${stylex} function Part({ xstyle }) { return function inner(xstyle) { return stylex.props(xstyle, styles.base); }; }`,
    `${stylex} function Part({ xstyle }) { return function inner(stylex) { return stylex.props(xstyle, styles.base); }; }`,
    `import stylex from 'another-library'; function Part({ xstyle }) { return stylex.props(xstyle, styles.base); }`,
    `${stylex} function Part() { const { xstyle } = getStyles(); return stylex.props(xstyle, styles.base); }`,
    `${stylex} function Part({ xstyle }) { xstyle = styles.local; return stylex.props(xstyle, styles.base); }`,
    `${stylex} function Part({ xstyle }) { let local = xstyle; local = styles.base; return stylex.props(local, styles.base); }`,
    `${stylex} function Part({ xstyle }) { const alias = transform(xstyle); return stylex.props(alias, styles.base); }`,
    `${stylex} function Part(props) { const { xstyle } = unrelated; return stylex.props(xstyle, styles.base); }`,
    `${stylex} function Part({ nested: { xstyle } }) { return stylex.props(xstyle, styles.base); }`,
    `${stylex} function Part(props) { return stylex.props(props[unknown], styles.base); }`,
    `${stylex} function Part({ xstyle }) { const atoms = [xstyle]; atoms.reverse(); return stylex.props(atoms, styles.base); }`,
    `${stylex} function Part({ xstyle }) { const a = b; const b = a; return stylex.props(a, styles.base); }`,
  ],
  invalid: [
    `import { default as sx } from '@stylexjs/stylex'; function Part({ xstyle }) { return sx.props(xstyle, styles.base); }`,
    `${stylex} function Part(props) { return stylex.props(props?.xstyle, styles.base); }`,
    `${stylex} function Part({ xstyle }, undefined) { return stylex.props(xstyle, undefined); }`,
    `${stylex} function Part({ xstyle }) { return stylex.props(...xstyle, styles.base); }`,
    `${stylex} function Part(props = {}) { return stylex.props(props.xstyle, styles.base); }`,
    `${stylex} function Part({ xstyle }) { return stylex.props(xstyle, styles[nextIndex++]); }`,

    `${stylex} function Part({ xstyle }) { return stylex.props(xstyle, styles.base); }`,
    `import sx from '@stylexjs/stylex'; function Part({ xstyle: custom }) { return sx.props(custom, styles.base); }`,
    `import { props as compose } from '@stylexjs/stylex'; function Part(props) { return compose(props.xstyle, styles.base); }`,
    `${stylex} const { props: compose } = stylex; function Part({ xstyle }) { return compose(xstyle, styles.base); }`,
    `${stylex} function Part(props) { const { xstyle: custom } = props; return stylex.props(custom, styles.base); }`,
    `${stylex} function Part(props) { const bag = props; const custom = bag.xstyle; return stylex.props(custom, styles.base); }`,
    `${stylex} function Part({ xstyle = [] } = {}) { return stylex.props(xstyle, styles.base); }`,
    `${stylex} const Part = React.forwardRef(({ xstyle }, ref) => stylex.props(xstyle, styles.base));`,
    `${stylex} function Part({ xstyle }) { return stylex.props([xstyle, [styles.base]]); }`,
    `${stylex} function Part({ xstyle }) { return stylex.props(...[xstyle, styles.base]); }`,
    `${stylex} function Part(props) { return stylex.props(props['xstyle'] as XStyle, styles.base); }`,
    `${stylex} function Part({ xstyle }) { return stylex.props(xstyle, computeStyle()); }`,
    `${stylex} function Part(props) { return stylex.props(props.xstyle, getStyles().base); }`,
    `${stylex} function Part({ xstyle }) { return stylex.props(xstyle, ...unknownStyles); }`,
    `${stylex} function Part({ xstyle }) { const compose = stylex.props; return compose(xstyle, styles.base); }`,
    `${stylex} function Part({ xstyle }) { return () => stylex.props(xstyle, styles.base); }`,
  ].map(code => ({ code, errors: [{ messageId: 'callerLast' }], output: null })),
});
