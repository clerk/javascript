import { AuthIdentityPreview } from '../../../blocks/auth';
import { VerificationCode, verificationResend } from '../../../blocks/verification';
import { fill, useMessages } from '../../../localization';
import { formatPhoneIdentifier } from '../../auth-flow/auth-flow.utils';
import type { SignInCodeMethod, SignInFactorOneCodeViewProps } from '../sign-in.types';
import type { SignInFactorOneScreen } from './sign-in-factor-one';
import { useSignInFactorOneCodeController } from './sign-in-factor-one-code.controller';

export function SignInFactorOneCode(props: SignInFactorOneScreen & { method: SignInCodeMethod }) {
  return <SignInFactorOneCodeView {...useSignInFactorOneCodeController(props)} />;
}

export function SignInFactorOneCodeView({
  method,
  applicationName,
  form,
  isPending,
  canEditIdentifier,
  globalErrorMessage,
  onResend,
  canResend,
  resendRemainingSeconds,
  onEditIdentifier,
}: SignInFactorOneCodeViewProps) {
  const m = useMessages('signIn');
  const isEmail = method.strategy === 'email_code';
  const copy = isEmail ? m.emailCode : m.phoneCode;
  const code = form.registerValue('code');
  const { feedback } = form.fields.code;

  return (
    <VerificationCode
      messages={{
        title: copy.title,
        description: fill(copy.description, { applicationName }),
        fieldLabel: copy.label,
        secondaryActionLabel: m.useAnotherMethod,
        primaryActionLabel: m.continue,
        pendingLabel: m.verifying,
      }}
      resend={verificationResend(copy, { onResend, canResend, remainingSeconds: resendRemainingSeconds })}
      identity={
        <AuthIdentityPreview
          identifier={isEmail ? method.identifier : formatPhoneIdentifier(method.identifier)}
          editLabel={isEmail ? m.editEmailAddress : m.editPhoneNumber}
          disabled={!canEditIdentifier}
          onEdit={onEditIdentifier}
        />
      }
      value={code.value}
      onValueChange={code.onValueChange}
      errorMessage={feedback?.type === 'error' ? feedback.message : undefined}
      globalErrorMessage={globalErrorMessage}
      isPending={isPending}
      onSubmit={form.submit}
      onComplete={form.submit}
    />
  );
}
