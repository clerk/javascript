import type { AuthObject } from '@clerk/backend';
import { createClerkClient } from '@clerk/backend';
import type { AuthenticateRequestOptions, AuthOptions, GetAuthFnNoRequest } from '@clerk/backend/internal';
import { getAuthObjectForAcceptedToken } from '@clerk/backend/internal';
import { clerkFrontendApiProxy, DEFAULT_PROXY_PATH, matchProxyPath, stripTrailingSlashes } from '@clerk/backend/proxy';
import { isTruthy } from '@clerk/shared/underscore';
import type { MiddlewareHandler } from 'hono';
import { env } from 'hono/adapter';

import type { FrontendApiProxyOptions } from './types';

type ClerkEnv = {
  CLERK_SECRET_KEY: string;
  CLERK_PUBLISHABLE_KEY: string;
  CLERK_MACHINE_SECRET_KEY?: string;
  CLERK_API_URL?: string;
  CLERK_API_VERSION?: string;
  CLERK_JWT_KEY?: string;
  CLERK_DOMAIN?: string;
  CLERK_PROXY_URL?: string;
  CLERK_IS_SATELLITE?: string;
  CLERK_SIGN_IN_URL?: string;
  CLERK_TELEMETRY_DISABLED?: string;
  CLERK_TELEMETRY_DEBUG?: string;
  NODE_ENV?: string;
};

export type ClerkMiddlewareOptions = Omit<AuthenticateRequestOptions, 'acceptsToken'> & {
  frontendApiProxy?: FrontendApiProxyOptions;
};

/**
 * Clerk middleware for Hono that authenticates requests and attaches
 * auth data to the Hono context.
 *
 * @example
 * ```ts
 * import { Hono } from 'hono';
 * import { clerkMiddleware, getAuth } from '@clerk/hono';
 *
 * const app = new Hono();
 * app.use('*', clerkMiddleware());
 *
 * app.get('/', (c) => {
 *   const { userId } = getAuth(c);
 *   return c.json({ userId });
 * });
 * ```
 */
export const clerkMiddleware = (options?: ClerkMiddlewareOptions): MiddlewareHandler => {
  return async (c, next) => {
    const clerkEnv = env<ClerkEnv>(c);
    const {
      secretKey = clerkEnv.CLERK_SECRET_KEY || '',
      publishableKey = clerkEnv.CLERK_PUBLISHABLE_KEY || '',
      machineSecretKey = clerkEnv.CLERK_MACHINE_SECRET_KEY || '',
      apiUrl = clerkEnv.CLERK_API_URL,
      apiVersion = clerkEnv.CLERK_API_VERSION,
      jwtKey = clerkEnv.CLERK_JWT_KEY,
      domain = clerkEnv.CLERK_DOMAIN,
      proxyUrl = clerkEnv.CLERK_PROXY_URL,
      isSatellite = isTruthy(clerkEnv.CLERK_IS_SATELLITE),
      signInUrl = clerkEnv.CLERK_SIGN_IN_URL,
      frontendApiProxy,
      ...rest
    } = options || {};

    if (!secretKey) {
      throw new Error(
        'Clerk: Missing Secret Key. Set CLERK_SECRET_KEY in your environment or pass secretKey to clerkMiddleware().',
      );
    }

    if (!publishableKey) {
      throw new Error(
        'Clerk: Missing Publishable Key. Set CLERK_PUBLISHABLE_KEY in your environment or pass publishableKey to clerkMiddleware().',
      );
    }

    // Handle Frontend API proxy requests and auto-derive proxyUrl
    let derivedProxyUrl = proxyUrl;
    if (frontendApiProxy) {
      const proxyPath = stripTrailingSlashes(frontendApiProxy.path ?? DEFAULT_PROXY_PATH) || DEFAULT_PROXY_PATH;
      const requestUrl = new URL(c.req.url);
      const isEnabled =
        typeof frontendApiProxy.enabled === 'function'
          ? frontendApiProxy.enabled(requestUrl)
          : frontendApiProxy.enabled;

      if (isEnabled) {
        if (matchProxyPath(c.req.raw, { proxyPath })) {
          return clerkFrontendApiProxy(c.req.raw, {
            proxyPath,
            publishableKey,
            secretKey,
          });
        }

        if (!derivedProxyUrl) {
          derivedProxyUrl = proxyPath;
        }
      }
    }

    const clerkClient = createClerkClient({
      ...rest,
      apiUrl,
      apiVersion,
      secretKey,
      publishableKey,
      machineSecretKey,
      jwtKey,
      domain,
      proxyUrl: derivedProxyUrl,
      isSatellite,
      userAgent: `${PACKAGE_NAME}@${PACKAGE_VERSION}`,
      sdkMetadata: { name: PACKAGE_NAME, version: PACKAGE_VERSION, environment: clerkEnv.NODE_ENV },
      telemetry: {
        disabled: isTruthy(clerkEnv.CLERK_TELEMETRY_DISABLED),
        debug: isTruthy(clerkEnv.CLERK_TELEMETRY_DEBUG),
      },
    });

    const requestState = await clerkClient.authenticateRequest(c.req.raw, {
      ...rest,
      secretKey,
      publishableKey,
      machineSecretKey,
      jwtKey,
      domain,
      proxyUrl: derivedProxyUrl,
      isSatellite,
      signInUrl,
      acceptsToken: 'any',
    });

    if (requestState.headers) {
      requestState.headers.forEach((value, key) => {
        c.res.headers.append(key, value);
      });

      const locationHeader = requestState.headers.get('location');

      if (locationHeader) {
        return c.redirect(locationHeader, 307);
      } else if (requestState.status === 'handshake') {
        throw new Error('Clerk: Unexpected handshake without redirect');
      }
    }

    const authObjectFn = ((authOptions?: AuthOptions) =>
      getAuthObjectForAcceptedToken({
        authObject: requestState.toAuth(authOptions) as AuthObject,
        acceptsToken: authOptions?.acceptsToken,
      })) as GetAuthFnNoRequest;

    c.set('clerkAuth', authObjectFn);
    c.set('clerk', clerkClient);

    await next();
  };
};
