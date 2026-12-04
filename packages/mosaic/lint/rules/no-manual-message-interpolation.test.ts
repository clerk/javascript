import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });

ruleTester.run('no-manual-message-interpolation', plugin.rules['no-manual-message-interpolation'], {
  valid: [
    `
      export function View() {
        const m = useMessages('userProfile');
        return <span>{fill(m.title, { name: 'Ada' })}</span>;
      }
    `,
    `
      export function View({ slug }: { slug: string }) {
        return <span>{slug.replace('-', ' ')}</span>;
      }
    `,
  ],
  invalid: [
    {
      code: `
        export function View() {
          const m = useMessages('userProfile');
          return <span>{m.title.replace('{name}', 'Ada')}</span>;
        }
      `,
      errors: [{ messageId: 'useHelpers' }],
    },
    {
      code: `
        export function View() {
          const m = useMessages('userProfile');
          return <span>{m.subtitle.split('|')[0]}</span>;
        }
      `,
      errors: [{ messageId: 'useHelpers' }],
    },
  ],
});
