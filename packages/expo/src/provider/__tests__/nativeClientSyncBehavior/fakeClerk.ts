import type { FakeClerkServer, FakeServerClientJSON, FapiResponse } from './fakeServer';

type FakeRequestInit = { url: URL; headers: Headers; signal?: AbortSignal };
type BeforeRequestHook = (requestInit: FakeRequestInit) => unknown;
type FakePayload = { client?: FakeServerClientJSON | null; response?: FakeServerClientJSON | null };
type AfterResponseHook = (
  requestInit: FakeRequestInit,
  response: { headers: Headers; payload: FakePayload },
) => unknown;

export type FakeSessionResource = {
  id: string;
  status: 'active';
  activityVersion: number;
  lastActiveOrganizationId: string | null;
  updatedAt: Date;
  user: { id: string; profileVersion: number; updatedAt: Date };
};

export type JsEmission = {
  sessionId: string | null;
  signedInSessionIds: string[];
};

type ListenerCallback = (resources: {
  client: FakeClientResource;
  session: FakeSessionResource | null | undefined;
}) => void;
type StatusListener = (status: string) => void;

function toSessionResource(session: FakeServerClientJSON['sessions'][number]): FakeSessionResource {
  return {
    id: session.id,
    status: 'active',
    activityVersion: session.activityVersion,
    lastActiveOrganizationId: session.lastActiveOrganizationId,
    updatedAt: new Date(session.profileVersion + session.activityVersion),
    user: { id: session.userId, profileVersion: session.profileVersion, updatedAt: new Date(session.profileVersion) },
  };
}

/**
 * Mirrors clerk-js' `Client` resource: `fetch` mutates the instance in place and returns it.
 */
export class FakeClientResource {
  id = '';
  sessions: FakeSessionResource[] = [];
  lastActiveSessionId: string | null = null;
  signIn = { id: '', status: null as string | null, createdSessionId: null as string | null };

  constructor(private readonly clerk: FakeClerk) {}

  get signedInSessions(): FakeSessionResource[] {
    return this.sessions.filter(session => session.status === 'active');
  }

  fetch = async (options?: { fetchMaxTries?: number; abortSignal?: AbortSignal }): Promise<FakeClientResource> => {
    const response = await this.clerk.fapi(
      token => this.clerk.server.getClient('js', token),
      'response',
      options?.abortSignal,
    );
    return this.fromJSON(response.client);
  };

  fromJSON(data: FakeServerClientJSON | null): this {
    this.id = data?.id ?? '';
    this.sessions = data?.sessions.map(toSessionResource) ?? [];
    this.lastActiveSessionId = data?.lastActiveSessionId ?? null;
    return this;
  }

  __internal_toSnapshot(): FakeServerClientJSON {
    return {
      id: this.id,
      lastActiveSessionId: this.lastActiveSessionId,
      sessions: this.sessions.map(session => ({
        id: session.id,
        userId: session.user.id,
        profileVersion: session.user.profileVersion,
        activityVersion: session.activityVersion,
        lastActiveOrganizationId: session.lastActiveOrganizationId,
      })),
    };
  }
}

/**
 * Stand-in for the clerk-js instance returned by `getClerkInstance`, with the same surface the existing
 * ClerkProvider tests mock. Each fake Frontend API request runs through the `__internal_onBeforeRequest` /
 * `__internal_onAfterResponse` hooks the real `createClerkInstance` registers.
 */
export class FakeClerk {
  loaded = false;
  status = 'loading';
  client: FakeClientResource | undefined = undefined;
  session: FakeSessionResource | null | undefined = null;
  rethrowOfflineNetworkErrors = false;
  __internal_setActiveInProgress = false;
  readonly emissions: JsEmission[] = [];
  #beforeRequestHooks: BeforeRequestHook[] = [];
  #afterResponseHooks: AfterResponseHook[] = [];
  #listeners: ListenerCallback[] = [];
  #statusListeners = new Set<StatusListener>();
  #onLoadedListeners: Array<() => void> = [];
  #loading: Promise<void> | null = null;

  constructor(readonly server: FakeClerkServer) {}

  __internal_onBeforeRequest(hook: BeforeRequestHook): void {
    this.#beforeRequestHooks.push(hook);
  }

  __internal_onAfterResponse(hook: AfterResponseHook): void {
    this.#afterResponseHooks.push(hook);
  }

  async fapi<T extends FapiResponse>(
    request: (token: string | null) => Promise<T>,
    clientField: 'client' | 'response' = 'client',
    signal?: AbortSignal,
  ): Promise<T> {
    const requestInit = await this.#prepareRequest(signal);
    const response = await request(requestInit.headers.get('authorization') || null);
    const headers = new Headers(response.token ? { authorization: response.token } : {});
    const payload: FakePayload = { [clientField]: response.client };
    for (const hook of this.#afterResponseHooks) {
      await hook(requestInit, { headers, payload });
    }
    return { ...response, client: clientField === 'response' ? (payload.response ?? null) : payload.client };
  }

  async currentDeviceToken(): Promise<string | null> {
    const requestInit = await this.#prepareRequest();
    return requestInit.headers.get('authorization') || null;
  }

