import { useSignInCodeController } from '../sign-in.code.controller';
import type { SignInCodeMethod, SignInFactorTwoCodeViewProps, SignInFactorTwoScreen } from '../sign-in.types';

export interface SignInFactorTwoCodeScreen extends SignInFactorTwoScreen {
  method: SignInCodeMethod;
}

export function useSignInFactorTwoCodeController({
  factorTwo,
  method,
  preparedMethodId,
  showsNewDeviceNotice,
  sendCode,
  applicationName,
  isPending,
  globalErrorMessage,
  onSubmit,
  onNext,
  onUseAnotherMethod,
  onExit,
}: SignInFactorTwoCodeScreen): SignInFactorTwoCodeViewProps {
  const code = useSignInCodeController({
    isPending,
    globalErrorMessage,
    onSubmit,
    onNext,
    needsCode: factorTwo.needsCode(method, preparedMethodId),
    send: async () => {
      await sendCode?.(method);
    },
    verify: value => factorTwo.verify(method.strategy, value),
  });

  return {
    method,
    applicationName,
    form: code.form,
    isPending: code.isPending,
    canExit: !code.isPending && !code.isSending,
    showsNewDeviceNotice,
    isResettingPassword: factorTwo.isResettingPassword,
    globalErrorMessage: code.globalErrorMessage,
    onResend: code.onResend,
    canResend: sendCode !== undefined && code.canResend,
    resendRemainingSeconds: code.resendRemainingSeconds,
    onUseAnotherMethod,
    onExit,
  };
}
