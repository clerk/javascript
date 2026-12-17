import { useForm } from '../../../components/form';
import type {
  SignInFactorOnePasswordValues,
  SignInFactorOnePasswordViewProps,
  SignInFactorOneScreen,
  SignInPasswordOutcome,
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
  onPasswordRejected,
}: SignInFactorOneScreen): SignInFactorOnePasswordViewProps {
  const form = useForm<SignInFactorOnePasswordValues, SignInPasswordOutcome>({
    initialValues: { password: '' },
    onSubmit: ({ password }) => {
      onSubmit();
      return factorOne.verifyPassword(password);
    },
    onSuccess: outcome => (outcome.type === 'next' ? onNext(outcome.result) : onPasswordRejected(outcome.reason)),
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
