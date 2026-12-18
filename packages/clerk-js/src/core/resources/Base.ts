import { isValidBrowserOnline } from '@clerk/shared/browser';
import { ClerkAPIResponseError, ClerkRuntimeError } from '@clerk/shared/error';
import { isPasswordConfirmationError } from '@clerk/shared/internal/clerk-js/passwordConfirmation';
import { isProductionFromPublishableKey } from '@clerk/shared/keys';
import type {
  ClerkAPIErrorJSON,
  ClerkResourceJSON,
  ClerkResourceReloadParams,
  ClientJSON,
  ClientResource,
  DeletedObjectJSON,
} from '@clerk/shared/types';

import { debugLogger } from '@/utils/debug';

import { clerkMissingFapiClientInResources } from '../errors';
import { eventBus, events } from '../events';
import type { FapiClient, FapiRequestInit, FapiResponse, FapiResponseJSON, HTTPMethod } from '../fapiClient';
import { FraudProtection } from '../fraudProtection';
import { type Clerk, Client, getClientResourceFromPayload } from './internal';

export type BaseFetchOptions = ClerkResourceReloadParams & {
  forceUpdateClient?: boolean;
  skipUpdateClient?: boolean;
  fetchMaxTries?: number;
  abortSignal?: AbortSignal;
};

export type BaseMutateParams = {
  action?: string;
  body?: any;
  coalesce?: boolean;
  method?: HTTPMethod;
  path?: string;
  signal?: AbortSignal;
};

const COALESCED_POST_TTL_MS = 30_000;

type PendingCoalescedPost<T> = {
  promise: Promise<T>;
  controller: AbortController;
  expiresAt: number;
};

function assertProductionKeysOnDev(statusCode: number, payloadErrors?: ClerkAPIErrorJSON[]) {
  if (!payloadErrors) {
    return;
  }

  if (!payloadErrors[0]) {
    return;
  }

  const safeError = payloadErrors[0];
  const safeErrorMessage = safeError.long_message;

  if (safeError.code === 'origin_invalid' && isProductionFromPublishableKey(BaseResource.clerk.publishableKey)) {
    const prodDomain = BaseResource.clerk.frontendApi.replace('clerk.', '');
    throw new ClerkAPIResponseError(
      `Clerk: Production Keys are only allowed for domain "${prodDomain}". \nAPI Error: ${safeErrorMessage}`,
      {
        data: payloadErrors,
        status: statusCode,
      },
    );
  }
}

function isCurrentSessionRequest(path: string): boolean {
  const sessionId = BaseResource.clerk?.session?.id;
  if (!sessionId) {
    return false;
  }
  const match = /^\/client\/sessions\/([^/]+)(?:\/|$)/.exec(path);
  if (!match) {
    return false;
  }
  try {
    return decodeURIComponent(match[1]) === sessionId;
  } catch {
    return match[1] === sessionId;
  }
}

export abstract class BaseResource {
  static clerk: Clerk;
  private static handlingUnauthenticated = false;
  private static missingSessionRefreshQueued = false;
  id?: string;
  pathRoot = '';

  #pendingCoalescedPosts?: Map<string, PendingCoalescedPost<this>>;

  static get fapiClient(): FapiClient {
    return BaseResource.clerk.getFapiClient();
  }

  public async reload(params?: ClerkResourceReloadParams): Promise<this> {
    const { rotatingTokenNonce } = params || {};
    return this._baseGet({ forceUpdateClient: true, rotatingTokenNonce });
  }

  public isNew(): boolean {
    return !this.id;
  }

  // TODO @userland-errors:
  static async _fetch<J extends ClerkResourceJSON | DeletedObjectJSON | null>(
    requestInit: FapiRequestInit,
    opts: BaseFetchOptions = {},
  ): Promise<FapiResponseJSON<J> | null> {
    return FraudProtection.getInstance().execute(this.clerk, () => this._baseFetch<J>(requestInit, opts));
  }

