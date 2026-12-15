import { AuthIdentityPreview } from '../../../blocks/auth';
import type { VerificationCodeResend } from '../../../blocks/verification';
import { VerificationCode, verificationResend } from '../../../blocks/verification';
import type { MosaicMessages } from '../../../localization';
import { fill, useMessages } from '../../../localization';
import { formatPhoneIdentifier } from '../../auth-flow/auth-flow.utils';
import type { SignInFactorTwoCodeViewProps } from '../sign-in.types';
import type { SignInFactorTwoCodeScreen } from './sign-in-factor-two-code.controller';
import { useSignInFactorTwoCodeController } from './sign-in-factor-two-code.controller';

export function SignInFactorTwoCode(props: SignInFactorTwoCodeScreen) {
  return <SignInFactorTwoCodeView {...useSignInFactorTwoCodeController(props)} />;
}

interface CodeCard {
  title: string;
  description: string;
  fieldLabel: string;
  /** Where the code went. An authenticator app's code is sent nowhere. */
  sentTo?: { identifier: string; editLabel: string; resend: VerificationCodeResend | undefined };
}

function codeCard(
  { method, applicationName, onResend, canResend, resendRemainingSeconds }: SignInFactorTwoCodeViewProps,
  m: MosaicMessages['signIn'],
): CodeCard {
  const resend = { onResend, canResend, remainingSeconds: resendRemainingSeconds };
  switch (method.strategy) {
    case 'totp':
      return { title: m.totpMfa.title, description: m.totpMfa.description, fieldLabel: m.totpMfa.label };
    case 'phone_code':
      return {
        title: m.phoneCodeMfa.title,
        description: m.phoneCodeMfa.description,
        fieldLabel: m.phoneCodeMfa.label,
        sentTo: {
          identifier: formatPhoneIdentifier(method.identifier),
          editLabel: m.editPhoneNumber,
          resend: verificationResend(m.phoneCodeMfa, resend),
        },
      };
    case 'email_code':
      return {
        title: m.emailCode.title,
        description: fill(m.emailCode.description, { applicationName }),
        fieldLabel: m.emailCode.label,
        sentTo: {
          identifier: method.identifier,
          editLabel: m.editEmailAddress,
          resend: verificationResend(m.emailCode, resend),
        },
      };
  }
}

export function SignInFactorTwoCodeView(props: SignInFactorTwoCodeViewProps) {
  const { form, isPending, showsNewDeviceNotice, globalErrorMessage, onUseAnotherMethod, onBack } = props;
  const m = useMessages('signIn');
  const { title, description, fieldLabel, sentTo } = codeCard(props, m);
  const code = form.registerValue('code');
  const { feedback } = form.fields.code;

  return (
    <VerificationCode
      messages={{
        title,
        description,
        fieldLabel,
        secondaryActionLabel: m.useAnotherMethod,
        primaryActionLabel: m.continue,
        pendingLabel: m.verifying,
      }}
      resend={sentTo?.resend}
      identity={
        sentTo ? (
          <AuthIdentityPreview
            identifier={sentTo.identifier}
            editLabel={sentTo.editLabel}
          />
        ) : undefined
      }
      notice={showsNewDeviceNotice ? m.clientTrust.notice : undefined}
      value={code.value}
      onValueChange={code.onValueChange}
      errorMessage={feedback?.type === 'error' ? feedback.message : undefined}
      globalErrorMessage={globalErrorMessage}
      isPending={isPending}
      onSubmit={form.submit}
      onComplete={form.submit}
      onCancel={onUseAnotherMethod}
      exit={{ label: m.back, onClick: onBack }}
    />
  );
}