  async #prepareRequest(signal?: AbortSignal): Promise<FakeRequestInit> {
    const requestInit = { url: new URL('https://fapi.clerk.test/v1/client'), headers: new Headers(), signal };
    for (const hook of this.#beforeRequestHooks) {
      await hook(requestInit);
    }
    return requestInit;
  }

  load = (): Promise<void> => {
    this.#loading ??= (async () => {
      const client = await new FakeClientResource(this).fetch();
      this.updateClient(client);
      this.loaded = true;
      this.status = 'ready';
      for (const listener of [...this.#statusListeners]) {
        listener('ready');
      }
      for (const listener of this.#onLoadedListeners.splice(0)) {
        listener();
      }
    })();
    return this.#loading;
  };

  addListener = (listener: ListenerCallback, options?: { skipInitialEmit?: boolean }): (() => void) => {
    this.#listeners.push(listener);
    if (this.client && !options?.skipInitialEmit) {
      listener({ client: this.client, session: this.session });
    }
    return () => {
      this.#listeners = this.#listeners.filter(candidate => candidate !== listener);
    };
  };

  addOnLoaded = (listener: () => void): void => {
    if (this.loaded) {
      listener();
      return;
    }
    this.#onLoadedListeners.push(listener);
  };

  on = (event: 'status', listener: StatusListener): void => {
    if (event === 'status') {
      this.#statusListeners.add(listener);
    }
  };

  off = (event: 'status', listener: StatusListener): void => {
    if (event === 'status') {
      this.#statusListeners.delete(listener);
    }
  };

  updateClient = (newClient: FakeClientResource, options?: { __internal_dangerouslySkipEmit?: boolean }): void => {
    if (!this.client) {
      this.session = this.#defaultSession(newClient);
    }
    this.client = newClient;
    if (this.session) {
      const sessionId = this.session.id;
      this.session = newClient.signedInSessions.find(session => session.id === sessionId) ?? null;
    }
    if (!options?.__internal_dangerouslySkipEmit) {
      this.#emit();
    }
  };

  setActive = async ({
    session = this.session,
    organization,
  }: {
    session?: FakeSessionResource | string | null;
    organization?: string | null;
  }): Promise<void> => {
    this.__internal_setActiveInProgress = true;
    try {
      const sessionId = typeof session === 'string' ? session : (session?.id ?? null);
      if (sessionId && this.client) {
        const response = await this.fapi(token => this.server.touchSession('js', token, sessionId, organization));
        this.#applyPiggybackedClient(response);
      }
      this.session = sessionId ? (this.client?.signedInSessions.find(s => s.id === sessionId) ?? null) : null;
      this.#emit();
    } finally {
      this.__internal_setActiveInProgress = false;
    }
  };

  handleUnauthenticated = async (_options?: { broadcast?: boolean }): Promise<unknown> => {
    if (!this.client || !this.session) {
      return;
    }
    const newClient = await this.client.fetch();
    this.updateClient(newClient);
    if (this.session) {
      return;
    }
    return this.setActive({ session: null });
  };

  __internal_reloadInitialResources = async (): Promise<void> => {
    const client = this.client ?? new FakeClientResource(this);
    await client.fetch({ fetchMaxTries: 1 });
    this.updateClient(client);
    this.#emit();
  };

  async signIn(userId: string): Promise<string> {
    const response = await this.fapi(token => this.server.signIn('js', token, userId));
    if (response.status === 400) {
      throw Object.assign(new Error('Session already exists'), { code: 'session_exists' });
    }
    this.#applyPiggybackedClient(response);
    await this.setActive({ session: response.sessionId });
    return response.sessionId;
  }

  signOut = async (options?: { sessionId?: string }): Promise<void> => {
    const sessionId = options?.sessionId;
    const signsOutCurrent =
      !sessionId || (this.client?.signedInSessions.length ?? 0) <= 1 || this.session?.id === sessionId;
    if (signsOutCurrent) {
      this.session = undefined;
      this.#emit();
    }
    let response: FapiResponse;
    try {
      response = await this.fapi(token =>
        sessionId && (this.client?.signedInSessions.length ?? 0) > 1
          ? this.server.removeSession('js', token, sessionId)
          : this.server.removeAllSessions('js', token),
      );
    } catch (error) {
      if (!this.rethrowOfflineNetworkErrors || !(error instanceof TypeError)) {
        throw error;
      }
      this.session = null;
      this.#emit();
      return;
    }
    this.#applyPiggybackedClient(response);
    await this.setActive({ session: null });
  };

  async updateProfile(): Promise<void> {
    const sessionId = this.session?.id;
    if (!sessionId) {
      throw new Error('updateProfile requires an active session');
    }
    const response = await this.fapi(token => this.server.updateUser('js', token, sessionId));
    if (response.status === 401) {
      await this.handleUnauthenticated();
      return;
    }
    this.#applyPiggybackedClient(response);
  }

  /** A session token request; a 401 goes through `handleUnauthenticated` like the clerk-js fetcher. */
  async getSessionToken(): Promise<boolean> {
    const sessionId = this.session?.id;
    if (!sessionId) {
      return false;
    }
    const response = await this.fapi(token => this.server.createSessionToken('js', token, sessionId));
    if (response.status === 401) {
      await this.handleUnauthenticated();
      return false;
    }
    this.#applyPiggybackedClient(response);
    return true;
  }

  #applyPiggybackedClient(response: FapiResponse): void {
    if (response.status !== 200 || response.client === undefined) {
      return;
    }
    const client = this.client ?? new FakeClientResource(this);
    this.updateClient(client.fromJSON(response.client));
  }

  #defaultSession(client: FakeClientResource): FakeSessionResource | null {
    return (
      client.signedInSessions.find(session => session.id === client.lastActiveSessionId) ??
      client.signedInSessions[0] ??
      null
    );
  }

  #emit(): void {
    if (!this.client) {
      return;
    }
    this.emissions.push({
      sessionId: this.session?.id ?? null,
      signedInSessionIds: this.client.signedInSessions.map(session => session.id),
    });
    for (const listener of [...this.#listeners]) {
      listener({ client: this.client, session: this.session });
    }
  }
}
