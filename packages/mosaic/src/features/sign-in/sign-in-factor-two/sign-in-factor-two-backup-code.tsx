import { VerificationBackupCode } from '../../../blocks/verification';
import { useMessages } from '../../../localization';
import type { SignInFactorTwoBackupCodeViewProps, SignInFactorTwoScreen } from '../sign-in.types';
import { useSignInFactorTwoBackupCodeController } from './sign-in-factor-two-backup-code.controller';

export function SignInFactorTwoBackupCode(props: SignInFactorTwoScreen) {
  return <SignInFactorTwoBackupCodeView {...useSignInFactorTwoBackupCodeController(props)} />;
}

export function SignInFactorTwoBackupCodeView({
  form,
  isResettingPassword,
  isPending,
  globalErrorMessage,
  onUseAnotherMethod,
}: SignInFactorTwoBackupCodeViewProps) {
  const m = useMessages('signIn');
  const code = form.registerValue('code');
  const { feedback } = form.fields.code;

  return (
    <VerificationBackupCode
      messages={{
        title: m.backupCodeMfa.title,
        description: isResettingPassword ? m.resetPasswordMfa.description : m.backupCodeMfa.description,
        fieldLabel: m.backupCodeMfa.label,
        secondaryActionLabel: m.useAnotherMethod,
        primaryActionLabel: m.continue,
        pendingLabel: m.verifying,
      }}
      value={code.value}
      onValueChange={code.onValueChange}
      errorMessage={feedback?.type === 'error' ? feedback.message : undefined}
      globalErrorMessage={globalErrorMessage}
      isPending={isPending}
      onSubmit={form.submit}
      onCancel={onUseAnotherMethod}
    />
  );
}
