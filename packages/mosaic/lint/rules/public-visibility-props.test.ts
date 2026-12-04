import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });

ruleTester.run('public-visibility-props', plugin.rules['public-visibility-props'], {
  valid: [
    'export interface CardProps { showBranding?: boolean; hidePersonal?: boolean; renderHeader?: () => React.ReactNode; }',
    'export interface ApiKeysProps { hide?: boolean; }',
    'export interface PasswordInputProps { hidePasswordLabel: string; }',
  ],
  invalid: [
    {
      code: 'export interface CardProps { hideBranding?: boolean; }',
      errors: [{ messageId: 'noHideProp' }],
    },
    {
      code: 'export interface CardProps { renderFooter?: boolean; }',
      errors: [{ messageId: 'noBooleanRenderProp' }],
    },
  ],
});
