import { useForm } from '../../../components/form';
import type {
  SignInCodeValues,
  SignInFactorTwoScreen,
  SignInFactorTwoTotpViewProps,
  SignInResult,
} from '../sign-in.types';

export function useSignInFactorTwoTotpController({
  factorTwo,
  isPending,
  globalErrorMessage,
  onSubmit,
  onNext,
  onUseAnotherMethod,
  onExit,
}: SignInFactorTwoScreen): SignInFactorTwoTotpViewProps {
  const form = useForm<SignInCodeValues, SignInResult>({
    initialValues: { code: '' },
    onSubmit: ({ code }) => {
      onSubmit();
      return factorTwo.verify('totp', code);
    },
    onSuccess: onNext,
  });

  return {
    form,
    isPending: form.isSubmitting || isPending,
    globalErrorMessage: form.error ?? globalErrorMessage,
    onUseAnotherMethod,
    onExit,
  };
}
