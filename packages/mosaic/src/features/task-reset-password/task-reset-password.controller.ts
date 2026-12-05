import { DEBOUNCE_MS } from '@clerk/shared/internal/clerk-js/constants';

import type { FieldFeedback } from '../../components/form';
import { useForm } from '../../components/form';
import { useDebouncedAsync } from '../../hooks/use-debounced-async';
import { usePendingAction } from '../../hooks/use-pending-action';
import { useMessages } from '../../localization';
import type { TaskResetPasswordModel, TaskResetPasswordValues } from './task-reset-password.types';
import type { TaskResetPasswordViewProps } from './task-reset-password.view';

export type TaskResetPasswordReadyModel = Extract<TaskResetPasswordModel, { status: 'ready' }>;

const initialValues: TaskResetPasswordValues = {
  newPassword: '',
  confirmPassword: '',
  signOutOfOtherSessions: true,
};

export function useTaskResetPasswordController(model: TaskResetPasswordReadyModel): TaskResetPasswordViewProps {
  const m = useMessages('taskResetPassword');
  const genericError = useMessages('errors').generic;
  const signOut = usePendingAction<'signOut'>();
  const form = useForm({
    initialValues,
    fields: {
      confirmPassword: {
        validate: (value, values) => {
          if (value !== values.newPassword) {
            return { type: 'error', message: m.errors.mismatch };
          }
          return value ? { type: 'success', message: m.passwordsMatch } : undefined;
        },
      },
    },
    canSubmit: values => values.newPassword !== '',
    onSubmit: values =>
      model.resetPassword({
        newPassword: values.newPassword,
        signOutOfOtherSessions: values.signOutOfOtherSessions,
      }),
  });

  const password = form.values.newPassword;
  const strength = useDebouncedAsync(password, value => model.validatePassword(value), {
    delayMs: DEBOUNCE_MS,
    enabled: password !== '' || form.fields.newPassword.touched,
  });
  const passwordFeedback: FieldFeedback | undefined = strength.isError
    ? { type: 'error', message: genericError }
    : strength.data;

  return {
    step: form.isSubmitting && model.reverification.visible ? 'verify' : 'reset',
    renderBranding: model.renderBranding,
    applicationLogo: model.applicationLogo,
    identifier: model.identifier,
    form,
    passwordFeedback,
    reverification: model.reverification,
    signOut: {
      onSignOut: () => void signOut.run('signOut', model.onSignOut),
      isDisabled: form.isSubmitting || signOut.isPending,
      errorMessage: signOut.error,
    },
  };
}
