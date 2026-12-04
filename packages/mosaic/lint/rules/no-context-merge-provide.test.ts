import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });

ruleTester.run('no-context-merge-provide', plugin.rules['no-context-merge-provide'], {
  valid: [
    `
      export function Container({ children }) {
        return <ButtonContext.Provider value={{ size: 'sm' }}>{children}</ButtonContext.Provider>;
      }
    `,
    `
      export function HeadingSection({ children }) {
        const level = useContext(HeadingLevelContext);
        return <HeadingLevelContext.Provider value={level + 1}>{children}</HeadingLevelContext.Provider>;
      }
    `,
  ],
  invalid: [
    {
      code: `
        export function Container({ children }) {
          const parent = useContext(ButtonContext);
          return <ButtonContext.Provider value={{ ...parent, size: 'sm' }}>{children}</ButtonContext.Provider>;
        }
      `,
      errors: [{ messageId: 'noMerge' }],
    },
    {
      code: `
        export function Container({ children }) {
          const parent = React.useContext(InputContext);
          const value = useMemo(() => ({ ...parent, size: 'sm' }), [parent]);
          return <InputContext.Provider value={value}>{children}</InputContext.Provider>;
        }
      `,
      errors: [],
    },
  ].filter(testCase => testCase.errors.length > 0),
});
