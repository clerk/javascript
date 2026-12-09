import type { TaskResetPasswordReadyModel } from '@clerk/mosaic/features/task-reset-password/task-reset-password.controller';
import { useTaskResetPasswordController } from '@clerk/mosaic/features/task-reset-password/task-reset-password.controller';
import type { TaskResetPasswordValues } from '@clerk/mosaic/features/task-reset-password/task-reset-password.types';
import { TaskResetPasswordView } from '@clerk/mosaic/features/task-reset-password/task-reset-password.view';
import { passwordFormError } from '@clerk/mosaic/features/user-profile/user-profile-password-section/user-profile-password-errors';
import { passwordFieldFeedback } from '@clerk/mosaic/features/user-profile/user-profile-password-section/user-profile-password-feedback';
import { useErrorText, useLocale, useMessages } from '@clerk/mosaic/localization';
import { ClerkAPIResponseError } from '@clerk/shared/error';
import { validate as validateComplexity } from '@clerk/shared/internal/clerk-js/passwords/complexity';
import type { PasswordSettingsData } from '@clerk/shared/types';
import { useEffect, useMemo, useRef } from 'react';

import type { StoryMeta } from '@/lib/types';

import { idleReverification } from './fixtures/reverification';

export { default as __source } from './task-reset-password.stories?raw';

export const meta: StoryMeta = {
  group: 'Misc',
  title: 'TaskResetPassword',
  label: 'Task: reset password',
  status: 'wip',
  source: 'packages/mosaic/src/features/task-reset-password/task-reset-password.tsx',
};

const settleAfter = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

const passwordSettings = {
  allowed_special_characters: '',
  disable_hibp: false,
  min_length: 8,
  max_length: 72,
  require_special_char: false,
  require_numbers: false,
  require_uppercase: false,
  require_lowercase: false,
  show_zxcvbn: false,
  min_zxcvbn_strength: 0,
} satisfies PasswordSettingsData;

const pwnedError = () =>
  new ClerkAPIResponseError('Password has been found in an online data breach.', {
    status: 422,
    data: [
      {
        code: 'form_password_pwned',
        message: 'Password has been found in an online data breach.',
        long_message:
          'Password has been found in an online data breach. For account safety, please use a different password.',
        meta: { param_name: 'new_password' },
      },
    ],
  });

interface HarnessProps {
  newPassword?: string;
  confirmPassword?: string;
  touched?: readonly (keyof TaskResetPasswordValues)[];
  rejectWith?: () => unknown;
  submit?: boolean;
}

function useFakeModel({ rejectWith }: HarnessProps): TaskResetPasswordReadyModel {
  const passwordMessages = useMessages('userProfile').password;
  const locale = useLocale();
  const errorText = useErrorText();

  return useMemo(
    (): TaskResetPasswordReadyModel => ({
      status: 'ready',
      userId: 'user_1',
      sessionId: 'sess_1',
      isOnTask: true,
      onLeave: () => {},
      renderBranding: true,
      identifier: 'alex@example.com',
      validatePassword: password =>
        Promise.resolve(
          passwordFieldFeedback(
            { complexity: validateComplexity(password, passwordSettings) },
            passwordSettings,
            passwordMessages,
            locale,
          ),
        ),
      resetPassword: async () => {
        await settleAfter(800);
        if (rejectWith) {
          throw passwordFormError(rejectWith(), false, passwordSettings, passwordMessages, locale, errorText);
        }
      },
      reverification: idleReverification,
      onSignOut: () => settleAfter(500),
    }),
    [rejectWith, passwordMessages, locale, errorText],
  );
}

function TaskResetPasswordHarness(props: HarnessProps) {
  const controller = useTaskResetPasswordController(useFakeModel(props));
  const { form } = controller;
  const prefilled = useRef(false);

  useEffect(() => {
    if (prefilled.current) {
      return;
    }
    prefilled.current = true;
    form.setValue('newPassword', props.newPassword ?? '');
    form.setValue('confirmPassword', props.confirmPassword ?? '');
    for (const name of props.touched ?? []) {
      form.touch(name);
    }
    if (props.submit) {
      form.submit();
    }
  }, [form, props.newPassword, props.confirmPassword, props.touched, props.submit]);

  return <TaskResetPasswordView {...controller} />;
}

export function Default(_args: Record<string, unknown>) {
  return <TaskResetPasswordHarness />;
}

export function PasswordMismatch(_args: Record<string, unknown>) {
  return (
    <TaskResetPasswordHarness
      newPassword='harbor-lantern-42'
      confirmPassword='harbor-lantern-24'
      touched={['newPassword', 'confirmPassword']}
    />
  );
}

export function WeakPassword(_args: Record<string, unknown>) {
  return (
    <TaskResetPasswordHarness
      newPassword='abc'
      touched={['newPassword']}
    />
  );
}

export function PwnedPassword(_args: Record<string, unknown>) {
  return (
    <TaskResetPasswordHarness
      newPassword='password123'
      confirmPassword='password123'
      rejectWith={pwnedError}
      submit
    />
  );
}
