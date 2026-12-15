import { AuthIdentityPreview } from '../../../blocks/auth';
import type { VerificationResendMessages } from '../../../blocks/verification';
import { VerificationCode, verificationResend } from '../../../blocks/verification';
import type { MosaicMessages } from '../../../localization';
import { fill, useMessages } from '../../../localization';
import { formatPhoneIdentifier } from '../../auth-flow/auth-flow.utils';
import type { SignInFactorOneCodeViewProps } from '../sign-in.types';
import type { SignInFactorOneCodeScreen } from './sign-in-factor-one-code.controller';
import { useSignInFactorOneCodeController } from './sign-in-factor-one-code.controller';

export function SignInFactorOneCode(props: SignInFactorOneCodeScreen) {
  return <SignInFactorOneCodeView {...useSignInFactorOneCodeController(props)} />;
}

interface CodeCard {
  title: string;
  description: string;
  fieldLabel: string;
  resend: VerificationResendMessages;
  identifier: string;
  editLabel: string;
}

/** The card's copy for its method. A reset code card has `ui`'s forgot-password copy. */
function codeCard(
  method: SignInFactorOneCodeViewProps['method'],
  applicationName: string,
  m: MosaicMessages['signIn'],
): CodeCard {
  switch (method.strategy) {
    case 'email_code':
      return {
        title: m.emailCode.title,
        description: fill(m.emailCode.description, { applicationName }),
        fieldLabel: m.emailCode.label,
        resend: m.emailCode,
        identifier: method.identifier,
        editLabel: m.editEmailAddress,
      };
    case 'phone_code':
      return {
        title: m.phoneCode.title,
        description: fill(m.phoneCode.description, { applicationName }),
        fieldLabel: m.phoneCode.label,
        resend: m.phoneCode,
        identifier: formatPhoneIdentifier(method.identifier),
        editLabel: m.editPhoneNumber,
      };
    case 'reset_password_email_code':
      return {
        title: m.resetPasswordCode.title,
        description: m.resetPasswordCode.descriptionEmail,
        fieldLabel: m.resetPasswordCode.label,
        resend: m.resetPasswordCode,
        identifier: method.identifier,
        editLabel: m.editIdentifier,
      };
    case 'reset_password_phone_code':
      return {
        title: m.resetPasswordCode.title,
        description: m.resetPasswordCode.descriptionPhone,
        fieldLabel: m.resetPasswordCode.label,
        resend: m.resetPasswordCode,
        identifier: formatPhoneIdentifier(method.identifier),
        editLabel: m.editIdentifier,
      };
  }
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
  onUseAnotherMethod,
}: SignInFactorOneCodeViewProps) {
  const m = useMessages('signIn');
  const copy = codeCard(method, applicationName, m);
  const code = form.registerValue('code');
  const { feedback } = form.fields.code;

  return (
    <VerificationCode
      messages={{
        title: copy.title,
        description: copy.description,
        fieldLabel: copy.fieldLabel,
        secondaryActionLabel: m.useAnotherMethod,
        primaryActionLabel: m.continue,
        pendingLabel: m.verifying,
      }}
      resend={verificationResend(copy.resend, { onResend, canResend, remainingSeconds: resendRemainingSeconds })}
      identity={
        <AuthIdentityPreview
          identifier={copy.identifier}
          editLabel={copy.editLabel}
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
      onCancel={onUseAnotherMethod}
    />
  );
}
