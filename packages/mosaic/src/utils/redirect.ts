import { ClerkRuntimeError } from '@clerk/shared/error';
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

/** What a finished action does to the page. A screen held until the page changes knows from `stay` that none is coming. */
export type Landing = 'leave' | 'stay';

/** Read it before navigating: whether going to `url` leaves the page the browser is on. */
export function landingOf(url: string): Landing {
  const { href } = window.location;
  return new URL(url, href).href === href ? 'stay' : 'leave';
}

/** Signs a pending task's session out, landing where `ui` does. */
export async function signOutOfTask(clerk: LoadedClerk, sessionId: string): Promise<Landing> {
  const hasOtherSessions = (clerk.client?.signedInSessions ?? []).some(({ id }) => id !== sessionId);
  const redirectUrl = hasOtherSessions ? clerk.buildAfterMultiSessionSingleSignOutUrl() : clerk.buildAfterSignOutUrl();
  const landing = landingOf(redirectUrl);
  await clerk.signOut(hasOtherSessions ? { sessionId, redirectUrl } : { redirectUrl });
  return landing;
}

/**
 * Opens a page from `setActive`'s `navigate` callback. clerk-js sets the new session only once that callback resolves,
 * so a navigation that fails is logged: throwing would leave the user with no session. Resolves to whether it opened.
 */
export async function navigateWhileActivating(router: MosaicRouter, to: string): Promise<boolean> {
  try {
    await router.navigate(to);
    return true;
  } catch (error) {
    console.error('[Clerk] Could not open the next page', error);
    return false;
  }
}

/**
 * Activates a session whose card stays up until the next page opens. Rejects once the session is active if that page did
 * not open, so the card can show the error and offer a retry.
 */
export async function activateAndLeave(
  clerk: LoadedClerk,
  session: string,
  leave: (...args: Parameters<SetActiveNavigate>) => Promise<boolean>,
): Promise<void> {
  let opened = true;
  await clerk.setActive({
    session,
    navigate: async params => {
      opened = await leave(params);
    },
  });
  if (!opened) {
    throw new ClerkRuntimeError('The next page could not be opened.', { code: 'navigation_failed' });
  }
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
        await navigateWhileActivating(router, taskUrl(task));
      }
      return;
    }
    const decorated = decorateUrl(destination);
    if (decorated !== destination && ABSOLUTE_URL.test(decorated)) {
      router.windowNavigate(decorated);
      return;
    }
    await navigateWhileActivating(router, destination);
  };
}
