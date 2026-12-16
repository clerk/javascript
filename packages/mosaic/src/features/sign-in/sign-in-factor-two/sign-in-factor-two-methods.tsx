import { VerificationMethodPicker } from '../../../blocks/verification';
import type { IconComponent } from '../../../icons/glyph';
import { Envelope } from '../../../icons/glyphs/envelope';
import { Key } from '../../../icons/glyphs/key';
import { SecurityLockSquare } from '../../../icons/glyphs/security-lock-square';
import { SecurityPhone } from '../../../icons/glyphs/security-phone';
import { useMessages } from '../../../localization';
import type { SignInFactorTwoMethod, SignInFactorTwoMethodsViewProps } from '../sign-in.types';
import { factorTwoMethodLabel } from '../sign-in.utils';

const METHOD_ICON = {
  totp: SecurityLockSquare,
  backup_code: Key,
  email_code: Envelope,
  phone_code: SecurityPhone,
} as const satisfies Record<SignInFactorTwoMethod['strategy'], IconComponent>;

export function SignInFactorTwoMethodsView({
  methods,
  onSelectMethod,
  onShowHelp,
  onBack,
}: SignInFactorTwoMethodsViewProps) {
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
        label: factorTwoMethodLabel(method, m),
        icon: METHOD_ICON[method.strategy],
      }))}
      onSelect={onSelectMethod}
      onHelp={onShowHelp}
      onBack={onBack}
    />
  );
}
