import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const filename = '/repo/packages/mosaic/src/components/example/example.tsx';
const imports = `import React from 'react'; import { Provider, useContextProps } from '../../primitives/utils/context'; import { InputContext } from '../input';`;

ruleTester.run('default-context-ownership', plugin.rules['default-context-ownership'], {
  valid: [
    {
      filename,
      code: `import type { Provider } from '../../primitives/utils/context'; import { useContextProps } from '../../primitives/utils/context'; import { InputContext } from '../input'; function Input(props) { const own = useContextProps(props, InputContext); return <Provider values={[[InputContext, own]]} />; }`,
    },
    {
      filename,
      code: `import type React from 'react'; import { InputContext } from '../input'; function Read() { return React.useContext(InputContext); }`,
    },

    {
      filename,
      code: `${imports} function Input(props) { const own = useContextProps(props, InputContext); return <Widget values={[[InputContext, own]]} />; }`,
    },
    {
      filename,
      code: `${imports} function Input(props, Provider) { const own = useContextProps(props, InputContext); return <Provider values={[[InputContext, own]]} />; }`,
    },
    {
      filename,
      code: `import { Provider } from 'other-library'; import { useContextProps } from '../../primitives/utils/context'; import { InputContext } from '../input'; function Input(props) { const own = useContextProps(props, InputContext); return <Provider values={[[InputContext, own]]} />; }`,
    },
    { filename, code: `${imports} function Input() { return useContextProps(InputContext, OtherContext); }` },

    {
      filename,
      code: `import React from 'react'; const InternalButtonContext = React.createContext<Partial<ButtonProps> | null>(null); function Read() { return React.useContext(InternalButtonContext); }`,
    },

    {
      filename,
      code: `${imports} function Card(props) { const own = useContextProps(props, InputContext); return <Provider values={[[InputContext, null]]}>{own.children}</Provider>; }`,
    },
    {
      filename,
      code: `${imports} function Card(props) { const own = useContextProps(props, InputContext); return <InputContext.Provider value={null}>{own.children}</InputContext.Provider>; }`,
    },

    { filename, code: `${imports} function Read(React) { return React.useContext(InputContext); }` },
    {
      filename,
      code: `${imports} function useContext(value) { return value; } function Read() { return useContext(InputContext); }`,
    },
    {
      filename,
      code: `import React from 'react'; const State = React.createContext<Partial<StateValue> | null>(null); function Read() { return React.useContext(State); }`,
    },

    { filename, code: `${imports} function Input(props) { return useContextProps(props, InputContext); }` },
    {
      filename,
      code: `import React from 'react'; import { InternalInputGroupContext } from '../input-group/input-group.context'; function Input() { return React.useContext(InternalInputGroupContext); }`,
    },
    {
      filename,
      code: `import React from 'react'; import { InternalButtonContext } from '../button/button.context'; function Button() { return React.useContext(InternalButtonContext); }`,
    },
    {
      filename,
      code: `import React from 'react'; import { Provider, useContextProps } from '../../primitives/utils/context'; import { InputContext } from 'another-library'; function Input() { return React.useContext(InputContext); }`,
    },
    { filename, code: `${imports} function Input(InputContext) { return React.useContext(InputContext); }` },
    {
      filename,
      code: `${imports} function Group(props) { return <InputContext.Provider value={{ size: props.size }} />; } function Input(props) { return useContextProps(props, InputContext); }`,
    },
    {
      filename,
      code: `import React from 'react'; const StateContext = React.createContext<{ size: string } | null>(null); function Read() { return React.useContext(StateContext); }`,
    },
  ],
  invalid: [
    {
      filename,
      code: `import { default as R } from 'react'; import { InputContext } from '../input'; function Read() { return R.useContext(InputContext); }`,
      errors: [{ messageId: 'useContextProps' }],
    },

    {
      filename,
      code: `import { Provider as Contexts, useContextProps as defaults } from '../../primitives/utils/context'; import { InputContext } from '../input'; function Group(props) { const own = defaults(props, InputContext); return <Contexts values={[[InputContext, own]]} />; }`,
      errors: [{ messageId: 'ownDefaults' }],
    },

    {
      filename,
      code: `import React from 'react'; import { InputGroupContext } from '../input-group'; function Group() { return React.useContext(InputGroupContext); }`,
      errors: [{ messageId: 'useContextProps' }],
    },
    {
      filename,
      code: `import { useContext as read } from 'react'; import { ButtonContext as Defaults } from '../button/button.context'; function Button() { return read(Defaults); }`,
      errors: [{ messageId: 'useContextProps' }],
    },

    {
      filename,
      code: `${imports} function Input() { return React.useContext(InputContext); }`,
      errors: [{ messageId: 'useContextProps' }],
    },
    {
      filename,
      code: `import { useContext } from 'react'; import { InputContext as Defaults } from '../input'; function Input() { return useContext(Defaults); }`,
      errors: [{ messageId: 'useContextProps' }],
    },
    {
      filename,
      code: `${imports} function Group() { const outer = React.useContext(InputContext); return <InputContext.Provider value={{ ...outer, size: 'sm' }} />; }`,
      errors: [{ messageId: 'ownDefaults' }],
    },
    {
      filename,
      code: `${imports} function Group(props) { const defaults = useContextProps(props, InputContext); return <Provider values={[[InputContext, defaults]]} />; }`,
      errors: [{ messageId: 'ownDefaults' }],
    },
    {
      filename,
      code: `import React from 'react'; const Defaults = React.createContext<Partial<Props> | null>(null); function Input() { return React.useContext(Defaults); }`,
      errors: [{ messageId: 'useContextProps' }],
    },
  ],
});
