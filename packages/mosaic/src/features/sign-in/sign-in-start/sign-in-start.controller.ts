import { useForm } from '../../../components/form';
import type { SignInStartModel } from '../sign-in.model';
import type { SignInResult, SignInStartFlow, SignInStartValues, SignInStartViewProps } from '../sign-in.types';

export interface SignInStartScreen extends SignInStartFlow {
  start: SignInStartModel;
  applicationName: string;
}

export function useSignInStartController({
  start,
  applicationName,
  isPending,
  globalErrorMessage,
  pendingProviderId,
  onSelectProvider,
  onSubmit,
  onNext,
}: SignInStartScreen): SignInStartViewProps {
  const form = useForm<SignInStartValues, SignInResult>({
    initialValues: { identifier: '' },
    onSubmit: ({ identifier }) => {
      onSubmit();
      return start.create(identifier);
    },
    onSuccess: onNext,
  });

  const isDisabled = form.isSubmitting || isPending;

  return {
    applicationName,
    identifierField: start.identifierField,
    form,
    isPending: isDisabled && !pendingProviderId,
    isDisabled,
    providers: start.providers,
    pendingProviderId,
    onSelectProvider: id => {
      form.reset(values => values);
      onSelectProvider(id);
    },
    globalErrorMessage: form.error ?? globalErrorMessage,
    onSignUp: start.signUp,
    onJoinWaitlist: start.joinWaitlist,
  };
}
