import type { InternalClerkScriptProps } from '@clerk/shared/types';

import { getPublicEnvVariables } from '../utils/env';
import type { TanstackStartClerkProviderProps } from './types';

type TanStackProviderAndInitialProps = Omit<TanstackStartClerkProviderProps, 'children'>;

export const pickFromClerkInitState = (
  clerkInitState: any,
): TanStackProviderAndInitialProps &
  InternalClerkScriptProps & {
    clerkSsrState: any;
  } => {
  const {
    __clerk_ssr_state,
    __publishableKey,
    __proxyUrl,
    __domain,
    __isSatellite,
    __signInUrl,
    __signUpUrl,
    __clerkJSUrl,
    __clerkJSVersion,
    __clerkUIUrl,
    __clerkUIVersion,
    __telemetryDisabled,
    __telemetryDebug,
    __unsafeDisableDevelopmentModeConsoleWarning,
    __signInForceRedirectUrl,
    __signUpForceRedirectUrl,
    __signInFallbackRedirectUrl,
    __signUpFallbackRedirectUrl,
    __prefetchUI,
  } = clerkInitState || {};

  return {
    clerkSsrState: __clerk_ssr_state,
    publishableKey: __publishableKey,
    proxyUrl: __proxyUrl,
    domain: __domain,
    isSatellite: !!__isSatellite,
    signInUrl: __signInUrl,
    signUpUrl: __signUpUrl,
    __internal_clerkJSUrl: __clerkJSUrl,
    __internal_clerkJSVersion: __clerkJSVersion,
    __internal_clerkUIUrl: __clerkUIUrl,
    __internal_clerkUIVersion: __clerkUIVersion,
    prefetchUI: __prefetchUI,
    telemetry: {
      disabled: __telemetryDisabled,
      debug: __telemetryDebug,
    },
    unsafe_disableDevelopmentModeConsoleWarning: __unsafeDisableDevelopmentModeConsoleWarning,
    signInForceRedirectUrl: __signInForceRedirectUrl,
    signUpForceRedirectUrl: __signUpForceRedirectUrl,
    signInFallbackRedirectUrl: __signInFallbackRedirectUrl,
    signUpFallbackRedirectUrl: __signUpFallbackRedirectUrl,
  };
};

export const mergeWithPublicEnvs = (restInitState: any) => {
  const envVars = getPublicEnvVariables();
  return {
    ...restInitState,
    publishableKey: restInitState.publishableKey || envVars.publishableKey,
    domain: restInitState.domain || envVars.domain,
    isSatellite: restInitState.isSatellite || envVars.isSatellite,
    signInUrl: restInitState.signInUrl || envVars.signInUrl,
    signUpUrl: restInitState.signUpUrl || envVars.signUpUrl,
    __internal_clerkJSUrl: restInitState.__internal_clerkJSUrl || envVars.clerkJsUrl,
    __internal_clerkJSVersion: restInitState.__internal_clerkJSVersion || envVars.clerkJsVersion,
    __internal_clerkUIUrl: restInitState.__internal_clerkUIUrl || envVars.clerkUIUrl,
    __internal_clerkUIVersion: restInitState.__internal_clerkUIVersion || envVars.clerkUIVersion,
    signInForceRedirectUrl: restInitState.signInForceRedirectUrl,
    prefetchUI: restInitState.prefetchUI ?? envVars.prefetchUI,
    unsafe_disableDevelopmentModeConsoleWarning:
      restInitState.unsafe_disableDevelopmentModeConsoleWarning ?? envVars.unsafeDisableDevelopmentModeConsoleWarning,
  };
};

/**
 * Converts a same-origin Clerk navigation target into a relative TanStack Router `href`,
 * or returns `undefined` for any other origin (including custom-scheme deep links).
 *
 * Navigating with `href` lets the router parse the query string with the app's own
 * `parseSearch`, exactly as it would for a URL loaded in the address bar. Passing a
 * `search` object of strings instead makes the default serializer JSON-quote values
 * that look like JSON (`?a=1` becomes `?a=%221%22`), and passing the query inside
 * `to` is not parsed at all. Values the app's serializer does not round-trip exactly
 * (for example a 20-digit number) change the same way they would on a full page load.
 */
export function toNavigationHref(to: string, baseUrl: string): string | undefined {
  const url = new URL(to, baseUrl);
  if (url.origin !== new URL(baseUrl).origin) {
    return undefined;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

type ClerkRouterMetadata = { windowNavigate: (to: URL | string) => void };
type NavigateWithHref = (options: { href: string; replace: boolean }) => unknown;

export function createClerkRouterFn(
  getNavigate: () => NavigateWithHref | undefined,
  replace: boolean,
): (to: string, metadata?: ClerkRouterMetadata) => unknown {
  return (to, metadata) => {
    const href = toNavigationHref(to, window.location.origin);
    if (href === undefined) {
      return metadata?.windowNavigate(to);
    }
    return getNavigate()?.({ href, replace });
  };
}
