import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const helper = 'import { Provider } from "../primitives/utils/context";';
const filename = '/mosaic/src/components/example.tsx';

ruleTester.run('stable-context-values', plugin.rules['stable-context-values'], {
  valid: [
    {
      filename,
      code: `${helper} const pair = [ThemeContext, {}]; const pairs = [pair]; function Root() { const pair = [ThemeContext, {}]; return <Provider values={pairs} />; }`,
    },
    {
      filename,
      code: `${helper} function Root() { const pairs = other; const other = pairs; return <Provider values={pairs} />; }`,
    },
    'function Root(props) { const { count } = props; return <CountContext.Provider value={count} />; }',
    'function Root(props) { const { count } = { count: 2 }; return <CountContext.Provider value={count} />; }',

    {
      filename,
      code: `${helper} const pairs = [[ThemeContext, {}]]; function Root() { return <Provider values={pairs} />; }`,
    },
    'function save() {} function Root() { return <ActionContext.Provider value={save} />; }',

    'function Root({ value }) { return <ThemeContext.Provider value={value} />; }',
    'const defaults = { size: "sm" }; function Root() { return <ThemeContext.Provider value={defaults} />; }',
    'const defaults = { compact: {} }; function Root({ size }) { return <ThemeContext.Provider value={defaults[size]} />; }',
    'function Root({ size }) { const value = React.useMemo(() => ({ size }), [size]); return <ThemeContext.Provider value={value} />; }',
    'function Root({ save }) { const value = useCallback(() => save(), [save]); return <ActionContext.Provider value={value} />; }',
    'function Root() { return <ThemeContext.Provider value={null} />; }',
    'function Root() { return <ThemeContext.Provider value="dark" />; }',
    'function Root() { return <Widget value={{ size: "sm" }} />; }',
    'function Root() { const value = getValue(); return <ThemeContext.Provider value={value} />; }',
    'function Root() { const value = useRef({}); return <ThemeContext.Provider value={value.current} />; }',
    'function Root() { const a = b; const b = a; return <ThemeContext.Provider value={a} />; }',
    {
      filename,
      code: `${helper} function Root({ value }) { return <Provider values={[[ThemeContext, value], [OtherContext, null]]} />; }`,
    },
    {
      filename,
      code: `${helper} const value = {}; function Root() { const pairs = [[ThemeContext, value]]; return <Provider values={pairs} />; }`,
    },
    {
      filename,
      code: 'import { Provider } from "other-library"; function Root() { return <Provider values={[[ThemeContext, {}]]} />; }',
    },
    { filename, code: `${helper} function Root({ Provider }) { return <Provider values={[[ThemeContext, {}]]} />; }` },
    {
      filename,
      code: `${helper} function Root({ value }) { const pairs = useMemo(() => [[ThemeContext, value]], [value]); return <Provider values={pairs} />; }`,
    },
  ],
  invalid: [
    ...[
      '{}',
      '[]',
      '() => save()',
      'function () {}',
      'new Map()',
      'active ? {} : null',
      'value ?? {}',
      '({ size: "sm" } satisfies Defaults)',
      '({} as Defaults)',
    ].map(value => ({
      code: `function Root() { return <ThemeContext.Provider value={${value}} />; }`,
      errors: [{ messageId: 'stableValue' }],
    })),
    ...[
      'const value = {};',
      'const original = []; const value = original;',
      'function value() {}',
      'const value = () => {};',
      'const value = active ? {} : null;',
    ].map(declaration => ({
      code: `function Root() { ${declaration} return <ThemeContext.Provider value={value} />; }`,
      errors: [{ messageId: 'stableValue' }],
    })),
    {
      code: 'const value = {}; function Root() { const value = {}; return <ThemeContext.Provider value={value} />; }',
      errors: [{ messageId: 'stableValue' }],
    },
    {
      code: 'function Root() { return <Item render={() => <ThemeContext.Provider value={{ checked: true }} />} />; }',
      errors: [{ messageId: 'stableValue' }],
    },
    {
      filename,
      code: `${helper} function Root() { return <Provider values={[[ThemeContext, {}], [ActionContext, () => save()]]} />; }`,
      errors: [{ messageId: 'stableValue' }, { messageId: 'stableValue' }],
    },
    {
      filename,
      code: `${helper} function Root() { const value = {}; const pair = [ThemeContext, value] as const; const pairs = [pair]; return <Provider values={pairs} />; }`,
      errors: [{ messageId: 'stableValue' }],
    },
    {
      filename,
      code: 'import { Provider as Contexts } from "../primitives/utils/context"; function Root() { return <Contexts values={[[ThemeContext, {}]]} />; }',
      errors: [{ messageId: 'stableValue' }],
    },
  ],
});
