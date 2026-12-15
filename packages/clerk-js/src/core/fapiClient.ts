import { isBrowserOnline } from '@clerk/shared/browser';
import { buildEmailAddress as buildEmailAddressUtil } from '@clerk/shared/internal/clerk-js/email';
import { stringifyQueryParams } from '@clerk/shared/internal/clerk-js/querystring';
import { retry } from '@clerk/shared/retry';
import type { ClerkAPIErrorJSON, ClientJSON, InstanceType } from '@clerk/shared/types';
import { camelToSnake } from '@clerk/shared/underscore';

import { debugLogger } from '@/utils/debug';

import { buildURL as buildUrlUtil, filterUndefinedValues } from '../utils';
import { SUPPORTED_FAPI_VERSION } from './constants';
import { clerkNetworkError } from './errors';

export type HTTPMethod = 'CONNECT' | 'DELETE' | 'GET' | 'HEAD' | 'OPTIONS' | 'PATCH' | 'POST' | 'PUT' | 'TRACE';

export type FapiRequestInit = RequestInit & {
  path?: string;
  search?: ConstructorParameters<typeof URLSearchParams>[0];
  sessionId?: string;
  rotatingTokenNonce?: string;
  pathPrefix?: string;
  url?: URL;
};

type FapiQueryStringParameters = {
  _method?: string;
  _clerk_session_id?: string;
  _clerk_js_version?: string;
  rotating_token_nonce?: string;
};

type FapiRequestOptions = {
  fetchMaxTries?: number;
  /**
   * Accepts an empty body on a successful response, resolving with a `null` payload, for endpoints that answer with
   * no content. Without it, an empty body fails to parse, so a required resource never loads from an empty response.
   */
  allowEmptyBody?: boolean;
};

export type FapiResponse<T> = Response & {
  payload: FapiResponseJSON<T> | null;
};

export type FapiRequestCallback<T> = (request: FapiRequestInit, response?: FapiResponse<T>) => unknown;

/**
 * One fetch of a FAPI request. A request that is retried is fetched more than once.
 */
export type FapiFetchAttempt = {
  /** The URL this attempt fetches, including `_clerk_retry_attempt` on a retry. A change here applies to this attempt alone and does not carry over to the next attempt. */
  url: URL;
  /** The method sent on the wire, which is `POST` for every method other than `GET`. */
  method: 'GET' | 'POST';
  /** The headers of this attempt alone. A change here does not carry over to the next attempt. */
  headers: Headers;
  /** 0 for the first fetch of the request, then one more for each fetch after it. */
  attempt: number;
};

export type FapiFetchCallback = (attempt: FapiFetchAttempt, request: FapiRequestInit) => unknown;

/**
 * Sees the response to one fetch attempt. Resolving `true` fetches the request once more, which runs the
 * `onBeforeFetch` callbacks again; the response to that second fetch is final.
 */
export type FapiFetchResponseCallback = (
  attempt: FapiFetchAttempt,
  response: Response,
  request: FapiRequestInit,
) => boolean | Promise<boolean>;

// TODO: Move to @clerk/types
export interface FapiResponseJSON<T> {
  response: T;
  client?: ClientJSON;
  sign_out_url?: string;
  errors?: ClerkAPIErrorJSON[];
  meta?: {
    client?: ClientJSON;
    session_id?: string;
  };
}

export interface FapiClient {
  buildUrl(requestInit: FapiRequestInit): URL;

  buildEmailAddress(localPart: string): string;

  onAfterResponse(callback: FapiRequestCallback<unknown>): void;

  onBeforeRequest(callback: FapiRequestCallback<unknown>): void;

  onBeforeFetch(callback: FapiFetchCallback): void;

  onFetchResponse(callback: FapiFetchResponseCallback): void;

  request<T>(requestInit: FapiRequestInit, options?: FapiRequestOptions): Promise<FapiResponse<T>>;
}

// List of paths that should not receive the session ID parameter in the URL
const unauthorizedPathPrefixes = ['/client', '/waitlist'];

// The requests Protect gates. Params are attached to these and nothing else.
const protectPathPrefixes = ['/client/sign_ins', '/client/sign_ups'];

type FapiClientOptions = {
  frontendApi: string;
  domain?: string;
  proxyUrl?: string;
  instanceType: InstanceType;
  getSessionId: () => string | undefined;
  /**
   * Resolves the Protect params to merge into the body of a sign-in or sign-up POST, or `undefined`
   * when this instance contributes none. Resolves to `undefined` before the environment has loaded,
   * so early requests carry nothing.
   */
  getProtectParams?: () => Promise<Record<string, string | undefined> | undefined>;
  isSatellite?: boolean;
};

