import { useForm } from '../../../components/form';
import type { SignInFactorOnePasswordValues, SignInFactorOnePasswordViewProps, SignInResult } from '../sign-in.types';
import type { SignInFactorOneScreen } from './sign-in-factor-one';

export function useSignInFactorOnePasswordController({
  factorOne,
  isPending,
  globalErrorMessage,
  onSubmit,
  onNext,
  onEditIdentifier,
}: SignInFactorOneScreen): SignInFactorOnePasswordViewProps {
  const form = useForm<SignInFactorOnePasswordValues, SignInResult>({
    initialValues: { password: '' },
    onSubmit: ({ password }) => {
      onSubmit();
      return factorOne.verify({ strategy: 'password' }, password);
    },
    onSuccess: onNext,
  });

  return {
    identifier: factorOne.identifier,
    form,
    isPending: form.isSubmitting || isPending,
    globalErrorMessage: form.error ?? globalErrorMessage,
    onEditIdentifier,
  };
}
