import { VerificationCode } from '../../../blocks/verification';
import { useMessages } from '../../../localization';
import type { SignInFactorTwoScreen, SignInFactorTwoTotpViewProps } from '../sign-in.types';
import { factorTwoNotice } from '../sign-in.utils';
import { useSignInFactorTwoTotpController } from './sign-in-factor-two-totp.controller';

export function SignInFactorTwoTotp(props: SignInFactorTwoScreen) {
  return <SignInFactorTwoTotpView {...useSignInFactorTwoTotpController(props)} />;
}

export function SignInFactorTwoTotpView({
  form,
  isResettingPassword,
  isPending,
  showsNewDeviceNotice,
  globalErrorMessage,
  onUseAnotherMethod,
  onExit,
}: SignInFactorTwoTotpViewProps) {
  const m = useMessages('signIn');
  const code = form.registerValue('code');
  const { feedback } = form.fields.code;

  return (
    <VerificationCode
      messages={{
        title: m.totpMfa.title,
        description: isResettingPassword ? m.resetPasswordMfa.description : m.totpMfa.description,
        fieldLabel: m.totpMfa.label,
        secondaryActionLabel: m.useAnotherMethod,
        primaryActionLabel: m.continue,
        pendingLabel: m.verifying,
      }}
      notice={factorTwoNotice(showsNewDeviceNotice, isResettingPassword, m)}
      value={code.value}
      onValueChange={code.onValueChange}
      errorMessage={feedback?.type === 'error' ? feedback.message : undefined}
      globalErrorMessage={globalErrorMessage}
      isPending={isPending}
      onSubmit={form.submit}
      onComplete={form.submit}
      onCancel={onUseAnotherMethod}
      exit={{ label: m.back, onClick: onExit }}
    />
  );
}