function isProtectGatedRequest(method: string, path: string | undefined): boolean {
  if (method === 'GET' || !path) {
    return false;
  }
  return protectPathPrefixes.some(prefix => path === prefix || path.startsWith(`${prefix}/`));
}

/** Only a plain-object body (or none at all) can take extra params without changing its shape. */
function isMergeableBody(body: unknown): body is Record<string, unknown> | undefined {
  if (body === undefined) {
    return true;
  }
  if (typeof body !== 'object' || body === null) {
    return false;
  }
  // Spreading anything else — a Blob, a typed array, a stream — would discard the caller's payload
  // rather than add to it.
  const prototype = Object.getPrototypeOf(body);
  return prototype === Object.prototype || prototype === null;
}

const DEVICE_BINDING_PROOF_PARAM = '__clerk_dpop';

const postBeforeFetchRegistrars = new WeakMap<FapiClient, (callback: FapiFetchCallback) => void>();

// Runs after regular onBeforeFetch hooks so browser signing sees headers/params added by native hooks regardless of registration order.
export function registerPostBeforeFetch(client: FapiClient, callback: FapiFetchCallback): void {
  const register = postBeforeFetchRegistrars.get(client);
  if (register) {
    register(callback);
  } else {
    client.onBeforeFetch(callback);
  }
}

