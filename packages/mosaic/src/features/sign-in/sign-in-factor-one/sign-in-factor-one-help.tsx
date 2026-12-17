import { VerificationHelp } from '../../../blocks/verification';
import { useMessages } from '../../../localization';
import type { SignInFactorOneHelpViewProps } from '../sign-in.types';

export function SignInFactorOneHelpView({ onEmailSupport, onBack }: SignInFactorOneHelpViewProps) {
  const m = useMessages('signIn');

  return (
    <VerificationHelp
      messages={{
        title: m.alternativeMethods.getHelp.title,
        description: m.alternativeMethods.getHelp.description,
        backButton: m.back,
        supportButton: m.alternativeMethods.getHelp.emailSupport,
      }}
      onEmailSupport={onEmailSupport}
      onBack={onBack}
    />
  );
}

export function SignInFactorOneNoMethodsView({ onEmailSupport, onBack }: SignInFactorOneHelpViewProps) {
  const m = useMessages('signIn');

  return (
    <VerificationHelp
      messages={{
        title: m.noAvailableMethods.title,
        description: m.noAvailableMethods.description,
        backButton: m.back,
        supportButton: m.alternativeMethods.getHelp.emailSupport,
      }}
      onEmailSupport={onEmailSupport}
      onBack={onBack}
    />
  );
}
