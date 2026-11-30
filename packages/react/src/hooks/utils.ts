import { inBrowser } from '@clerk/shared/browser';
import { createCookieHandler } from '@clerk/shared/cookie';
import { ClerkRuntimeError } from '@clerk/shared/error';
import { getCookieSuffix, getSuffixedCookieName } from '@clerk/shared/keys';
import type { InitialState } from '@clerk/shared/types';

import type { IsomorphicClerk } from '../isomorphicClerk';
import { decideSessionCookieToken, type SessionCookieTokenInput } from './sessionCookieToken';

const SESSION_COOKIE_NAME = '__session';

const cookieSuffixes = new WeakMap<IsomorphicClerk, Promise<string | undefined>>();

const getCachedCookieSuffix = (isomorphicClerk: IsomorphicClerk) => {
  let cookieSuffix = cookieSuffixes.get(isomorphicClerk);
  if (!cookieSuffix) {
    cookieSuffix = getCookieSuffix(isomorphicClerk.publishableKey).catch(() => undefined);
    cookieSuffixes.set(isomorphicClerk, cookieSuffix);
  }
  return cookieSuffix;
};

const readSessionCookies = (cookieSuffix: string | undefined): SessionCookieTokenInput['cookies'] => ({
  suffixed: cookieSuffix
    ? createCookieHandler(getSuffixedCookieName(SESSION_COOKIE_NAME, cookieSuffix)).get()
    : undefined,
  unsuffixed: createCookieHandler(SESSION_COOKIE_NAME).get(),
});

/**
 * @internal
 */
const clerkLoaded = (isomorphicClerk: IsomorphicClerk) => {
  return new Promise<void>(resolve => {
    const handler = (status: string) => {
      if (['ready', 'degraded'].includes(status)) {
        resolve();
        isomorphicClerk.off('status', handler);
      }
    };

    // Register the event listener
    isomorphicClerk.on('status', handler, { notify: true });
  });
};

/**
 * @internal
 */
export const createGetToken = (isomorphicClerk: IsomorphicClerk, initialState?: InitialState) => {
  return async (options: any) => {
    if (!inBrowser()) {
      throw new ClerkRuntimeError(
        'useAuth().getToken() can only be used in browser environments. To access auth data server-side, see the Auth object reference doc: https://clerk.com/docs/reference/backend/types/auth-object',
        {
          code: 'clerk_runtime_not_browser',
        },
      );
    }

    if (!isomorphicClerk.loaded && isomorphicClerk.__internal_getOption('experimental')?.tokenFromSessionCookie) {
      const cookieSuffix = await getCachedCookieSuffix(isomorphicClerk);
      if (!isomorphicClerk.loaded) {
        const decision = decideSessionCookieToken({
          options,
          initialState,
          cookies: readSessionCookies(cookieSuffix),
          now: Date.now(),
        });
        if (decision.kind === 'cookie') {
          return decision.token;
        }
      }
    }

    await clerkLoaded(isomorphicClerk);
    if (!isomorphicClerk.session) {
      return null;
    }
    return isomorphicClerk.session.getToken(options);
  };
};

/**
 * @internal
 */
export const createSignOut = (isomorphicClerk: IsomorphicClerk) => {
  return async (...args: any) => {
    await clerkLoaded(isomorphicClerk);
    return isomorphicClerk.signOut(...args);
  };
};
