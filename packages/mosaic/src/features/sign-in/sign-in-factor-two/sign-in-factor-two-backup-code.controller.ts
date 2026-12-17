import { useForm } from '../../../components/form';
import type {
  SignInCodeValues,
  SignInFactorTwoBackupCodeViewProps,
  SignInFactorTwoScreen,
  SignInResult,
} from '../sign-in.types';

export function useSignInFactorTwoBackupCodeController({
  factorTwo,
  isPending,
  globalErrorMessage,
  onSubmit,
  onNext,
  onUseAnotherMethod,
}: SignInFactorTwoScreen): SignInFactorTwoBackupCodeViewProps {
  const form = useForm<SignInCodeValues, SignInResult>({
    initialValues: { code: '' },
    onSubmit: ({ code }) => {
      onSubmit();
      return factorTwo.verify('backup_code', code);
    },
    onSuccess: onNext,
  });

  return {
    form,
    isResettingPassword: factorTwo.isResettingPassword,
    isPending: form.isSubmitting || isPending,
    globalErrorMessage: form.error ?? globalErrorMessage,
    onUseAnotherMethod,
  };
}
