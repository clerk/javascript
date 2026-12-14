import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { RuleTester } from 'oxlint/plugins-dev';
import { parseForESLint } from '@typescript-eslint/parser';
import { expect, it } from 'vitest';

import plugin from '../plugin.ts';
import { DEFAULT_CONTEXTS } from './default-context-ownership.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const filename = '/repo/packages/mosaic/src/components/example/example.tsx';
const imports = `import React from 'react'; import { useContextProps } from '../../primitives/utils/context'; import { InputContext } from '../input';`;

ruleTester.run('default-context-ownership', plugin.rules['default-context-ownership'], {
  valid: [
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
      code: `import React from 'react'; import { useContextProps } from '../../primitives/utils/context'; import { InputContext } from 'another-library'; function Input() { return React.useContext(InputContext); }`,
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

it('keeps the default context registry in sync with component declarations', () => {
  const components = path.resolve(import.meta.dirname, '../../src/components');
  const contexts: Record<string, string> = {};

  for (const file of globSync('**/*.{ts,tsx}', { cwd: components })) {
    if (file.includes('__tests__') || /\.test(?:-d)?\.tsx?$/.test(file)) {
      continue;
    }
    const { ast } = parseForESLint(readFileSync(path.join(components, file), 'utf8'), {
      filePath: file,
      jsx: true,
    });
    for (const statement of ast.body) {
      if (statement.type !== 'ExportNamedDeclaration' || statement.declaration?.type !== 'VariableDeclaration') {
        continue;
      }
      for (const declaration of statement.declaration.declarations) {
        if (
          declaration.id.type !== 'Identifier' ||
          declaration.id.name.startsWith('Internal') ||
          declaration.init?.type !== 'CallExpression'
        ) {
          continue;
        }
        const type = declaration.init.typeArguments?.params[0];
        if (
          type?.type === 'TSUnionType' &&
          type.types.some(member => member.type === 'TSNullKeyword') &&
          type.types.some(
            member =>
              member.type === 'TSTypeReference' &&
              member.typeName.type === 'Identifier' &&
              member.typeName.name === 'Partial',
          )
        ) {
          expect(contexts).not.toHaveProperty(declaration.id.name);
          contexts[declaration.id.name] = file.split(path.sep)[0];
        }
      }
    }
  }

  expect(contexts).not.toEqual({});
  expect(DEFAULT_CONTEXTS).toEqual(contexts);
});
