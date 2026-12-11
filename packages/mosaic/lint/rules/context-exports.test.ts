import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });

ruleTester.run('context-exports', plugin.rules['context-exports'], {
  valid: ["export { FooContext } from './foo.context';", "export { Internal } from './foo';"],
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
      code: "export { FooContext as Context } from './foo.context';",
      errors: [{ messageId: 'keepName' }],
    },
    {
      code: "export { FooStepContext as StepContext } from './foo.context';",
      errors: [{ messageId: 'keepName' }],
    },
    {
      code: "export { FooContext as InternalFooContext } from './foo.context';",
      errors: [{ messageId: 'keepPrivate' }],
    },
  ],
});
