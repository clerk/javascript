import { VerificationMethodPicker } from '../../../blocks/verification';
import type { IconComponent } from '../../../icons/glyph';
import { Envelope } from '../../../icons/glyphs/envelope';
import { SecurityLockSquare } from '../../../icons/glyphs/security-lock-square';
import { SecurityPhone } from '../../../icons/glyphs/security-phone';
import { useMessages } from '../../../localization';
import type { SignInFactorOneMethodsViewProps, SignInMethod } from '../sign-in.types';
import { methodLabel } from '../sign-in.utils';

const METHOD_ICON = {
  password: SecurityLockSquare,
  email_code: Envelope,
  phone_code: SecurityPhone,
} as const satisfies Record<SignInMethod['strategy'], IconComponent>;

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
