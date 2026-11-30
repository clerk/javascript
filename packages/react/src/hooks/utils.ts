import { inBrowser } from '@clerk/shared/browser';
import { ClerkRuntimeError } from '@clerk/shared/error';
import type { InitialState } from '@clerk/shared/types';

import type { IsomorphicClerk } from '../isomorphicClerk';
import type * as SessionCookieToken from './sessionCookieToken';

let sessionCookieTokenModule: Promise<typeof SessionCookieToken> | undefined;

const tokenFromSessionCookie = async (...args: Parameters<typeof SessionCookieToken.getSessionCookieToken>) => {
  sessionCookieTokenModule ??= import('./sessionCookieToken');
  try {
    const { getSessionCookieToken } = await sessionCookieTokenModule;
    return await getSessionCookieToken(...args);
  } catch {
    return undefined;
  }
};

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
      const token = await tokenFromSessionCookie(isomorphicClerk, options, initialState);
      if (token) {
        return token;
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
