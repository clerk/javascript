import { DEBOUNCE_MS } from '@clerk/shared/internal/clerk-js/constants';

import type { FieldFeedback } from '../../../components/form';
import { useForm } from '../../../components/form';
import { useDebouncedAsync } from '../../../hooks/use-debounced-async';
import { useMessages } from '../../../localization';
import type {
  SignInResetPasswordScreen,
  SignInResetPasswordValues,
  SignInResetPasswordViewProps,
  SignInResult,
} from '../sign-in.types';

const initialValues: SignInResetPasswordValues = { password: '', confirmPassword: '', signOutOfOtherSessions: true };

export function useSignInResetPasswordController({
  resetPassword,
  isPending,
  globalErrorMessage,
  onSubmit,
  onNext,
  onBack,
}: SignInResetPasswordScreen): SignInResetPasswordViewProps {
  const m = useMessages('signIn').resetPassword;
  const genericError = useMessages('errors').generic;
  const form = useForm<SignInResetPasswordValues, SignInResult>({
    initialValues,
    fields: {
      confirmPassword: {
        validate: (value, values) => {
          if (value !== values.password) {
            return { type: 'error', message: m.mismatch };
          }
          return value ? { type: 'success', message: m.passwordsMatch } : undefined;
        },
      },
    },
    canSubmit: values => values.password !== '',
    onSubmit: ({ password, signOutOfOtherSessions }) => {
      onSubmit();
      return resetPassword.resetPassword({ password, signOutOfOtherSessions });
    },
    onSuccess: onNext,
  });
  const password = form.values.password;
  const strength = useDebouncedAsync(password, value => resetPassword.validatePassword(value), {
    delayMs: DEBOUNCE_MS,
    enabled: password !== '' || form.fields.password.touched,
  });
  const passwordFeedback: FieldFeedback | undefined = strength.isError
    ? { type: 'error', message: genericError }
    : strength.data;

  return {
    identifier: resetPassword.identifier,
    form,
    isPending: form.isSubmitting || isPending,
    isRequired: resetPassword.isRequired,
    globalErrorMessage: form.error ?? globalErrorMessage ?? (resetPassword.isRequired ? m.requiredMessage : undefined),
    passwordFeedback,
    onBack,
  };
}
