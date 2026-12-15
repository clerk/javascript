import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const imports = `import * as stylex from '@stylexjs/stylex';
import { mergeStyleProps, themeProps } from '../../props';`;

ruleTester.run('no-classname-clobber', plugin.rules['no-classname-clobber'], {
  valid: [
    `import { themeProps } from './props'; <div {...themeProps('box')} className='box' />;`,
    `import { mergeStyleProps } from './props'; <div {...mergeStyleProps({ className: 'box' })} className='box' />;`,
    `import { mergeProps } from '../../business/utils'; <div {...mergeProps({ className: 'box' })} className='box' />;`,
    `${imports} <div {...stylex.props(styles.root)} id='root' />;`,
    `${imports} <div {...mergeStyleProps(themeProps('box'), stylex.props(styles.root), rest)} />;`,
    `${imports} <div {...unknown} {...stylex.props(styles.root)} />;`,
    `${imports} <div {...stylex.props(styles.root)} {...unknown} />;`,
    `${imports} <div {...stylex.props(styles.root)} {...{ id: 'root' }} />;`,
    `${imports} function Box(stylex) { return <div {...stylex.props(styles.root)} className='box' />; }`,
    `import stylex from 'other-library'; <div {...stylex.props(styles.root)} className='box' />;`,
    `import { themeProps } from 'another-package'; <div {...themeProps('box')} className='box' />;`,
    `function themeProps() { return {}; } <div {...themeProps()} className='box' />;`,
    `${imports} <div {...stylex[method](styles.root)} className='box' />;`,
    `${imports} const saved = stylex.props(styles.root); <div {...saved} className='caller' />;`,
    `${imports} const atoms = stylex.props; <div {...atoms(styles.root)} className='caller' />;`,
    `${imports} const saved = stylex.props(styles.root); const copy = { ...saved }; const { className } = copy; <div {...saved} {...copy} className={className} />;`,
    `${imports} <div {...(active ? stylex.props(styles.root) : {})} className='caller' />;`,
    `${imports} <div {...stylex.props(styles.root)} style={{ color: 'red' }} />;`,
    `${imports} <div className='parent'><span {...stylex.props(styles.root)} /></div>;`,
    `import { mergeProps } from '../../primitives/utils'; <div {...mergeProps({ className: 'base' }, { className: 'caller' })} />;`,
    `${imports} <div {...mergeStyleProps({ id: 'root' }, rest)} className='caller' />;`,
  ].map(code => ({ code, filename: '/mosaic/src/components/example/example.tsx' })),
  invalid: [
    `${imports} <div {...stylex.props(styles.root)} className='box' />;`,
    `${imports} <div className='box' {...stylex.props(styles.root)} />;`,
    `${imports} <div {...stylex.props(styles.root)} {...stylex.props(styles.active)} />;`,
    `${imports} <div {...themeProps('box')} {...stylex.props(styles.root)} />;`,
    `${imports} <div {...stylex.props(styles.root)} {...unknown} className='box' />;`,
    `${imports} <div {...stylex.props(styles.root)} {...{ className: callerClass }} />;`,
    `${imports} <div {...{ ['className']: callerClass }} {...stylex.props(styles.root)} />;`,
    `${imports} <div {...mergeStyleProps(themeProps('box'), stylex.props(styles.root), rest)} className='box' />;`,
    `${imports} <div {...mergeStyleProps(mergeStyleProps(themeProps('box'), rest), extra)} className='box' />;`,
    `${imports} <div {...(stylex.props(styles.root) as Props)} className='box' />;`,
    `${imports} <div {...(stylex.props(styles.root) satisfies Props)} className='box' />;`,
    `${imports} <div {...stylex.props(styles.root)} className={undefined} />;`,
    `${imports} <div {...themeProps('box')} className={themeProps('box').className + ' extra'} />;`,
    `import sx from '@stylexjs/stylex'; <div {...sx['props'](styles.root)} className='box' />;`,
    `import { props as atoms } from '@stylexjs/stylex'; <div {...atoms(styles.root)} className='box' />;`,
    `import { themeProps as theme, mergeStyleProps as merge } from '../../props'; <div {...merge(theme('box'), rest)} className='box' />;`,
    `${imports} import { mergeProps } from '../../primitives/utils'; <div {...mergeProps(stylex.props(styles.root), rest)} className='box' />;`,
  ].map(code => ({
    code,
    filename: '/mosaic/src/components/example/example.tsx',
    errors: [{ messageId: 'mergeClasses' }],
  })),
});