  // TODO @userland-errors:
  protected static async _baseFetch<J extends ClerkResourceJSON | DeletedObjectJSON | null>(
    requestInit: FapiRequestInit,
    opts: BaseFetchOptions = {},
  ): Promise<FapiResponseJSON<J> | null> {
    if (!BaseResource.fapiClient) {
      clerkMissingFapiClientInResources();
    }

    let fapiResponse: FapiResponse<J>;
    const { fetchMaxTries } = opts;

    let fapiRequestInit = requestInit;
    if (requestInit.method === 'GET' && opts.forceUpdateClient) {
      const search = new URLSearchParams(requestInit.search);
      search.set('_include_client', 'true');
      fapiRequestInit = { ...requestInit, search };
    }

    try {
      fapiResponse = await BaseResource.fapiClient.request<J>(fapiRequestInit, { fetchMaxTries });
    } catch (e) {
      // TODO: This should be the default behavior in the next major version, as long as we have a way to handle the requests more gracefully when offline
      if (this.shouldRethrowOfflineNetworkErrors()) {
        // TODO @userland-errors:
        throw new ClerkRuntimeError(e?.message || e, {
          code: 'network_error',
        });
      } else if (!isValidBrowserOnline()) {
        debugLogger.warn(
          'Network request failed while offline, returning null',
          {
            method: requestInit.method,
            path: requestInit.path,
          },
          'baseResource',
        );
        return null;
      } else {
        throw e;
      }
    }

    const { payload, status, statusText, headers } = fapiResponse;
    const errors = payload?.errors ?? [];
    if (headers) {
      const country = headers.get('x-country');

      this.clerk.__internal_setCountry(country ? country.toLowerCase() : null);
    }

    // TODO: Link to Client payload piggybacking design document
    const shouldUpdateClient = (requestInit.method !== 'GET' || opts.forceUpdateClient) && !opts.skipUpdateClient;
    if (status === 422 && isPasswordConfirmationError(errors[0]) && errors[0]?.meta?.remaining_attempts === 0) {
      await BaseResource.clerk.__internal_handleSessionEnded(
        shouldUpdateClient ? getClientResourceFromPayload(payload) : undefined,
      );
    } else if (shouldUpdateClient) {
      const clientChanged = clientChangedBasedOnUats(() => BaseResource.clerk?.client);
      this._updateClient<J>(payload);
      if (clientChanged()) {
        eventBus.emit(events.ClientChanged, null);
      }
    }

    if (status >= 200 && status <= 299) {
      return payload;
    }

    if (status >= 400) {
      const message = errors[0]?.long_message;
      const code = errors[0]?.code;

      // Handle 401 errors based on the specific error code:
      // - dev_browser_unauthenticated: reset the dev browser token
      // - requires_captcha: ignored here, handled by the captcha challenge flow
      // - all other 401s: refresh client/session via handleUnauthenticated
      // A 404 resource_not_found for the current session (for example after the
      // user was deleted) also refreshes the client, so a session that no
      // longer exists there ends instead of staying active locally.
      const isSessionNotFound =
        status === 404 && code === 'resource_not_found' && isCurrentSessionRequest(requestInit.path);
      if (status === 401 && code === 'dev_browser_unauthenticated') {
        await BaseResource.clerk.__internal_handleUnauthenticatedDevBrowser();
      } else if ((status === 401 && code !== 'requires_captcha') || isSessionNotFound) {
        if (BaseResource.handlingUnauthenticated) {
          if (isSessionNotFound) {
            BaseResource.missingSessionRefreshQueued = true;
          }
        } else {
          BaseResource.handlingUnauthenticated = true;
          let refreshError: unknown;
          let hasRefreshError = false;
          try {
            let isMissingSessionRefresh = isSessionNotFound;
            for (;;) {
              BaseResource.missingSessionRefreshQueued = false;
              try {
                if (isMissingSessionRefresh) {
                  await BaseResource.refreshClientForMissingSession();
                } else {
                  await BaseResource.clerk.handleUnauthenticated();
                }
              } catch (e) {
                if (!isMissingSessionRefresh && !hasRefreshError) {
                  refreshError = e;
                  hasRefreshError = true;
                }
              }
              if (!BaseResource.missingSessionRefreshQueued) {
                break;
              }
              isMissingSessionRefresh = true;
            }
          } finally {
            BaseResource.handlingUnauthenticated = false;
            BaseResource.missingSessionRefreshQueued = false;
          }
          if (hasRefreshError) {
            throw refreshError;
          }
        }
      }

      assertProductionKeysOnDev(status, errors);

      const apiResponseOptions: ConstructorParameters<typeof ClerkAPIResponseError>[1] = { data: errors, status };
      if (status === 429 && headers) {
        const retryAfter = headers.get('retry-after');
        if (retryAfter) {
          const value = parseInt(retryAfter, 10);
          if (!isNaN(value)) {
            apiResponseOptions.retryAfter = value;
          }
        }
      }

      throw new ClerkAPIResponseError(message || statusText, apiResponseOptions);
    }

    return null;
  }

  private static async refreshClientForMissingSession(): Promise<void> {
    const sessionId = BaseResource.clerk.session?.id;
    if (!sessionId) {
      return;
    }
    const revision = Client.getRevision();
    const json = await BaseResource._fetch<ClientJSON>({ method: 'GET', path: '/client' }, { skipUpdateClient: true });
    if (revision !== Client.getRevision() || BaseResource.clerk.session?.id !== sessionId) {
      return;
    }
    const newClient = Client.getOrCreateInstance().fromJSON((json?.response || json) as ClientJSON | null);
    BaseResource.clerk.updateClient(newClient);
    if (!BaseResource.clerk.session) {
      eventBus.emit(events.UserSignOut, null);
      await BaseResource.clerk.setActive({ session: null });
    }
  }

