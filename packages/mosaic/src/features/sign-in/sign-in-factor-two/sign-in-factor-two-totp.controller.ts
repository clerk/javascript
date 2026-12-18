import { useForm } from '../../../components/form';
import type {
  SignInCodeValues,
  SignInFactorTwoScreen,
  SignInFactorTwoTotpViewProps,
  SignInResult,
} from '../sign-in.types';

export function useSignInFactorTwoTotpController({
  factorTwo,
  showsNewDeviceNotice,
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
    isResettingPassword: factorTwo.isResettingPassword,
    isPending: form.isSubmitting || isPending,
    showsNewDeviceNotice,
    globalErrorMessage: form.error ?? globalErrorMessage,
    onUseAnotherMethod,
    onExit,
  };
}