function redactProofFromString(value: string, proofs: ReadonlySet<string>): string {
  let result = value
    .replace(/\?__clerk_dpop=[^&\s#'")\]}>]*&/g, '?')
    .replace(/[?&]__clerk_dpop=[^&\s#'")\]}>]*/g, '')
    .replace(/__clerk_dpop=[^&\s#'")\]}>]*/g, '[REDACTED]')
    .replace(/__clerk_dpop%3D[A-Za-z0-9._~-]*/gi, '[REDACTED]');
  for (const proof of proofs) {
    if (proof && result.includes(proof)) {
      result = result.split(proof).join('[REDACTED]');
    }
  }
  return result;
}

function sanitizeFetchError(error: unknown, proofs: ReadonlySet<string>, seen = new WeakSet<object>()): unknown {
  if (typeof error === 'string') {
    return redactProofFromString(error, proofs);
  }
  if (!error || typeof error !== 'object') {
    return error;
  }
  if (error instanceof URL) {
    if (error.searchParams.has(DEVICE_BINDING_PROOF_PARAM)) {
      const clone = new URL(error);
      clone.searchParams.delete(DEVICE_BINDING_PROOF_PARAM);
      return clone;
    }
    const raw = error.toString();
    const redacted = redactProofFromString(raw, proofs);
    return redacted === raw ? error : new URL(redacted);
  }
  if (seen.has(error)) {
    return error;
  }
  seen.add(error);

  if (error instanceof Error) {
    const nextMessage = redactProofFromString(error.message, proofs);
    const nextStack = typeof error.stack === 'string' ? redactProofFromString(error.stack, proofs) : error.stack;
    const rawString = String(error);
    const nextString = redactProofFromString(rawString, proofs);
    const hasCause = 'cause' in error;
    const rawCause = hasCause ? (error as Error & { cause?: unknown }).cause : undefined;
    const nextCause = hasCause ? sanitizeFetchError(rawCause, proofs, seen) : undefined;

    let changed =
      nextMessage !== error.message ||
      nextStack !== error.stack ||
      nextString !== rawString ||
      (hasCause && nextCause !== rawCause);

    const extraEntries: Array<[string, unknown]> = [];
    for (const [k, v] of Object.entries(error)) {
      const sanitizedVal = sanitizeFetchError(v, proofs, seen);
      if (sanitizedVal !== v) {
        changed = true;
      }
      extraEntries.push([k, sanitizedVal]);
    }

    if (!changed) {
      return error;
    }

    const message = nextMessage !== error.message ? nextMessage : nextString !== rawString ? nextString : nextMessage;
    const sanitized = new Error(message);
    sanitized.name = error.name;
    if (typeof nextStack === 'string') {
      sanitized.stack = nextStack;
    }
    if (hasCause) {
      (sanitized as Error & { cause?: unknown }).cause = nextCause;
    }
    for (const [k, v] of extraEntries) {
      (sanitized as unknown as Record<string, unknown>)[k] = v;
    }
    return sanitized;
  }

  if (Array.isArray(error)) {
    let changed = false;
    const next = error.map(item => {
      const sanitizedItem = sanitizeFetchError(item, proofs, seen);
      if (sanitizedItem !== item) {
        changed = true;
      }
      return sanitizedItem;
    });
    return changed ? next : error;
  }

  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(error)) {
    const sanitizedVal = sanitizeFetchError(v, proofs, seen);
    if (sanitizedVal !== v) {
      changed = true;
    }
    next[k] = sanitizedVal;
  }
  return changed ? next : error;
}

export function createFapiClient(options: FapiClientOptions): FapiClient {
  const onBeforeRequestCallbacks: Array<FapiRequestCallback<unknown>> = [];
  const onAfterResponseCallbacks: Array<FapiRequestCallback<unknown>> = [];
  const onBeforeFetchCallbacks: Array<FapiFetchCallback> = [];
  const postBeforeFetchCallbacks: Array<FapiFetchCallback> = [];
  const onFetchResponseCallbacks: Array<FapiFetchResponseCallback> = [];

  function onBeforeRequest(callback: FapiRequestCallback<unknown>) {
    onBeforeRequestCallbacks.push(callback);
  }

  function onAfterResponse(callback: FapiRequestCallback<unknown>) {
    onAfterResponseCallbacks.push(callback);
  }

  function onBeforeFetch(callback: FapiFetchCallback) {
    onBeforeFetchCallbacks.push(callback);
  }

  function onFetchResponse(callback: FapiFetchResponseCallback) {
    onFetchResponseCallbacks.push(callback);
  }

  async function fetchOnce(
    url: URL,
    fetchOpts: FapiRequestInit,
    requestInit: FapiRequestInit,
    attempt: number,
    attemptProofs: Set<string>,
  ) {
    const headers = new Headers(fetchOpts.headers);
    const method = fetchOpts.method === 'GET' ? 'GET' : 'POST';
    const fetchAttempt: FapiFetchAttempt = { url: new URL(url), method, headers, attempt };
    for (const callback of onBeforeFetchCallbacks) {
      await callback(fetchAttempt, requestInit);
    }
    for (const callback of postBeforeFetchCallbacks) {
      await callback(fetchAttempt, requestInit);
    }
    const proof = fetchAttempt.url.searchParams.get(DEVICE_BINDING_PROOF_PARAM);
    if (proof) {
      attemptProofs.add(proof);
    }
    const response = await fetch(fetchAttempt.url, { ...fetchOpts, headers });
    return { fetchAttempt, response };
  }

  async function wantsRefetch(fetchAttempt: FapiFetchAttempt, response: Response, requestInit: FapiRequestInit) {
    let refetch = false;
    for (const callback of onFetchResponseCallbacks) {
      refetch = (await callback(fetchAttempt, response, requestInit)) || refetch;
    }
    return refetch;
  }

  function createAttemptFetcher(
    url: URL,
    fetchOpts: FapiRequestInit,
    requestInit: FapiRequestInit,
    attemptProofs: Set<string>,
  ) {
    if (
      onBeforeFetchCallbacks.length === 0 &&
      postBeforeFetchCallbacks.length === 0 &&
      onFetchResponseCallbacks.length === 0
    ) {
      return () => fetch(url, fetchOpts);
    }
    let attempt = 0;
    return async () => {
      const first = await fetchOnce(url, fetchOpts, requestInit, attempt++, attemptProofs);
      if (!(await wantsRefetch(first.fetchAttempt, first.response, requestInit))) {
        return first.response;
      }
      return (await fetchOnce(url, fetchOpts, requestInit, attempt++, attemptProofs)).response;
    };
  }

  async function runBeforeRequestCallbacks(requestInit: FapiRequestInit) {
    const windowCallback = typeof window !== 'undefined' && (window as any).__internal_onBeforeRequest;
    for await (const callback of [windowCallback, ...onBeforeRequestCallbacks].filter(s => s)) {
      if ((await callback(requestInit)) === false) {
        return false;
      }
    }
    return true;
  }

  async function runAfterResponseCallbacks(requestInit: FapiRequestInit, response: FapiResponse<unknown>) {
    const windowCallback = typeof window !== 'undefined' && (window as any).__internal_onAfterResponse;
    for await (const callback of [windowCallback, ...onAfterResponseCallbacks].filter(s => s)) {
      if ((await callback(requestInit, response)) === false) {
        return false;
      }
    }
    return true;
  }

  // TODO @userland-errors:
  function buildQueryString({ method, path, sessionId, search, rotatingTokenNonce }: FapiRequestInit): string {
    const searchParams = new URLSearchParams(search as any);
    // the above will parse {key: ['val1','val2']} as key: 'val1,val2' and we need to recreate the array bellow

    // Append supported FAPI version to the query string
    searchParams.append('__clerk_api_version', SUPPORTED_FAPI_VERSION);

    searchParams.append('_clerk_js_version', __PKG_VERSION__);

    if (rotatingTokenNonce) {
      searchParams.append('rotating_token_nonce', rotatingTokenNonce);
    }

    if (options.domain && options.instanceType === 'development' && options.isSatellite) {
      searchParams.append('__domain', options.domain);
    }

    // Due to a known Safari bug regarding CORS requests, we are forced to always use GET or POST method.
    // The original HTTP method is used as a query string parameter instead of as an actual method to
    // avoid triggering a CORS OPTION request as it currently breaks cookie dropping in Safari.
    if (!!method && method !== 'GET' && method !== 'POST') {
      searchParams.append('_method', method);
    }

    if (path && !unauthorizedPathPrefixes.some(p => path.startsWith(p)) && sessionId) {
      searchParams.append('_clerk_session_id', sessionId);
    }

    // TODO: extract to generic helper
    const objParams = [...searchParams.entries()].reduce(
      (acc, [k, v]) => {
        acc[k] = v.includes(',') ? v.split(',') : v;
        return acc;
      },
      {} as FapiQueryStringParameters & Record<string, string | string[]>,
    );

    return stringifyQueryParams(objParams);
  }

  function buildUrl(requestInit: FapiRequestInit): URL {
    const { path, pathPrefix = 'v1' } = requestInit;

    if (options.proxyUrl) {
      // TODO @userland-errors:
      const proxyBase = new URL(options.proxyUrl);
      let proxyPath = proxyBase.pathname.slice(1);
      if (proxyPath.endsWith('/')) {
        proxyPath = proxyPath.slice(0, -1);
      }
      return buildUrlUtil(
        {
          base: proxyBase.origin,
          pathname: `${proxyPath}/${pathPrefix}${path}`,
          search: buildQueryString(requestInit),
        },
        { stringify: false },
      );
    }

    // We only use the domain option in production, in development it should always match the frontendApi
    const domainOnlyInProd = options.instanceType === 'production' ? options.domain : '';

    const baseUrl = `https://${domainOnlyInProd || options.frontendApi}`;

    return buildUrlUtil(
      {
        base: baseUrl,
        pathname: `${pathPrefix}${path}`,
        search: buildQueryString(requestInit),
      },
      { stringify: false },
    );
  }

  function buildEmailAddress(localPart: string): string {
    return buildEmailAddressUtil({
      localPart,
      frontendApi: options.frontendApi,
    });
  }

  // TODO @userland-errors:
  async function request<T>(
    _requestInit: FapiRequestInit,
    requestOptions?: FapiRequestOptions,
  ): Promise<FapiResponse<T>> {
    const requestInit = { ..._requestInit };
    const { method = 'GET' } = requestInit;
    let { body } = requestInit;

    // Protect params ride in the form-encoded body of sign-in and sign-up POSTs. They have to be
    // merged here, before the body is stringified below — the onBeforeRequest callbacks run after
    // stringification, so they cannot add a body param. A body param also keeps the request
    // CORS-simple; a custom header would trigger the preflight that breaks cookie dropping in
    // Safari, the same reason `_method` is a query param.
    if (options.getProtectParams && isProtectGatedRequest(method, requestInit.path) && isMergeableBody(body)) {
      // Protect can degrade a sign-in but must never fail one, so a rejection here costs the
      // params and nothing else.
      const protectParams = await options.getProtectParams().catch(() => undefined);
      if (protectParams) {
        body = { ...((body ?? {}) as Record<string, unknown>), ...protectParams } as unknown as BodyInit;
        requestInit.body = body;
      }
    }

    if (body && typeof body === 'object' && !(body instanceof FormData)) {
      requestInit.body = filterUndefinedValues(body);
    }

    requestInit.url = buildUrl({
      ...requestInit,
      // TODO: Pass these values to the FAPI client instead of calculating them on the spot
      sessionId: options.getSessionId(),
    });

    // Normalize requestInit.headers
    requestInit.headers = new Headers(requestInit.headers);

    // Set the default content type for non-GET requests.
    // Skip for FormData, because the browser knows how to construct it later on.
    // Skip if the content-type header has already been set, somebody intends to override it.
    if (method !== 'GET' && !(body instanceof FormData) && !requestInit.headers.has('content-type')) {
      requestInit.headers.set('content-type', 'application/x-www-form-urlencoded');
    }

    // Massage the body depending on the content type if needed.
    // Currently, this is needed only for form-urlencoded, so that the values reach the server in the form
    // foo=bar&baz=bar&whatever=1
    if (requestInit.headers.get('content-type') === 'application/x-www-form-urlencoded') {
      // The native BodyInit type is too wide for our use case,
      // so we're casting it to a more specific type here.
      // This is covered by the test suite.
      requestInit.body = body
        ? stringifyQueryParams(body as any as Record<string, string>, { keyEncoder: camelToSnake })
        : body;
    }

    // TODO @userland-errors:
    const beforeRequestCallbacksResult = await runBeforeRequestCallbacks(requestInit);
    // Due to a known Safari bug regarding CORS requests, we are forced to always use GET or POST method.
    // The original HTTP method is used as a query string parameter instead of as an actual method to
    // avoid triggering a CORS OPTION request as it currently breaks cookie dropping in Safari.
    const overwrittenRequestMethod = method === 'GET' ? 'GET' : 'POST';
    let response: Response;
    const url = requestInit.url;
    const fetchOpts: FapiRequestInit = {
      ...requestInit,
      method: overwrittenRequestMethod,
      credentials: requestInit.credentials || 'include',
    };

    const attemptProofs = new Set<string>();
    try {
      if (beforeRequestCallbacksResult) {
        const maxTries = requestOptions?.fetchMaxTries ?? (isBrowserOnline() ? 4 : 11);
        // TODO @userland-errors:
        response = await retry(createAttemptFetcher(url, fetchOpts, requestInit, attemptProofs), {
          // This retry handles only network errors, not 4xx or 5xx responses,
          // so we want to try once immediately to handle simple network blips.
          // Since fapiClient is responsible for the network layer only,
          // callers need to use their own retry logic where needed.
          retryImmediately: true,
          // And then exponentially back off with a max delay of 5 seconds.
          initialDelay: 700,
          maxDelayBetweenRetries: 5000,
          shouldRetry: (_: unknown, iterations: number) => {
            // We want to retry only GET requests, as other methods are not idempotent,
            // and stop as soon as the caller aborted the request.
            return overwrittenRequestMethod === 'GET' && iterations < maxTries && !fetchOpts.signal?.aborted;
          },
          onBeforeRetry: (iteration: number): void => {
            // Add the retry attempt to the query string params.
            // We use params to keep the request simple for CORS.
            url.searchParams.set('_clerk_retry_attempt', iteration.toString());
          },
        });
      } else {
        response = new Response('{}', requestInit); // Mock an empty json response
      }
    } catch (e) {
      const sanitizedError = sanitizeFetchError(e, attemptProofs);
      const urlStr = redactProofFromString(url.toString(), attemptProofs);
      debugLogger.error('network error', { error: sanitizedError, url: urlStr, method }, 'fapiClient');
      clerkNetworkError(urlStr, sanitizedError as Error);
    }

    // 204 No Content responses do not have a body so we should not try to parse it.
    // Gateway errors may not be JSON (e.g. a proxy's HTML 502); they resolve to `undefined` so they keep their
    // status instead of throwing a parse error, and skip the after response callbacks since they did not come from FAPI.
    const parseBody = (): Promise<FapiResponseJSON<T> | null> =>
      requestOptions?.allowEmptyBody && response.ok
        ? // Proxies can drop Content-Length, so the body itself has to be read to know it's empty.
          response.text().then(text => (text === '' ? null : (JSON.parse(text) as FapiResponseJSON<T>)))
        : response.json();
    const json: FapiResponseJSON<T> | null | undefined =
      response.status === 204
        ? null
        : await parseBody().catch(e => {
            if (response.status >= 500) {
              return undefined;
            }
            throw e;
          });
    const fapiResponse: FapiResponse<T> = Object.assign(response, { payload: json ?? null });
    if (!response.ok) {
      debugLogger.error('request failed', { method, path: requestInit.path, status: response.status }, 'fapiClient');
    }
    if (json !== undefined) {
      // TODO @userland-errors:
      await runAfterResponseCallbacks(requestInit, fapiResponse);
    }
    return fapiResponse;
  }

  const client: FapiClient = {
    buildEmailAddress,
    buildUrl,
    onAfterResponse,
    onBeforeFetch,
    onBeforeRequest,
    onFetchResponse,
    request,
  };
  postBeforeFetchRegistrars.set(client, callback => {
    postBeforeFetchCallbacks.push(callback);
  });
  return client;
}
