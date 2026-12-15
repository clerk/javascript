import { useSignInCodeController } from '../sign-in.code.controller';
import type { SignInFactorTwoCodeMethod, SignInFactorTwoCodeViewProps, SignInFactorTwoScreen } from '../sign-in.types';
import { isCodeMethod } from '../sign-in.utils';

export interface SignInFactorTwoCodeScreen extends SignInFactorTwoScreen {
  method: SignInFactorTwoCodeMethod;
}

export function useSignInFactorTwoCodeController({
  factorTwo,
  method,
  preparedMethodId,
  sendCode,
  applicationName,
  isPending,
  globalErrorMessage,
  onSubmit,
  onNext,
  onUseAnotherMethod,
  onBack,
}: SignInFactorTwoCodeScreen): SignInFactorTwoCodeViewProps {
  const sentMethod = isCodeMethod(method) ? method : null;
  const code = useSignInCodeController({
    isPending,
    globalErrorMessage,
    onSubmit,
    onNext,
    needsCode: sentMethod !== null && factorTwo.needsCode(sentMethod, preparedMethodId),
    send: async () => {
      if (sentMethod) {
        await sendCode?.(sentMethod);
      }
    },
    verify: value => factorTwo.verify(method.strategy, value),
  });

  return {
    method,
    applicationName,
    form: code.form,
    isPending: code.isPending,
    showsNewDeviceNotice: factorTwo.showsNewDeviceNotice,
    globalErrorMessage: code.globalErrorMessage,
    onResend: code.onResend,
    canResend: sendCode !== undefined && code.canResend,
    resendRemainingSeconds: code.resendRemainingSeconds,
    onUseAnotherMethod,
    onBack,
  };
}
