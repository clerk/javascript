import type { AuthObject, ClerkClient } from '@clerk/backend';
import type {
  AuthenticateRequestOptions,
  AuthOptions,
  ClerkRequest,
  RedirectFun,
  RequestState,
} from '@clerk/backend/internal';
import {
  AuthStatus,
  constants,
  createClerkRequest,
  createRedirect,
  getAuthObjectForAcceptedToken,
  getPoppyResponse,
  signedOutAuthObject,
  TokenType,
} from '@clerk/backend/internal';
import { isDevelopmentFromSecretKey } from '@clerk/shared/keys';
import { handleNetlifyCacheInDevInstance } from '@clerk/shared/netlifyCacheHandler';
import { patchRequest } from '@clerk/shared/patchRequest';
import { isMalformedURLError } from '@clerk/shared/pathMatcher';
import { isHttpOrHttps } from '@clerk/shared/proxy';
import type { PendingSessionOptions } from '@clerk/shared/types';
import { handleValueOrFn } from '@clerk/shared/utils';
import type { APIContext } from 'astro';

import { authAsyncStorage } from '#async-local-storage';

import { canUseKeyless } from '../utils/feature-flags';
import { buildClerkHeadTags } from './build-clerk-head-tags';
import { createClerkClientWithOptions } from './clerk-client';
import { createCurrentUser } from './current-user';
import { getSafeEnv, initCloudflareEnv } from './get-safe-env';
import { createHeadInjector } from './head-injector';
import { resolveKeysWithKeylessFallback } from './keyless/utils';
import { serverRedirectWithAuth } from './server-redirect-with-auth';
import type {
  AstroMiddleware,
  AstroMiddlewareContextParam,
  AstroMiddlewareNextParam,
  AstroMiddlewareReturn,
  AuthFn,
  SessionAuthObjectWithRedirect,
} from './types';
import { isRedirect, setHeader } from './utils';

const CONTROL_FLOW_ERROR = {
  REDIRECT_TO_SIGN_IN: 'CLERK_PROTECT_REDIRECT_TO_SIGN_IN',
};

type ClerkAstroMiddlewareHandler = (
  auth: AuthFn,
  context: AstroMiddlewareContextParam,
  next: AstroMiddlewareNextParam,
) => AstroMiddlewareReturn | undefined;

export type ClerkAstroMiddlewareOptions = AuthenticateRequestOptions;

/**
 * Middleware for Astro that handles authentication and authorization with Clerk.
 */
interface ClerkMiddleware {
  /**
   * @example
   * export default clerkMiddleware((auth, context, next) => { ... }, options);
   */
  (handler: ClerkAstroMiddlewareHandler, options?: ClerkAstroMiddlewareOptions): AstroMiddleware;

  /**
   * @example
   * export default clerkMiddleware(options);
   */
  (options?: ClerkAstroMiddlewareOptions): AstroMiddleware;
}

