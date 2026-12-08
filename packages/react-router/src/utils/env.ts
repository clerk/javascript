import { getEnvVariable } from '@clerk/shared/getEnvVariable';
import { isTruthy } from '@clerk/shared/underscore';

const readPublicEnvVariables = (context: object | undefined) => {
  const getValue = (name: string): string => {
    return (
      getEnvVariable(`VITE_${name}`, context as Record<string, any>) ||
      getEnvVariable(name, context as Record<string, any>)
    );
  };

  return {
    publishableKey: getValue('CLERK_PUBLISHABLE_KEY'),
    domain: getValue('CLERK_DOMAIN'),
    isSatellite: isTruthy(getValue('CLERK_IS_SATELLITE')),
    proxyUrl: getValue('CLERK_PROXY_URL'),
    signInUrl: getValue('CLERK_SIGN_IN_URL'),
    signUpUrl: getValue('CLERK_SIGN_UP_URL'),
    clerkJsUrl: getValue('CLERK_JS_URL'),
    clerkJsVersion: getValue('CLERK_JS_VERSION'),
    clerkUIUrl: getValue('CLERK_UI_URL'),
    clerkUIVersion: getValue('CLERK_UI_VERSION'),
    prefetchUI: getValue('CLERK_PREFETCH_UI') === 'false' ? false : undefined,
    telemetryDisabled: isTruthy(getValue('CLERK_TELEMETRY_DISABLED')),
    telemetryDebug: isTruthy(getValue('CLERK_TELEMETRY_DEBUG')),
    unsafeDisableDevelopmentModeConsoleWarning: isTruthy(
      getValue('CLERK_UNSAFE_DISABLE_DEVELOPMENT_MODE_CONSOLE_WARNING'),
    ),
    signInForceRedirectUrl: getValue('CLERK_SIGN_IN_FORCE_REDIRECT_URL'),
    signUpForceRedirectUrl: getValue('CLERK_SIGN_UP_FORCE_REDIRECT_URL'),
    signInFallbackRedirectUrl: getValue('CLERK_SIGN_IN_FALLBACK_REDIRECT_URL'),
    signUpFallbackRedirectUrl: getValue('CLERK_SIGN_UP_FALLBACK_REDIRECT_URL'),
  };
};

type PublicEnvVariables = ReturnType<typeof readPublicEnvVariables>;

const publicEnvVariablesByContext = new WeakMap<object, PublicEnvVariables>();

export const getPublicEnvVariables = (context: object | undefined): PublicEnvVariables => {
  if (!context) {
    return readPublicEnvVariables(context);
  }

  let env = publicEnvVariablesByContext.get(context);
  if (!env) {
    env = readPublicEnvVariables(context);
    publicEnvVariablesByContext.set(context, env);
  }
  return env;
};
