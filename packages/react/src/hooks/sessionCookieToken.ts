import { createCookieHandler } from '@clerk/shared/cookie';
import { getCookieSuffix, getSuffixedCookieName } from '@clerk/shared/cookieSuffix';
import { urlDecodeB64 } from '@clerk/shared/internal/clerk-js/encoders';
import { __experimental_JWTPayloadToAuthObjectProperties } from '@clerk/shared/jwtPayloadParser';
import type { GetTokenOptions, InitialState, JwtPayload } from '@clerk/shared/types';

import type { IsomorphicClerk } from '../isomorphicClerk';

const MIN_REMAINING_MS = 10_000;
const SESSION_COOKIE_NAME = '__session';

export type SessionCookieTokenWaitReason =
  | 'template-requested'
  | 'organization-requested'
  | 'skip-cache-requested'
  | 'no-initial-session'
  | 'initial-session-pending'
  | 'no-cookie'
  | 'undecodable-cookie'
  | 'session-mismatch'
  | 'organization-mismatch'
  | 'token-pending'
  | 'token-expiring';

export type SessionCookieTokenDecision =
  | { kind: 'cookie'; token: string }
  | { kind: 'wait'; reason: SessionCookieTokenWaitReason };

export type SessionCookieTokenInput = {
  options: GetTokenOptions | undefined;
  initialState: Pick<InitialState, 'sessionId' | 'orgId' | 'sessionStatus'> | undefined;
  cookies: { suffixed: string | undefined; unsuffixed: string | undefined };
  now: number;
};

const wait = (reason: SessionCookieTokenWaitReason): SessionCookieTokenDecision => ({ kind: 'wait', reason });

type CookieToken = {
  sessionId: string | undefined;
  orgId: string | undefined;
  sessionStatus: string | null;
  expiresAt: number;
};

const parseCookieToken = (token: string): CookieToken | undefined => {
  const [header, payload, signature, ...rest] = token.split('.');
  if (!header || !payload || !signature || rest.length > 0) {
    return undefined;
  }
  try {
    const claims = JSON.parse(urlDecodeB64(payload)) as JwtPayload | null;
    if (typeof claims?.exp !== 'number') {
      return undefined;
    }
    const { sessionId, orgId, sessionStatus } = __experimental_JWTPayloadToAuthObjectProperties(claims);
    return { sessionId, orgId, sessionStatus, expiresAt: claims.exp * 1000 };
  } catch {
    return undefined;
  }
};

export const decideSessionCookieToken = ({
  options,
  initialState,
  cookies,
  now,
}: SessionCookieTokenInput): SessionCookieTokenDecision => {
  if (options?.template) {
    return wait('template-requested');
  }
  if (options?.organizationId) {
    return wait('organization-requested');
  }
  if (options?.skipCache) {
    return wait('skip-cache-requested');
  }
  if (!initialState?.sessionId) {
    return wait('no-initial-session');
  }
  if (initialState.sessionStatus === 'pending') {
    return wait('initial-session-pending');
  }

  const token = cookies.suffixed || cookies.unsuffixed;
  if (!token) {
    return wait('no-cookie');
  }
  const cookieToken = parseCookieToken(token);
  if (!cookieToken) {
    return wait('undecodable-cookie');
  }

  if (cookieToken.sessionId !== initialState.sessionId) {
    return wait('session-mismatch');
  }
  if ((cookieToken.orgId ?? null) !== (initialState.orgId ?? null)) {
    return wait('organization-mismatch');
  }
  if (cookieToken.sessionStatus === 'pending') {
    return wait('token-pending');
  }
  if (cookieToken.expiresAt - now < MIN_REMAINING_MS) {
    return wait('token-expiring');
  }

  return { kind: 'cookie', token };
};

type CookieTokenClerk = Pick<IsomorphicClerk, 'loaded' | 'publishableKey'>;

const cookieSuffixes = new WeakMap<CookieTokenClerk, Promise<string | undefined>>();

const getCachedCookieSuffix = (clerk: CookieTokenClerk) => {
  let cookieSuffix = cookieSuffixes.get(clerk);
  if (!cookieSuffix) {
    cookieSuffix = getCookieSuffix(clerk.publishableKey).catch(() => undefined);
    cookieSuffixes.set(clerk, cookieSuffix);
  }
  return cookieSuffix;
};

const readSessionCookies = (cookieSuffix: string | undefined): SessionCookieTokenInput['cookies'] => ({
  suffixed: cookieSuffix
    ? createCookieHandler(getSuffixedCookieName(SESSION_COOKIE_NAME, cookieSuffix)).get()
    : undefined,
  unsuffixed: createCookieHandler(SESSION_COOKIE_NAME).get(),
});

export const getSessionCookieToken = async (
  clerk: CookieTokenClerk,
  options: SessionCookieTokenInput['options'],
  initialState: SessionCookieTokenInput['initialState'],
): Promise<string | undefined> => {
  const cookieSuffix = await getCachedCookieSuffix(clerk);
  if (clerk.loaded) {
    return undefined;
  }
  const decision = decideSessionCookieToken({
    options,
    initialState,
    cookies: readSessionCookies(cookieSuffix),
    now: Date.now(),
  });
  return decision.kind === 'cookie' ? decision.token : undefined;
};
