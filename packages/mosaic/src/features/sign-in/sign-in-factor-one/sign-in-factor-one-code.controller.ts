import { useSignInCodeController } from '../sign-in.code.controller';
import type { SignInFactorOneCodeMethod, SignInFactorOneCodeViewProps, SignInFactorOneScreen } from '../sign-in.types';

export interface SignInFactorOneCodeScreen extends SignInFactorOneScreen {
  method: SignInFactorOneCodeMethod;
}

export function useSignInFactorOneCodeController({
  factorOne,
  method,
  preparedMethodId,
  sendCode,
  applicationName,
  isPending,
  globalErrorMessage,
  onSubmit,
  onNext,
  onEditIdentifier,
  onUseAnotherMethod,
}: SignInFactorOneCodeScreen): SignInFactorOneCodeViewProps {
  const code = useSignInCodeController({
    isPending,
    globalErrorMessage,
    onSubmit,
    onNext,
    needsCode: factorOne.needsCode(method, preparedMethodId),
    send: async () => {
      await sendCode?.(method);
    },
    verify: value => factorOne.verify(method, value),
  });

  return {
    method,
    applicationName,
    form: code.form,
    isPending: code.isPending,
    canEditIdentifier: !code.isPending && !code.isSending,
    globalErrorMessage: code.globalErrorMessage,
    onResend: code.onResend,
    canResend: sendCode !== undefined && code.canResend,
    resendRemainingSeconds: code.resendRemainingSeconds,
    onEditIdentifier,
    onUseAnotherMethod,
  };
}
