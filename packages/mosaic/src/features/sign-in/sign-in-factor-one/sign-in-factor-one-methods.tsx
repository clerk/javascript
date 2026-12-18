import type { VerificationMethodPickerMessages } from '../../../blocks/verification';
import { VerificationMethodPicker } from '../../../blocks/verification';
import type { IconComponent } from '../../../icons/glyph';
import { Envelope } from '../../../icons/glyphs/envelope';
import { SecurityLockSquare } from '../../../icons/glyphs/security-lock-square';
import { SecurityPhone } from '../../../icons/glyphs/security-phone';
import type { MosaicMessages } from '../../../localization';
import { useMessages } from '../../../localization';
import { useFlowAutoFocus } from '../../../primitives/flow/flow-step-context';
import type { SignInFactorOneMethodsViewProps, SignInMethod } from '../sign-in.types';
import { methodLabel } from '../sign-in.utils';
import { SignInProviders } from '../sign-in-providers';

const METHOD_ICON = {
  password: SecurityLockSquare,
  email_code: Envelope,
  phone_code: SecurityPhone,
} as const satisfies Record<SignInMethod['strategy'], IconComponent>;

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
  providers,
  pendingProviderId,
  isDisabled,
  onSelectProvider,
  onSelectMethod,
  onShowHelp,
  onBack,
}: SignInFactorOneMethodsViewProps) {
  const m = useMessages('signIn');
  const providersFocusRef = useFlowAutoFocus<HTMLButtonElement>();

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
      before={
        providers.length > 0 ? (
          <SignInProviders
            providers={providers}
            pendingProviderId={pendingProviderId}
            isDisabled={isDisabled}
            onSelectProvider={onSelectProvider}
            // The picker focuses its lead or first method. A list of providers alone has neither.
            focusRef={onResetPassword || methods.length > 0 ? undefined : providersFocusRef}
          />
        ) : null
      }
      globalErrorMessage={globalErrorMessage}
      disabled={isDisabled}
      onSelect={onSelectMethod}
      onHelp={onShowHelp}
      onBack={onBack}
    />
  );
}
