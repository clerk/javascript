import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const imports = `import * as stylex from '@stylexjs/stylex';
import { mergeStyleProps, themeProps } from '../../props';`;

const repeatedCopies = Array.from({ length: 26 }, (_, index) =>
  index === 0
    ? "const layer0 = { className: 'root' };"
    : `const layer${index} = { ...layer${index - 1}, ...layer${index - 1} };`,
).join('\n');

ruleTester.run('no-classname-clobber', plugin.rules['no-classname-clobber'], {
  valid: [
    `${repeatedCopies} <div {...layer25} {...layer24} />;`,
    `${imports} const original = stylex.props(styles.root); const copy = { ...original }; <div {...original} {...copy} />;`,
    `${imports} const original = stylex.props(styles.root); const copy = { ...original }; <div {...copy} className={copy.className} />;`,
    `${imports} const original = stylex.props(styles.root); const copy = { ...original }; <div {...copy} className={original.className} />;`,
    `${imports} const original = stylex.props(styles.root); const { className } = original; <div {...original} className={className} />;`,
    `${imports} const original = stylex.props(styles.root); const { className: inherited } = original; const alias = inherited; <div {...original} className={alias + ' extra'} />;`,
    `${imports} const original = stylex.props(styles.root); const copy = { ...original }; const { className } = copy; <div {...original} className={className} />;`,
    `${imports} const first = { ...second }; const second = { ...first }; <div {...first} {...second} />;`,

    `${imports} const props = stylex.props(styles.root); <div {...props} {...props} />;`,
    `${imports} <div {...stylex[method](styles.root)} className='box' />;`,
    `import { themeProps } from 'another-package'; <div {...themeProps('box')} className='box' />;`,

    `function Box(className) { return <div {...{ className }} className={className + ' extra'} />; }`,

    `${imports} const props = stylex.props(styles.root); <div {...props} {...mergeStyleProps(props, rest)} />;`,
    `${imports} import { mergeProps } from '../../primitives/utils'; const props = stylex.props(styles.root); <div {...props} {...mergeProps(props, rest)} />;`,

    `${imports} const props = stylex.props(styles.root); function Box(props) { return <div {...props} className='box' />; }`,
    `${imports} const props = stylex.props(styles.root); const { className, ...rest } = props; <div {...rest} className='box' />;`,
    `${imports} const props = stylex.props(styles.root); <div {...{ ...props, className: props.className + ' extra' }} />;`,
    `${imports} const { props: atoms } = other; <div {...atoms(styles.root)} className='box' />;`,
    `${imports} const { props: atoms } = atoms; <div {...atoms(styles.root)} className='box' />;`,
    `import { mergeProps } from '../../primitives/utils'; <div {...mergeProps({ className: 'base' }, { className: 'caller' })} />;`,

    `${imports} <div {...stylex.props(styles.root)} id='root' />;`,
    `${imports} <div {...mergeStyleProps(themeProps('box'), stylex.props(styles.root), rest)} />;`,
    `${imports} const props = mergeStyleProps(themeProps('box'), stylex.props(styles.root), rest); <div {...props} />;`,
    `${imports} <div {...unknown} {...stylex.props(styles.root)} />;`,
    `${imports} <div {...stylex.props(styles.root)} {...unknown} />;`,
    `${imports} <div {...stylex.props(styles.root)} {...{ id: 'root' }} />;`,
    `${imports} function Box(stylex) { return <div {...stylex.props(styles.root)} className='box' />; }`,
    `import stylex from 'other-library'; <div {...stylex.props(styles.root)} className='box' />;`,
    `function themeProps() { return {}; } <div {...themeProps()} className='box' />;`,
    `${imports} const props = stylex.props(styles.root); <div {...props} className={props.className + ' extra'} />;`,
    `${imports} const props = stylex.props(styles.root); <div {...props} className={\`extra \${props.className}\`} />;`,
    `${imports} let props = stylex.props(styles.root); props = {}; <div {...props} className='box' />;`,
    `${imports} const a = b; const b = a; <div {...a} className='box' />;`,
    `${imports} <div {...stylex.props(styles.root)} style={{ color: 'red' }} />;`,
    `${imports} <div {...{ className: 'box' }}><span {...stylex.props(styles.root)} /></div>;`,
  ],
  invalid: [
    `${repeatedCopies} <div {...layer25} className='replacement' />;`,
    `${imports} const original = stylex.props(styles.root); const copy = { className: 'replacement' }; <div {...original} {...copy} />;`,
    `${imports} const original = stylex.props(styles.root); const other = stylex.props(styles.other); const { className } = other; <div {...original} className={className} />;`,
    `${imports} const original = stylex.props(styles.root); const { className = 'fallback' } = other; <div {...original} className={className} />;`,
    `${imports} const original = stylex.props(styles.root); let { className } = original; className = 'replacement'; <div {...original} className={className} />;`,

    `<div {...{ className: 'base', className: 'caller' }} />;`,

    `${imports} const sx = stylex; const props = sx.props(styles.root) satisfies Props; <div {...props} className='box' />;`,

    `${imports} const cyclic = cyclic + ' extra'; <div {...stylex.props(styles.root)} className={cyclic} />;`,

    `${imports} import { mergeProps } from '../../primitives/utils'; <div {...mergeProps(stylex.props(styles.root), rest)} className='box' />;`,
    `${imports} const props = stylex.props(styles.root); <div {...props} {...mergeStyleProps(themeProps('box'), rest)} />;`,

    `${imports} const props = stylex.props(styles.root); function Box(stylex) { return <div {...props} className='box' />; }`,
    `${imports} const { props: atoms } = stylex; <div {...atoms(styles.root)} className='box' />;`,
    `${imports} <div {...mergeStyleProps({ ...stylex.props(styles.root), className: 'box' }, rest)} />;`,
    `${imports} const props = { ...stylex.props(styles.root), className: 'box' }; <div {...props} />;`,
    `${imports} <div {...{ ['className']: callerClass }} {...stylex.props(styles.root)} />;`,

    `${imports} <div {...stylex.props(styles.root)} className='box' />;`,
    `${imports} <div className='box' {...stylex.props(styles.root)} />;`,
    `${imports} <div {...stylex.props(styles.root)} {...stylex.props(styles.active)} />;`,
    `${imports} <div {...themeProps('box')} {...stylex.props(styles.root)} />;`,
    `${imports} const props = stylex.props(styles.root); const alias = props; <div {...alias} className='box' />;`,
    `import sx from '@stylexjs/stylex'; <div {...sx['props'](styles.root)} className='box' />;`,
    `import { props as atoms } from '@stylexjs/stylex'; <div {...atoms(styles.root)} className='box' />;`,
    `${imports} const atoms = stylex.props; <div {...atoms(styles.root)} className='box' />;`,
    `${imports} <div {...stylex.props(styles.root)} {...unknown} className='box' />;`,
    `${imports} <div {...stylex.props(styles.root)} {...{ className: callerClass }} />;`,
    `${imports} <div {...{ className: callerClass }} {...stylex.props(styles.root)} />;`,
    `${imports} <div {...{ ...stylex.props(styles.root), className: 'box' }} />;`,
    `${imports} <div {...mergeStyleProps(themeProps('box'), stylex.props(styles.root), rest)} className='box' />;`,
    `${imports} const props = (stylex.props(styles.root) as Props); <div {...props!} className='box' />;`,
    `${imports} const props = stylex.props(styles.root); <div {...props} className={other.className + ' extra'} />;`,
    `${imports} <div {...stylex.props(styles.root)} className={undefined} />;`,
    `import { themeProps as theme, mergeStyleProps as merge } from '../../props'; <div {...merge(theme('box'), rest)} className='box' />;`,
  ]
    .map(code => ({ code, errors: [{ messageId: 'mergeClasses' }] }))
    .concat([
      {
        code: `${imports} const original = stylex.props(styles.root); const copy = { ...original, className: 'replacement' }; <div {...original} {...copy} />;`,
        errors: [{ messageId: 'mergeClasses' }, { messageId: 'mergeClasses' }],
      },
    ]),
});