  protected static _updateClient<J>(responseJSON: FapiResponseJSON<J> | null): void {
    const client = getClientResourceFromPayload(responseJSON);
    if (client && BaseResource.clerk) {
      BaseResource.clerk.updateClient(client);
    }
  }

  protected path(action?: string): string {
    const base = this.pathRoot;

    if (this.isNew()) {
      return base;
    }
    const baseWithId = base.replace(/[^/]$/, '$&/') + encodeURIComponent(this.id as string);

    if (!action) {
      return baseWithId;
    }

    return baseWithId.replace(/[^/]$/, '$&/') + encodeURIComponent(action);
  }

  protected abstract fromJSON(data: ClerkResourceJSON | null): this;

  /**
   * Returns the provided value if it is not `undefined` or `null`, otherwise returns the default value.
   *
   * @template T - The type of the value.
   * @param value - The value to check.
   * @param defaultValue - The default value to return if the provided value is `undefined` or `null`.
   * @returns The provided value if it is not `undefined` or `null`, otherwise the default value.
   */
  protected withDefault<T>(value: T | undefined | null, defaultValue: T): T {
    return value ?? defaultValue;
  }

  protected async _baseGet<J extends ClerkResourceJSON | null>(opts: BaseFetchOptions = {}): Promise<this> {
    const json = await BaseResource._fetch<J>(
      {
        method: 'GET',
        path: this.path(),
        rotatingTokenNonce: opts.rotatingTokenNonce,
        signal: opts.abortSignal,
      },
      opts,
    );

    return this.fromJSON((json?.response || json) as J);
  }

  protected async _baseMutate<J extends ClerkResourceJSON | null>(params: BaseMutateParams): Promise<this> {
    const { action, body, method, path, signal } = params;
    // TODO @userland-errors:
    const json = await BaseResource._fetch<J>({ method, path: path || this.path(action), body, signal });
    return this.fromJSON((json?.response || json) as J);
  }

  protected async _baseMutateBypass<J extends ClerkResourceJSON | null>(params: BaseMutateParams): Promise<this> {
    const { action, body, method, path } = params;
    const json = await BaseResource._baseFetch<J>({ method, path: path || this.path(action), body });
    return this.fromJSON((json?.response || json) as J);
  }

  protected async _basePost<J extends ClerkResourceJSON | null>(params: BaseMutateParams = {}): Promise<this> {
    if (!params.coalesce) {
      return this._baseMutate<J>({ ...params, method: 'POST' });
    }

    const key = this.#coalescedPostKey(params);
    const posts = (this.#pendingCoalescedPosts ??= new Map());
    const pending = posts.get(key);
    if (pending && Date.now() < pending.expiresAt) {
      return pending.promise;
    }

    const controller = new AbortController();
    const promise = this._baseMutate<J>({ ...params, method: 'POST', signal: controller.signal }).finally(() => {
      if (posts.get(key)?.promise === promise) {
        posts.delete(key);
      }
    });
    posts.set(key, { promise, controller, expiresAt: Date.now() + COALESCED_POST_TTL_MS });
    return promise;
  }

  #coalescedPostKey(params: BaseMutateParams): string {
    const body = Object.entries(params.body ?? {})
      .filter(([, value]) => value !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : 1));
    return JSON.stringify([this.id, params.path, params.action, body]);
  }

  protected async _basePostBypass<J extends ClerkResourceJSON>(params: BaseMutateParams = {}): Promise<this> {
    return this._baseMutateBypass<J>({ ...params, method: 'POST' });
  }

  protected async _basePut<J extends ClerkResourceJSON | null>(params: BaseMutateParams = {}): Promise<this> {
    return this._baseMutate<J>({ ...params, method: 'PUT' });
  }

  protected async _basePatch<J extends ClerkResourceJSON>(params: BaseMutateParams = {}): Promise<this> {
    return this._baseMutate<J>({ ...params, method: 'PATCH' });
  }

  protected async _baseDelete<J extends ClerkResourceJSON | null>(params: BaseMutateParams = {}): Promise<void> {
    await this._baseMutate<J>({ ...params, method: 'DELETE' });
  }

  private static shouldRethrowOfflineNetworkErrors(): boolean {
    const experimental = BaseResource.clerk?.__internal_getOption?.('experimental');
    return experimental?.rethrowOfflineNetworkErrors || false;
  }
}

function clientUats(client: ClientResource | null | undefined): string {
  return (client?.sessions ?? [])
    .flatMap(session => [
      session.user?.updatedAt?.getTime(),
      ...(session.user?.organizationMemberships ?? []).flatMap(membership => [
        membership.updatedAt?.getTime(),
        membership.organization?.updatedAt?.getTime(),
      ]),
    ])
    .join();
}

function clientChangedBasedOnUats(getClient: () => ClientResource | null | undefined): () => boolean {
  const before = clientUats(getClient());
  return () => clientUats(getClient()) !== before;
}
