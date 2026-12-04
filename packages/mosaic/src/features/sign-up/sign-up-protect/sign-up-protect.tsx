import { AuthProtectCheck } from '../../../blocks/auth';
import { useMessages } from '../../../localization';
import type { SignUpProtectScreen } from '../sign-up.types';
import { useSignUpProtectController } from './sign-up-protect.controller';

export function SignUpProtect(screen: SignUpProtectScreen) {
  const m = useMessages('signUp');
  const { containerRef, isWidgetVisible, isPending, errorMessage, onRetry } = useSignUpProtectController(screen);

  return (
    <AuthProtectCheck
      messages={{ ...m.protectCheck, loading: m.loading }}
      challenge={isWidgetVisible}
      containerRef={containerRef}
      isPending={isPending}
      globalErrorMessage={errorMessage}
      onRetry={onRetry}
    />
  );
}
