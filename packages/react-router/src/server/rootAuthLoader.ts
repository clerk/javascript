import type { RequestState } from '@clerk/backend/internal';
import type { LoaderFunctionArgs } from 'react-router';
import { data } from 'react-router';

import { invalidRootLoaderCallbackReturn } from '../utils/errors';
import { requestStateContext } from './clerkMiddleware';
import type {
  AdditionalStateOptions,
  LoaderFunctionArgsWithAuth,
  LoaderFunctionReturn,
  RootAuthLoaderCallback,
} from './types';
import {
  getResponseClerkState,
  injectRequestStateIntoResponse,
  isDataWithResponseInit,
  IsOptIntoMiddleware,
  isRedirect,
  isResponse,
} from './utils';

interface RootAuthLoader {
  <Callback extends RootAuthLoaderCallback>(
    /**
     * Arguments passed to the loader function.
     */
    args: LoaderFunctionArgs,
    /**
     * A loader function with authentication state made available to it. Allows you to fetch route data based on the user's authentication state.
     */
    callback: Callback,
  ): Promise<ReturnType<Callback>>;

  (args: LoaderFunctionArgs): Promise<LoaderFunctionReturn>;
}

/**
 * Shared logic for processing the root auth loader with a given request state
 */
async function processRootAuthLoader(
  args: LoaderFunctionArgs,
  requestState: RequestState,
  additionalState: AdditionalStateOptions,
  handler?: RootAuthLoaderCallback,
): Promise<LoaderFunctionReturn> {
  if (!handler) {
    // if the user did not provide a handler, simply inject requestState into an empty response
    const { clerkState } = getResponseClerkState(requestState, args.context, additionalState);
    return {
      ...clerkState,
    };
  }

  // Create args that has the auth object in the request for backward compatibility
  const argsWithAuth = {
    ...args,
    request: Object.assign(args.request, { auth: requestState.toAuth() }),
  } as LoaderFunctionArgsWithAuth;

  const handlerResult = await handler(argsWithAuth);

  if (isResponse(handlerResult)) {
    try {
      // respect and pass-through any redirects without modifying them
      if (isRedirect(handlerResult)) {
        return handlerResult;
      }
      // clone and try to inject requestState into all json-like responses
      // if this fails, the user probably didn't return a json object or a valid json string
      return await injectRequestStateIntoResponse(handlerResult, requestState, args.context, additionalState);
    } catch {
      throw new Error(invalidRootLoaderCallbackReturn);
    }
  }

  // If the return value of the user's handler is null, a plain object or data(), return it with streaming support
  const { clerkState } = getResponseClerkState(requestState, args.context, additionalState);

  if (isDataWithResponseInit(handlerResult)) {
    const handlerData = typeof handlerResult.data === 'object' ? handlerResult.data : null;
    return data({ ...handlerData, ...clerkState }, handlerResult.init ?? undefined);
  }

  return {
    ...(handlerResult ?? {}),
    ...clerkState,
  };
}

/**
 * Makes authorization state available in your application by wrapping the root loader.
 *
 * @see https://clerk.com/docs/references/react-router/root-auth-loader
 */
export const rootAuthLoader: RootAuthLoader = async (
  args: LoaderFunctionArgs,
  callback?: unknown,
): Promise<LoaderFunctionReturn> => {
  const handler = typeof callback === 'function' ? (callback as RootAuthLoaderCallback) : undefined;

  const hasMiddlewareFlag = IsOptIntoMiddleware(args.context);
  const contextValue = hasMiddlewareFlag && args.context.get(requestStateContext);

  if (!contextValue) {
    throw new Error(
      'Clerk: clerkMiddleware() not detected. Make sure you have installed the clerkMiddleware in your root route.',
    );
  }

  const { requestState, additionalState } = contextValue;
  return processRootAuthLoader(args, requestState, additionalState, handler);
};
