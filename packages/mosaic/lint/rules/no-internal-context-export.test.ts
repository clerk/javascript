import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });

ruleTester.run('no-internal-context-export', plugin.rules['no-internal-context-export'], {
  valid: [
    "export { FooContext } from './foo.context';",
    "export { FooContext as Context } from './foo.context';",
    "export { Internal } from './foo';",
  ],
  invalid: [
    {
      code: "export { InternalFooContext } from './foo.context';",
      errors: [{ messageId: 'keepPrivate' }],
    },
    {
      code: "export { InternalFooContext as Context } from './foo.context';",
      errors: [{ messageId: 'keepPrivate' }],
    },
    {
      code: "export { FooContext as InternalFooContext } from './foo.context';",
      errors: [{ messageId: 'keepPrivate' }],
    },
  ],
});
