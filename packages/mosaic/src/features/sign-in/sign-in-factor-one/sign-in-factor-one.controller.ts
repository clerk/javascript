import { useForm } from '../../../components/form';
import type { SignInFactorOneModel } from '../sign-in.model';
import type { SignInFactorOneValues, SignInFactorOneViewProps, SignInResult, SignInScreenFlow } from '../sign-in.types';

export interface SignInFactorOneScreen extends SignInScreenFlow {
  factorOne: SignInFactorOneModel;
  onEditIdentifier: () => void;
}

export function useSignInFactorOneController({
  factorOne,
  isPending,
  globalErrorMessage,
  onSubmit,
  onNext,
  onEditIdentifier,
}: SignInFactorOneScreen): SignInFactorOneViewProps {
  const form = useForm<SignInFactorOneValues, SignInResult>({
    initialValues: { password: '' },
    onSubmit: ({ password }) => {
      onSubmit();
      return factorOne.attempt(password);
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