export const clerkMiddleware: ClerkMiddleware = (...args: unknown[]): any => {
  const [handler, { poppy, ...options }] = parseHandlerAndOptions(args);

  const astroMiddleware: AstroMiddleware = async (context, next) => {
    // if the current page is prerendered, do nothing
    if (isPrerenderedPage(context)) {
      return next();
    }

    await initCloudflareEnv();

    const patchedRequest = patchRequest(context.request);
    const clerkRequest = createClerkRequest(patchedRequest);

    // Resolve keyless URLs per-request in development
    let keylessClaimUrl: string | undefined;
    let keylessApiKeysUrl: string | undefined;
    let keylessOptions = options;

    if (canUseKeyless) {
      try {
        const env = getSafeEnv(context);
        const configuredPublishableKey = options?.publishableKey || env.pk;
        const configuredSecretKey = options?.secretKey || env.sk;

        const keylessResult = await resolveKeysWithKeylessFallback(
          configuredPublishableKey,
          configuredSecretKey,
          context,
        );

        keylessClaimUrl = keylessResult.claimUrl;
        keylessApiKeysUrl = keylessResult.apiKeysUrl;

        // Override keys with keyless values if returned
        if (keylessResult.publishableKey || keylessResult.secretKey) {
          keylessOptions = {
            ...options,
            ...(keylessResult.publishableKey && { publishableKey: keylessResult.publishableKey }),
            ...(keylessResult.secretKey && { secretKey: keylessResult.secretKey }),
          };
        }
      } catch {
        // Silently fail - continue without keyless
      }
    }

    if (poppy) {
      const response = await getPoppyResponse(clerkRequest, poppy, () =>
        createClerkClientWithOptions(context, keylessOptions).artifacts.getPoppyJson(),
      );
      if (response) {
        excludeFromRouteCache(context);
        return response;
      }
    }

    const requestState = await createClerkClientWithOptions(context, keylessOptions).authenticateRequest(
      clerkRequest,
      createAuthenticateRequestOptions(clerkRequest, keylessOptions, context),
    );

    const locationHeader = requestState.headers.get(constants.Headers.Location);
    if (locationHeader) {
      handleNetlifyCacheInDevInstance({
        locationHeader,
        requestStateHeaders: requestState.headers,
        publishableKey: requestState.publishableKey,
      });

      excludeFromRouteCache(context);

      const res = new Response(null, { status: 307, headers: requestState.headers });
      return decorateResponseWithObservabilityHeaders(res, requestState);
    } else if (requestState.status === AuthStatus.Handshake) {
      throw new Error('Clerk: handshake status without redirect');
    }

    if (requestState.isAuthenticated) {
      excludeFromRouteCache(context);
    }

    const authObjectFn = (opts?: PendingSessionOptions) => requestState.toAuth(opts);

    const redirectToSignIn = createMiddlewareRedirectToSignIn(clerkRequest);

    decorateAstroLocal(clerkRequest, authObjectFn, context, requestState);

    // Store keyless data for injection into client
    if (keylessClaimUrl || keylessApiKeysUrl) {
      context.locals.keylessClaimUrl = keylessClaimUrl;
      context.locals.keylessApiKeysUrl = keylessApiKeysUrl;
      // Also store the resolved publishable key so client can use it
      if (keylessOptions?.publishableKey) {
        context.locals.keylessPublishableKey = keylessOptions.publishableKey;
      }
    }

    /**
     * ALS is crucial for guaranteeing SSR in UI frameworks like React.
     * This currently powers the `useAuth()` React hook and any other hook or Component that depends on it.
     */
    const asyncStorageAuthObject =
      authObjectFn().tokenType === TokenType.SessionToken ? authObjectFn() : signedOutAuthObject({});

    const authHandler = (opts?: AuthOptions) => {
      const authObject = getAuthObjectForAcceptedToken({
        authObject: authObjectFn({ treatPendingAsSignedOut: opts?.treatPendingAsSignedOut }),
        acceptsToken: opts?.acceptsToken,
      });

      if (authObject.tokenType === TokenType.SessionToken) {
        return Object.assign(authObject, { redirectToSignIn });
      }

      return authObject;
    };

    return authAsyncStorage.run(asyncStorageAuthObject, async () => {
      /**
       * Generate SSR page
       */
      let handlerResult: Response;
      try {
        handlerResult = (await handler?.(authHandler as AuthFn, context, next)) || (await next());
      } catch (e: any) {
        handlerResult = handleControlFlowErrors(e, clerkRequest, requestState, context);
      }

      if (isClerkRedirect(handlerResult)) {
        excludeFromRouteCache(context);
      }

      if (isRedirect(handlerResult)) {
        return serverRedirectWithAuth(context, clerkRequest, handlerResult, options);
      }

      const response = decorateRequest(context.locals, handlerResult);
      if (requestState.headers) {
        requestState.headers.forEach((value, key) => {
          response.headers.append(key, value);
        });
      }

      return response;
    });
  };

  return astroMiddleware;
};

const ignoreCacheOptions = () => {};

const excludeFromRouteCache = (context: APIContext) => {
  if ('cache' in context && context.cache.enabled) {
    context.cache.set(false);
    context.cache.set = ignoreCacheOptions;
  }
};

const isClerkRedirect = (res: Response) => res.headers.get(constants.Headers.ClerkRedirectTo) === 'true';

const isPrerenderedPage = (context: APIContext) => {
  return 'isPrerendered' in context && context.isPrerendered;
};

// TODO-SHARED: Duplicate from '@clerk/nextjs'
const parseHandlerAndOptions = (args: unknown[]) => {
  return [
    typeof args[0] === 'function' ? args[0] : undefined,
    (args.length === 2 ? args[1] : typeof args[0] === 'function' ? {} : args[0]) || {},
  ] as [ClerkAstroMiddlewareHandler | undefined, ClerkAstroMiddlewareOptions];
};

