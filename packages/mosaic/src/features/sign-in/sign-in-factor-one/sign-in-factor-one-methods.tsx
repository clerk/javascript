import { VerificationMethodPicker } from '../../../blocks/verification';
import type { IconComponent } from '../../../icons/glyph';
import { Envelope } from '../../../icons/glyphs/envelope';
import { SecurityLockSquare } from '../../../icons/glyphs/security-lock-square';
import { SecurityPhone } from '../../../icons/glyphs/security-phone';
import type { MosaicMessages } from '../../../localization';
import { fill, useMessages } from '../../../localization';
import { formatPhoneIdentifier } from '../../auth-flow/auth-flow.utils';
import type { SignInFactorOneMethodsViewProps, SignInMethod } from '../sign-in.types';

const METHOD_ICON = {
  password: SecurityLockSquare,
  email_code: Envelope,
  phone_code: SecurityPhone,
} as const satisfies Record<SignInMethod['strategy'], IconComponent>;

function methodLabel(method: SignInMethod, m: MosaicMessages['signIn']): string {
  switch (method.strategy) {
    case 'password':
      return m.alternativeMethods.password;
    case 'email_code':
      return fill(m.alternativeMethods.emailCode, { identifier: method.identifier });
    case 'phone_code':
      return fill(m.alternativeMethods.phoneCode, { identifier: formatPhoneIdentifier(method.identifier) });
  }
}

export function SignInFactorOneMethodsView({
  methods,
  onSelectMethod,
  onShowHelp,
  onBack,
}: SignInFactorOneMethodsViewProps) {
  const m = useMessages('signIn');

  return (
    <VerificationMethodPicker
      messages={{
        title: m.alternativeMethods.title,
        description: m.alternativeMethods.description,
        backButton: m.back,
        helpText: m.alternativeMethods.helpPrompt,
        helpButton: m.alternativeMethods.helpLink,
      }}
      methods={methods.map(method => ({
        id: method.id,
        label: methodLabel(method, m),
        icon: METHOD_ICON[method.strategy],
      }))}
      onSelect={onSelectMethod}
      onHelp={onShowHelp}
      onBack={onBack}
    />
  );
}
