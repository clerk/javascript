import { isReverificationCancelledError } from '@clerk/shared/error';
import { validate as validateComplexity } from '@clerk/shared/internal/clerk-js/passwords/complexity';
import { createLoadZxcvbn } from '@clerk/shared/internal/clerk-js/passwords/loadZxcvbn';
import { createValidatePasswordStrength } from '@clerk/shared/internal/clerk-js/passwords/strength';
import { buildTaskUrl } from '@clerk/shared/internal/clerk-js/sessionTasks';
import { getIdentifier } from '@clerk/shared/internal/clerk-js/user';
import { logger } from '@clerk/shared/logger';
import { useClerk, useSession, useUser } from '@clerk/shared/react';
import type { DecorateUrl, SessionResource, SessionTask, UserResource } from '@clerk/shared/types';
import { useMemo } from 'react';

import { applicationLogo } from '../../blocks/application-logo';
import type { FieldFeedback } from '../../components/form';
import { FormSubmitError } from '../../components/form';
import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { useErrorText, useLocale, useMessages } from '../../localization';
import { save } from '../../utils/errors';
import { useReverificationFlow } from '../reverification';
import { passwordFormError } from '../user-profile/user-profile-password-section/user-profile-password-errors';
import { passwordFieldFeedback } from '../user-profile/user-profile-password-section/user-profile-password-feedback';
import type {
  TaskResetPasswordModel,
  TaskResetPasswordProps,
  TaskResetPasswordValue,
} from './task-reset-password.types';

export type TaskResetPasswordModelOptions = Pick<TaskResetPasswordProps, 'redirectUrlComplete'> & {
  /**
   * Whether the flow that draws this task in its card also draws the session's next task. When it does, finishing this
   * task leaves the next one to that flow and does not navigate to the next task's URL.
   */
  hostsTask?: (task: SessionTask) => boolean;
};

const TASK_KEY = 'reset-password';
const ABSOLUTE_URL = /^https?:\/\//;

export function useTaskResetPasswordModel(options: TaskResetPasswordModelOptions = {}): TaskResetPasswordModel {
  const clerk = useClerk();
  const { isLoaded: userLoaded, user } = useUser();
  const { isLoaded: sessionLoaded, session } = useSession();
  const environment = useMosaicEnvironment();
  const router = useMosaicRouter();
  const passwordMessages = useMessages('userProfile').password;
  const genericError = useMessages('errors').generic;
  const locale = useLocale();
  const errorText = useErrorText();
  const passwordSettings = environment?.userSettings.passwordSettings;
  const moduleManager = clerk.__internal_moduleManager;
  const validatePassword = useMemo(
    () =>
      async (password: string): Promise<FieldFeedback | undefined> => {
        if (!passwordSettings || !moduleManager) {
          throw new FormSubmitError({ message: genericError });
        }
        const complexity = validateComplexity(password, passwordSettings);
        if (Object.keys(complexity).length > 0 || !passwordSettings.show_zxcvbn) {
          return passwordFieldFeedback({ complexity }, passwordSettings, passwordMessages, locale);
        }
        const { loadZxcvbn } = createLoadZxcvbn(moduleManager);
        const strength = createValidatePasswordStrength(passwordSettings)(await loadZxcvbn())(password);
        return passwordFieldFeedback({ complexity, strength }, passwordSettings, passwordMessages, locale);
      },
    [passwordSettings, moduleManager, passwordMessages, genericError, locale],
  );
  const [updatePassword, reverification] = useReverificationFlow(
    (current: UserResource, value: TaskResetPasswordValue) => current.updatePassword(value),
  );

  if (!userLoaded || !sessionLoaded || !environment) {
    return { status: 'loading' };
  }
  if (!user || !session) {
    return { status: 'unavailable', onLeave: () => void router.navigate(clerk.buildSignInUrl()) };
  }

  const sessionId = session.id;
  const redirectUrlComplete = options.redirectUrlComplete || clerk.buildAfterSignInUrl();
  const task = session.currentTask;

  const continueAfterTask = async (next: SessionResource, decorateUrl: DecorateUrl) => {
    const nextTask = next.currentTask;
    if (nextTask && options.hostsTask?.(nextTask)) {
      return;
    }
    if (nextTask) {
      await router.navigate(
        clerk.__internal_getOption('taskUrls')?.[nextTask.key] ??
          buildTaskUrl(nextTask, { base: clerk.buildSignInUrl() }),
      );
      return;
    }
    const decorated = decorateUrl(redirectUrlComplete);
    if (decorated !== redirectUrlComplete && ABSOLUTE_URL.test(decorated)) {
      router.windowNavigate(decorated);
      return;
    }
    await router.navigate(redirectUrlComplete);
  };

  return {
    status: 'ready',
    userId: user.id,
    sessionId,
    isOnTask: Boolean(task) && (task?.key === TASK_KEY || clerk.__internal_setActiveInProgress),
    onLeave: () => {
      if (environment.isDevelopmentOrStaging()) {
        logger.warnOnce(
          `[Clerk] <TaskResetPassword /> cannot render unless the session's current task is reset-password, so it is redirecting to "${redirectUrlComplete}".`,
        );
      }
      void router.navigate(redirectUrlComplete);
    },
    renderBranding: environment.displayConfig.branded,
    applicationLogo: applicationLogo(environment.displayConfig),
    identifier: getIdentifier(user),
    validatePassword,
    resetPassword: async value => {
      // Clerk resolves the task once the password changes, so a retry after a failed activation only activates.
      if (task?.key === TASK_KEY) {
        try {
          await updatePassword(user, value);
        } catch (error) {
          if (isReverificationCancelledError(error)) {
            throw error;
          }
          throw passwordFormError(
            error,
            false,
            environment.userSettings.passwordSettings,
            passwordMessages,
            locale,
            errorText,
          );
        }
      }
      await save(() =>
        clerk.setActive({
          session: sessionId,
          navigate: ({ session: next, decorateUrl }) => continueAfterTask(next, decorateUrl),
        }),
      );
    },
    reverification,
    onSignOut: () => {
      const otherSessions = (clerk.client?.signedInSessions ?? []).filter(item => item.id !== sessionId);
      return otherSessions.length > 0
        ? clerk.signOut({ sessionId, redirectUrl: clerk.buildAfterMultiSessionSingleSignOutUrl() })
        : clerk.signOut({ redirectUrl: clerk.buildAfterSignOutUrl() });
    },
  };
}