type AuthenticateRequest = Pick<ClerkClient, 'authenticateRequest'>['authenticateRequest'];

// TODO-SHARED: Duplicate from '@clerk/nextjs'
export const createAuthenticateRequestOptions = (
  clerkRequest: ClerkRequest,
  options: ClerkAstroMiddlewareOptions,
  context: AstroMiddlewareContextParam,
): Parameters<AuthenticateRequest>[1] => {
  return {
    ...options,
    secretKey: options.secretKey || getSafeEnv(context).sk,
    publishableKey: options.publishableKey || getSafeEnv(context).pk,
    jwtKey: options.jwtKey || getSafeEnv(context).jwtKey,
    signInUrl: options.signInUrl || getSafeEnv(context).signInUrl,
    signUpUrl: options.signUpUrl || getSafeEnv(context).signUpUrl,
    ...handleMultiDomainAndProxy(clerkRequest, options, context),
    acceptsToken: 'any',
  };
};

// TODO-SHARED: Duplicate from '@clerk/nextjs'
export const decorateResponseWithObservabilityHeaders = (res: Response, requestState: RequestState): Response => {
  if (requestState.message) {
    res.headers.set(constants.Headers.AuthMessage, encodeURIComponent(requestState.message));
  }
  if (requestState.reason) {
    res.headers.set(constants.Headers.AuthReason, encodeURIComponent(requestState.reason));
  }
  if (requestState.status) {
    res.headers.set(constants.Headers.AuthStatus, encodeURIComponent(requestState.status));
  }
  return res;
};

// TODO-SHARED: Duplicate from '@clerk/nextjs'
export const handleMultiDomainAndProxy = (
  clerkRequest: ClerkRequest,
  opts: AuthenticateRequestOptions,
  context: AstroMiddlewareContextParam,
) => {
  const relativeOrAbsoluteProxyUrl = handleValueOrFn(
    opts?.proxyUrl,
    clerkRequest.clerkUrl,
    getSafeEnv(context).proxyUrl,
  );

  let proxyUrl;
  if (!!relativeOrAbsoluteProxyUrl && !isHttpOrHttps(relativeOrAbsoluteProxyUrl)) {
    proxyUrl = new URL(relativeOrAbsoluteProxyUrl, clerkRequest.clerkUrl).toString();
  } else {
    proxyUrl = relativeOrAbsoluteProxyUrl;
  }

  const isSatellite = handleValueOrFn(opts.isSatellite, new URL(clerkRequest.url), getSafeEnv(context).isSatellite);
  const domain = handleValueOrFn(opts.domain, new URL(clerkRequest.url), getSafeEnv(context).domain);
  const signInUrl = opts?.signInUrl || getSafeEnv(context).signInUrl;

  if (isSatellite && !proxyUrl && !domain) {
    throw new Error(missingDomainAndProxy);
  }

  if (
    isSatellite &&
    !isHttpOrHttps(signInUrl) &&
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    isDevelopmentFromSecretKey(opts.secretKey || getSafeEnv(context).sk!)
  ) {
    throw new Error(missingSignInUrlInDev);
  }

  return {
    proxyUrl,
    isSatellite,
    domain,
  };
};

export const missingDomainAndProxy = `
Missing domain and proxyUrl. A satellite application needs to specify a domain or a proxyUrl.

1) With middleware
   e.g. export default clerkMiddleware({domain:'YOUR_DOMAIN',isSatellite:true});
2) With environment variables e.g.
   PUBLIC_CLERK_DOMAIN='YOUR_DOMAIN'
   PUBLIC_CLERK_IS_SATELLITE='true'
   `;

export const missingSignInUrlInDev = `
Invalid signInUrl. A satellite application requires a signInUrl for development instances.
Check if signInUrl is missing from your configuration or if it is not an absolute URL

1) With middleware
   e.g. export default clerkMiddleware({signInUrl:'SOME_URL', isSatellite:true});
2) With environment variables e.g.
   PUBLIC_CLERK_SIGN_IN_URL='SOME_URL'
   PUBLIC_CLERK_IS_SATELLITE='true'`;

