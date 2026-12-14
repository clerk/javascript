import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });

ruleTester.run('no-provider-alias', plugin.rules['no-provider-alias'], {
  valid: [
    'import React from "react"; export const FooContext = React.createContext(null);',
    'import React from "react"; const FooContext = React.createContext(null); export const value = FooContext.displayName;',
    'import React from "react"; const FooContext = React.createContext(null); const FooProvider = FooContext.Provider;',
  ],
  invalid: [
    {
      code: 'import React from "react"; const FooContext = React.createContext(null); const FooProvider = FooContext.Provider; export { FooProvider };',
      errors: [{ messageId: 'exportContext' }],
    },
    {
      code: 'import React from "react"; const FooContext = React.createContext(null); export { FooProvider }; const FooProvider = FooContext.Provider;',
      errors: [{ messageId: 'exportContext' }],
    },
    {
      code: 'import React from "react"; const FooContext = React.createContext(null); const FooProvider = FooContext.Provider; export { FooProvider as Provider };',
      errors: [{ messageId: 'exportContext' }],
    },
    {
      code: 'import React from "react"; const FooContext = React.createContext(null); export const FooProvider = FooContext.Provider;',
      errors: [{ messageId: 'exportContext' }],
    },
    {
      code: 'import React from "react"; const FooContext = React.createContext(null); export const FooProvider = FooContext.Provider as typeof FooContext.Provider;',
      errors: [{ messageId: 'exportContext' }],
    },
  ],
});
