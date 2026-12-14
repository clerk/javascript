import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const helper = 'import { Provider } from "../primitives/utils/context";';
const contexts = 'import { ThemeContext, ActionContext, CountContext } from "./contexts";';
const filename = '/mosaic/src/components/example.tsx';

ruleTester.run('stable-context-values', plugin.rules['stable-context-values'], {
  valid: [
    {
      filename,
      code: 'import type { Provider } from "../primitives/utils/context"; function Root() { return <Provider values={[[ThemeContext, {}]]} />; }',
    },
    {
      filename,
      code: 'import { type Provider } from "../primitives/utils/context"; function Root() { return <Provider values={[[ThemeContext, {}]]} />; }',
    },
    'import type { SettingsContext } from "./settings"; function Root() { return <SettingsContext.Provider value={{}} />; }',
    'import { type SettingsContext } from "./settings"; function Root() { return <SettingsContext.Provider value={{}} />; }',
    'import type React from "react"; const Settings = React.createContext(null); function Root() { return <Settings.Provider value={{}} />; }',

    'function Root() { const value = {}; return <ThemeContext.Provider value={value} />; }',
    'function Root() { let value = {}; value = stable; return <ThemeContext.Provider value={value} />; }',
    'function factory() { const value = {}; return function Root() { return <ThemeContext.Provider value={value} />; }; }',
    'function Root({ failed }) { const error = failed ? { message: "Failed" } : null; return <ThemeContext.Provider value={error && error.message} />; }',
    'function Root() { return <ThemeContext.Provider value={{} && "ready"} />; }',
    'function Root({ ThemeContext }) { return <ThemeContext.Provider value={{}} />; }',
    'const Widget = { Provider: Component }; function Root() { return <Widget.Provider value={{}} />; }',
    {
      filename,
      code: `${helper} function Root() { const pairs = [[ThemeContext, {}]]; return <Provider values={pairs} />; }`,
    },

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
  ].map(test => (typeof test === 'string' ? contexts + test : { ...test, code: contexts + test.code })),
  invalid: [
    {
      code: 'import { default as R } from "react"; const Settings = R.createContext(null); function Root() { return <Settings.Provider value={{}} />; }',
      errors: [{ messageId: 'stableValue' }],
    },

    {
      code: 'import { ThemeContext as Theme } from "./theme"; function Root() { return <Theme.Provider value={{}} />; }',
      errors: [{ messageId: 'stableValue' }],
    },
    {
      code: 'import { createContext as create } from "react"; const Theme = create(null); function Root() { return <Theme.Provider value={{}} />; }',
      errors: [{ messageId: 'stableValue' }],
    },

    ...[
      '{}',
      '[]',
      '() => save()',
      'function () {}',
      'new Map()',
      'active ? {} : null',
      'value ?? {}',
      'value && {}',
      '({ size: "sm" } satisfies Defaults)',
      '({} as Defaults)',
    ].map(value => ({
      code: `function Root() { return <ThemeContext.Provider value={${value}} />; }`,
      errors: [{ messageId: 'stableValue' }],
    })),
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
      code: 'import { Provider as Contexts } from "../primitives/utils/context"; function Root() { return <Contexts values={[[ThemeContext, {}]]} />; }',
      errors: [{ messageId: 'stableValue' }],
    },
  ].map(test => ({ ...test, code: contexts + test.code })),
});