function decorateAstroLocal(
  clerkRequest: ClerkRequest,
  authObjectFn: (opts?: PendingSessionOptions) => AuthObject,
  context: APIContext,
  requestState: RequestState,
) {
  const { reason, message, status, token } = requestState;
  context.locals.authToken = token;
  context.locals.authStatus = status;
  context.locals.authMessage = message;
  context.locals.authReason = reason;
  context.locals.auth = (({ acceptsToken, treatPendingAsSignedOut }: AuthOptions = {}) => {
    const authObject = getAuthObjectForAcceptedToken({
      authObject: authObjectFn({ treatPendingAsSignedOut }),
      acceptsToken,
    });

    if (authObject.tokenType === TokenType.SessionToken) {
      const clerkUrl = clerkRequest.clerkUrl;

      const redirectToSignIn: RedirectFun<Response> = (opts = {}) => {
        const devBrowserToken =
          clerkRequest.clerkUrl.searchParams.get(constants.QueryParameters.DevBrowser) ||
          clerkRequest.cookies.get(constants.Cookies.DevBrowser);

        return createRedirect({
          redirectAdapter,
          devBrowserToken: devBrowserToken,
          baseUrl: clerkUrl.toString(),
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          publishableKey: getSafeEnv(context).pk!,
          signInUrl: requestState.signInUrl,
          signUpUrl: requestState.signUpUrl,
          sessionStatus: requestState.toAuth()?.sessionStatus,
          isSatellite: requestState.isSatellite,
        }).redirectToSignIn({
          returnBackUrl: opts.returnBackUrl === null ? '' : opts.returnBackUrl || clerkUrl.toString(),
        });
      };

      return Object.assign(authObject, { redirectToSignIn });
    }

    return authObject;
  }) as AuthFn;

  context.locals.currentUser = createCurrentUser(context);
}

function decorateRequest(locals: APIContext['locals'], res: Response): Response {
  /**
   * Populate every page with the authObject. This allows for SSR to work properly
   * without sucrificing DX and having developers wrap each page with a Layout that would handle this.
   */
  if (res.headers.get('content-type') === 'text/html') {
    const clerkTags = new TextEncoder().encode(buildClerkHeadTags(locals));
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const stream = res.body!.pipeThrough(createHeadInjector(clerkTags));

    return new Response(stream, {
      status: res.status,
      statusText: res.statusText,
      headers: res.headers,
    });
  }
  return res;
}

const redirectAdapter = (url: string | URL) => {
  const res = new Response(null, {
    status: 307,
  });

  /**
   * Hint to clerk to add cookie with db jwt
   */
  setHeader(res, constants.Headers.ClerkRedirectTo, 'true');
  return setHeader(res, 'Location', url instanceof URL ? url.href : url);
};

const createMiddlewareRedirectToSignIn = (
  clerkRequest: ClerkRequest,
): SessionAuthObjectWithRedirect['redirectToSignIn'] => {
  return (opts = {}) => {
    const err = new Error(CONTROL_FLOW_ERROR.REDIRECT_TO_SIGN_IN) as any;
    err.returnBackUrl = opts.returnBackUrl === null ? '' : opts.returnBackUrl || clerkRequest.clerkUrl.toString();
    throw err;
  };
};

// Handle errors thrown by redirectToSignIn() calls,
// as we want to align the APIs between middleware, pages and route handlers
// Normally, middleware requires to explicitly return a response, but we want to
// avoid discrepancies between the APIs as it's easy to miss the `return` statement
// especially when copy-pasting code from one place to another.
// This function handles the known errors thrown by the APIs described above,
// and returns the appropriate response.
const handleControlFlowErrors = (
  e: any,
  clerkRequest: ClerkRequest,
  requestState: RequestState,
  context: AstroMiddlewareContextParam,
): Response => {
  if (isMalformedURLError(e)) {
    return new Response(null, { status: 400, statusText: 'Bad Request' });
  }

  switch (e.message) {
    case CONTROL_FLOW_ERROR.REDIRECT_TO_SIGN_IN:
      return createRedirect({
        redirectAdapter,
        baseUrl: clerkRequest.clerkUrl,
        signInUrl: requestState.signInUrl,
        signUpUrl: requestState.signUpUrl,
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        publishableKey: getSafeEnv(context).pk!,
        sessionStatus: requestState.toAuth()?.sessionStatus,
        isSatellite: requestState.isSatellite,
      }).redirectToSignIn({ returnBackUrl: e.returnBackUrl });
    default:
      throw e;
  }
};
