import type { InternalClerkScriptProps } from '@clerk/react/internal';
import { getAutoProxyUrlFromEnvironment } from '@clerk/shared/proxy';
import { isTruthy } from '@clerk/shared/underscore';

import { SDK_METADATA } from '../server/constants';
import type { NextClerkProviderProps } from '../types';

function getPrefetchUIFromEnvAndProps(
  propsPrefetchUI: NextClerkProviderProps['prefetchUI'],
  hasBundledUI: boolean,
  hasCustomUIUrl: boolean,
): boolean | undefined {
  // Props take precedence
  if (propsPrefetchUI === false) {
    return false;
  }

  // Check env var
  if (process.env.NEXT_PUBLIC_CLERK_PREFETCH_UI === 'false') {
    return false;
  }

  if (hasBundledUI && !hasCustomUIUrl) {
    return false;
  }

  return undefined;
}

// @ts-ignore - https://github.com/microsoft/TypeScript/issues/47663
export const mergeNextClerkPropsWithEnv = (
  props: Omit<NextClerkProviderProps, 'children'> & InternalClerkScriptProps,
): any => {
  const publishableKey = props.publishableKey || process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || '';
  const proxyUrl = props.proxyUrl || process.env.NEXT_PUBLIC_CLERK_PROXY_URL || '';
  const domain = props.domain || process.env.NEXT_PUBLIC_CLERK_DOMAIN || '';
  const clerkUIUrl = props.__internal_clerkUIUrl || process.env.NEXT_PUBLIC_CLERK_UI_URL;

  return {
    ...props,
    publishableKey,
    __internal_clerkJSUrl: props.__internal_clerkJSUrl || process.env.NEXT_PUBLIC_CLERK_JS_URL,
    __internal_clerkJSVersion: props.__internal_clerkJSVersion || process.env.NEXT_PUBLIC_CLERK_JS_VERSION,
    __internal_clerkUIUrl: clerkUIUrl,
    __internal_clerkUIVersion: props.__internal_clerkUIVersion || process.env.NEXT_PUBLIC_CLERK_UI_VERSION,
    prefetchUI: getPrefetchUIFromEnvAndProps(props.prefetchUI, Boolean(props.ui), Boolean(clerkUIUrl)),
    proxyUrl:
      proxyUrl ||
      getAutoProxyUrlFromEnvironment({
        hasDomain: !!domain,
        hasProxyUrl: !!proxyUrl,
        publishableKey,
      }),
    domain,
    isSatellite: props.isSatellite || isTruthy(process.env.NEXT_PUBLIC_CLERK_IS_SATELLITE),
    signInUrl: props.signInUrl || process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL || '',
    signUpUrl: props.signUpUrl || process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL || '',
    signInForceRedirectUrl:
      props.signInForceRedirectUrl || process.env.NEXT_PUBLIC_CLERK_SIGN_IN_FORCE_REDIRECT_URL || '',
    signUpForceRedirectUrl:
      props.signUpForceRedirectUrl || process.env.NEXT_PUBLIC_CLERK_SIGN_UP_FORCE_REDIRECT_URL || '',
    signInFallbackRedirectUrl:
      props.signInFallbackRedirectUrl || process.env.NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL || '',
    signUpFallbackRedirectUrl:
      props.signUpFallbackRedirectUrl || process.env.NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL || '',
    newSubscriptionRedirectUrl:
      props.newSubscriptionRedirectUrl || process.env.NEXT_PUBLIC_CLERK_CHECKOUT_CONTINUE_URL || '',
    telemetry: props.telemetry ?? {
      disabled: isTruthy(process.env.NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED),
      debug: isTruthy(process.env.NEXT_PUBLIC_CLERK_TELEMETRY_DEBUG),
    },
    sdkMetadata: SDK_METADATA,
    unsafe_disableDevelopmentModeConsoleWarning: isTruthy(
      process.env.NEXT_PUBLIC_CLERK_UNSAFE_DISABLE_DEVELOPMENT_MODE_CONSOLE_WARNING,
    ),
  };
};
