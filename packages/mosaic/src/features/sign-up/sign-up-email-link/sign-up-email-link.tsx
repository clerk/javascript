import { AuthEmailLink } from '../../../blocks/auth';
import { verificationResend } from '../../../blocks/verification';
import { useMessages } from '../../../localization';
import type { SignUpEmailLinkScreen } from '../sign-up.types';
import { useSignUpEmailLinkController } from './sign-up-email-link.controller';

export function SignUpEmailLink({ onEditIdentifier, ...options }: SignUpEmailLinkScreen) {
  const m = useMessages('signUp');
  const { isPending, isExpired, globalErrorMessage, onResend, canResend, resendRemainingSeconds } =
    useSignUpEmailLinkController(options);

  return (
    <AuthEmailLink
      messages={{
        title: m.verifyEmailLink.title,
        description: m.verifyEmailLink.description,
        editIdentifier: m.editIdentifier,
        secondaryActionLabel: m.useAnotherMethod,
      }}
      identifier={options.link.target}
      onEditIdentifier={onEditIdentifier}
      globalErrorMessage={isExpired ? m.verifyEmailLink.expired : globalErrorMessage}
      isPending={isPending}
      resend={verificationResend(m.verifyEmailLink, {
        onResend,
        canResend,
        remainingSeconds: resendRemainingSeconds,
      })}
    />
  );
}
