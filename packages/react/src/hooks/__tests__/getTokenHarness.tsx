import { createClerkEventBus } from '@clerk/shared/clerkEventBus';
import { ClerkInstanceContext, InitialStateProvider } from '@clerk/shared/react';
import type { ClerkOptions, InitialState, LoadedClerk } from '@clerk/shared/types';
import { createDeferredPromise } from '@clerk/shared/utils';
import { renderHook } from '@testing-library/react';
import React from 'react';
import { vi } from 'vitest';

import { IsomorphicClerk } from '../../isomorphicClerk';
import { useAuth } from '../useAuth';

const PUBLISHABLE_KEY = 'pk_test_Y2xlcmsuY2xlcmsuZGV2JA';
export const SUFFIXED_SESSION_COOKIE = '__session_QvfNY2dr';
export const SESSION_COOKIE = '__session';

const base64Url = (value: string) => btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const sessionJwt = (claims: Record<string, unknown> = {}) =>
  [
    base64Url(JSON.stringify({ alg: 'RS256' })),
    base64Url(JSON.stringify({ sid: 'sess_page', sub: 'user_1', v: 2, exp: Date.now() / 1000 + 60, ...claims })),
    'signature',
  ].join('.');

export const signedInState = {
  sessionId: 'sess_page',
  sessionStatus: 'active',
  userId: 'user_1',
  sessionClaims: { sid: 'sess_page', sub: 'user_1' },
} as unknown as InitialState;

export const setCookie = (name: string, value: string) => {
  document.cookie = `${name}=${value}; path=/`;
};

export const clearCookies = () => {
  for (const cookie of document.cookie.split('; ')) {
    document.cookie = `${cookie.split('=')[0]}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  }
};

export const waitForPendingWork = () => new Promise(resolve => setTimeout(resolve, 50));

export const setup = ({
  experimental,
  initialState = signedInState,
}: {
  experimental?: ClerkOptions['experimental'];
  initialState?: InitialState;
} = {}) => {
  const eventBus = createClerkEventBus();
  const loading = createDeferredPromise();
  const sessionGetToken = vi.fn().mockResolvedValue('token-from-clerk-js');
  const clerkJs = {
    loaded: false,
    status: 'loading',
    session: undefined as { getToken: typeof sessionGetToken } | null | undefined,
    load: vi.fn(() => loading.promise),
    addListener: vi.fn(() => () => {}),
    on: eventBus.on,
    off: eventBus.off,
  };
  const isomorphicClerk = new IsomorphicClerk({
    publishableKey: PUBLISHABLE_KEY,
    Clerk: clerkJs as any,
    experimental,
  });

  const finishLoading = ({ signedIn = true }: { signedIn?: boolean } = {}) => {
    clerkJs.session = signedIn ? { getToken: sessionGetToken } : null;
    clerkJs.loaded = true;
    clerkJs.status = 'ready';
    eventBus.emit('status', 'ready');
    loading.resolve(undefined);
  };

  const renderUseAuth = () =>
    renderHook(() => useAuth(), {
      wrapper: ({ children }) => (
        <ClerkInstanceContext.Provider value={{ value: isomorphicClerk as unknown as LoadedClerk }}>
          <InitialStateProvider initialState={initialState}>{children}</InitialStateProvider>
        </ClerkInstanceContext.Provider>
      ),
    });

  return { isomorphicClerk, sessionGetToken, finishLoading, renderUseAuth, ...renderUseAuth() };
};

export const settlement = (promise: Promise<string | null>) => {
  const settled = vi.fn();
  void promise.then(settled, settled);
  return settled;
};

export const resetGetTokenHarness = () => {
  clearCookies();
  IsomorphicClerk.clearInstance();
  delete (globalThis as any).Clerk;
  vi.restoreAllMocks();
};
