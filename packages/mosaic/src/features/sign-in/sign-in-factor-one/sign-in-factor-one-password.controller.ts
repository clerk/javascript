import { useForm } from '../../../components/form';
import type {
  SignInFactorOnePasswordValues,
  SignInFactorOnePasswordViewProps,
  SignInFactorOneScreen,
  SignInResult,
} from '../sign-in.types';

export function useSignInFactorOnePasswordController({
  factorOne,
  isPending,
  globalErrorMessage,
  onSubmit,
  onNext,
  onEditIdentifier,
  onUseAnotherMethod,
  onShowHelp,
  onForgotPassword,
}: SignInFactorOneScreen): SignInFactorOnePasswordViewProps {
  const form = useForm<SignInFactorOnePasswordValues, SignInResult>({
    initialValues: { password: '' },
    onSubmit: ({ password }) => {
      onSubmit();
      return factorOne.verify({ id: 'password', strategy: 'password' }, password);
    },
    onSuccess: onNext,
  });

  return {
    identifier: factorOne.identifier,
    form,
    isPending: form.isSubmitting || isPending,
    globalErrorMessage: form.error ?? globalErrorMessage,
    onEditIdentifier,
    onUseAnotherMethod,
    onShowHelp,
    onForgotPassword,
  };
}
