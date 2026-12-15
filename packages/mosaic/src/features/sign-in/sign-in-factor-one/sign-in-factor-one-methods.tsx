import type { VerificationMethodPickerMessages } from '../../../blocks/verification';
import { VerificationMethodPicker } from '../../../blocks/verification';
import type { IconComponent } from '../../../icons/glyph';
import { Envelope } from '../../../icons/glyphs/envelope';
import { Lock } from '../../../icons/glyphs/lock';
import { SecurityLockSquare } from '../../../icons/glyphs/security-lock-square';
import { SecurityPhone } from '../../../icons/glyphs/security-phone';
import type { MosaicMessages } from '../../../localization';
import { useMessages } from '../../../localization';
import type { SignInFactorOneMethodsViewProps, SignInMethod } from '../sign-in.types';
import { methodLabel } from '../sign-in.utils';

const METHOD_ICON = {
  password: SecurityLockSquare,
  email_code: Envelope,
  phone_code: SecurityPhone,
  reset_password_email_code: Lock,
  reset_password_phone_code: Lock,
} as const satisfies Record<SignInMethod['strategy'], IconComponent>;

/** The list's heading, as `ui`'s `AlternativeMethods` titles each mode. Only Use another method has a description. */
function listMessages(
  list: SignInFactorOneMethodsViewProps['list'],
  m: MosaicMessages['signIn'],
): Pick<VerificationMethodPickerMessages, 'title' | 'description'> {
  switch (list) {
    case 'methods':
      return { title: m.alternativeMethods.title, description: m.alternativeMethods.description };
    case 'forgotPassword':
      return { title: m.forgotPassword.title };
    case 'passwordPwned':
      return { title: m.passwordPwned.title };
    case 'passwordCompromised':
      return { title: m.passwordCompromised.title };
  }
}

export function SignInFactorOneMethodsView({
  list,
  methods,
  onResetPassword,
  globalErrorMessage,
  onSelectMethod,
  onShowHelp,
  onBack,
}: SignInFactorOneMethodsViewProps) {
  const m = useMessages('signIn');

  return (
    <VerificationMethodPicker
      messages={{
        ...listMessages(list, m),
        backButton: m.back,
        helpText: m.alternativeMethods.helpPrompt,
        helpButton: m.alternativeMethods.helpLink,
      }}
      lead={
        onResetPassword
          ? {
              label: m.forgotPassword.resetPassword,
              dividerLabel: m.forgotPassword.otherMethods,
              onClick: onResetPassword,
            }
          : undefined
      }
      methods={methods.map(method => ({
        id: method.id,
        label: methodLabel(method, m),
        icon: METHOD_ICON[method.strategy],
      }))}
      globalErrorMessage={globalErrorMessage}
      onSelect={onSelectMethod}
      onHelp={onShowHelp}
      onBack={onBack}
    />
  );
}
