import { buildTaskUrl } from '@clerk/shared/internal/clerk-js/sessionTasks';
import type { ClerkOptions, LoadedClerk, SessionTask, SetActiveNavigate } from '@clerk/shared/types';

import type { MosaicRouter } from '../hooks/use-mosaic-router';

export const REDIRECT_HOLD_MS = 2000;

const ABSOLUTE_URL = /^https?:\/\//;

export function redirectOptions(clerk: LoadedClerk): ClerkOptions {
  return {
    signInForceRedirectUrl: clerk.__internal_getOption('signInForceRedirectUrl'),
    signInFallbackRedirectUrl: clerk.__internal_getOption('signInFallbackRedirectUrl'),
    signUpForceRedirectUrl: clerk.__internal_getOption('signUpForceRedirectUrl'),
    signUpFallbackRedirectUrl: clerk.__internal_getOption('signUpFallbackRedirectUrl'),
    allowedRedirectOrigins: clerk.__internal_getOption('allowedRedirectOrigins'),
  };
}

export function taskUrlFor(clerk: LoadedClerk, task: SessionTask, signInUrl: string): string {
  return clerk.__internal_getOption('taskUrls')?.[task.key] ?? buildTaskUrl(task, { base: signInUrl });
}

export function navigateAfter(
  router: MosaicRouter,
  destination: string,
  { taskUrl, keepsTask }: { taskUrl: (task: SessionTask) => string; keepsTask: (task: SessionTask) => boolean },
): SetActiveNavigate {
  return async ({ session: created, decorateUrl }) => {
    const task = created.currentTask;
    if (task) {
      if (!keepsTask(task)) {
        await router.navigate(taskUrl(task));
      }
      return;
    }
    const decorated = decorateUrl(destination);
    if (decorated !== destination && ABSOLUTE_URL.test(decorated)) {
      router.windowNavigate(decorated);
      return;
    }
    await router.navigate(destination);
  };
}
