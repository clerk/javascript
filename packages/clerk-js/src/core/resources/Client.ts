import type {
  ClientDeviceBindingJSON,
  ClientJSON,
  ClientJSONSnapshot,
  ClientResource,
  LastAuthenticationStrategy,
  SignedInSessionResource,
  SignInResource,
  SignUpResource,
} from '@clerk/shared/types';

import { unixEpochToDate } from '../../utils/date';
import { eventBus } from '../events';
import type { FapiResponseJSON } from '../fapiClient';
import { SessionTokenCache } from '../tokenCache';
import { shouldKeepExistingLastActiveToken } from '../tokenFreshness';
import { BaseResource, Session, SignIn, SignUp, Token } from './internal';

export function getClientResourceFromPayload<J>(responseJSON: FapiResponseJSON<J> | null): ClientResource | undefined {
  if (!responseJSON) {
    return undefined;
  }
  const clientJSON = responseJSON.client || responseJSON.meta?.client;
  return clientJSON ? Client.getOrCreateInstance().fromJSON(clientJSON) : undefined;
}

export class Client extends BaseResource implements ClientResource {
  private static instance: Client | null | undefined;
  // Bumped on every write to the client and when another tab reports a client change, so an in-flight request can tell whether newer client state landed.
  private static revision = 0;

  private static stale = false;

  static getRevision(): number {
    return Client.revision;
  }

  static markClientStale(): void {
    Client.stale = true;
    Client.revision++;
  }

  static clearClientStale(): void {
    Client.stale = false;
  }

  static isClientStale(): boolean {
    return Client.stale;
  }

  pathRoot = '/client';

  sessions: Session[] = [];
  signUp: SignUpResource = new SignUp();
  signIn: SignInResource = new SignIn();
  lastActiveSessionId: string | null = null;
  captchaBypass = false;
  cookieExpiresAt: Date | null = null;
  deviceBinding: ClientDeviceBindingJSON | null = null;
  lastAuthenticationStrategy: LastAuthenticationStrategy | null = null;
  createdAt: Date | null = null;
  updatedAt: Date | null = null;

  public static getOrCreateInstance(data: ClientJSON | ClientJSONSnapshot | null = null): Client {
    if (!Client.instance) {
      Client.instance = new Client(data);
    }
    return Client.instance;
  }

  static clearInstance() {
    Client.revision++;
    Client.stale = false;
    Client.instance = null;
  }

  static isClientResource(resource: unknown): resource is Client {
    return !!resource && resource instanceof Client;
  }

  private constructor(data: ClientJSON | ClientJSONSnapshot | null = null) {
    super();
    this.fromJSON(data);
  }

  get signUpAttempt(): SignUpResource {
    return this.signUp;
  }

  get signInAttempt(): SignInResource {
    return this.signIn;
  }

  get signedInSessions(): SignedInSessionResource[] {
    return this.sessions.filter(s => s.status === 'active' || s.status === 'pending') as SignedInSessionResource[];
  }

  create(): Promise<this> {
    return this._basePut();
  }

  fetch({ fetchMaxTries, abortSignal }: { fetchMaxTries?: number; abortSignal?: AbortSignal } = {}): Promise<this> {
    return this._baseGet({ fetchMaxTries, abortSignal });
  }

  async destroy(): Promise<void> {
    // TODO: Make it restful by introducing a DELETE /client/:id endpoint
    return this._baseDelete({ path: '/client' }).then(() => {
      SessionTokenCache.clear();
      this.resetClient();
    });
  }

  removeSessions(): Promise<ClientResource> {
    return this._baseDelete({
      path: this.path() + '/sessions',
    }).then(e => {
      SessionTokenCache.clear();
      return e as unknown as ClientResource;
    });
  }

  async __internal_signOut({ redirectUrl }: { redirectUrl: string }): Promise<{ signOutUrl?: string }> {
    const json = await BaseResource._fetch<ClientJSON>({
      method: 'DELETE',
      path: this.path() + '/sessions',
      search: { sign_out_redirect_url: redirectUrl },
    });
    this.fromJSON((json?.response || json) as ClientJSON | null);
    SessionTokenCache.clear();
    return { signOutUrl: json?.sign_out_url };
  }

  private resetClient(): void {
    Client.revision++;
    this.id = '';
    this.sessions = [];
    this.signUp = new SignUp(null);
    this.signIn = new SignIn(null);
    this.lastActiveSessionId = null;
    this.lastAuthenticationStrategy = null;
    this.cookieExpiresAt = null;
    this.deviceBinding = null;
    this.createdAt = null;
    this.updatedAt = null;
  }

  resetSignIn(): void {
    this.signIn = new SignIn(null);
    // Cast needed because this.signIn is typed as SignInResource (interface), not SignIn (class extending BaseResource)
    eventBus.emit('resource:error', { resource: this.signIn as SignIn, error: null });
  }

  resetSignUp(): void {
    this.signUp = new SignUp(null);
    // Cast needed because this.signUp is typed as SignUpResource (interface), not SignUp (class extending BaseResource)
    eventBus.emit('resource:error', { resource: this.signUp as SignUp, error: null });
  }

  clearCache(): void {
    return this.sessions.forEach(s => s.clearCache());
  }

  // isEligibleForTouch returns true if the client cookie is due to expire in 8 days or less
  isEligibleForTouch(): boolean {
    return !!this.cookieExpiresAt && this.cookieExpiresAt.getTime() - Date.now() <= 8 * 24 * 60 * 60 * 1000; // 8 days
  }

  buildTouchUrl({ redirectUrl }: { redirectUrl: URL }) {
    return BaseResource.fapiClient
      .buildUrl({
        method: 'GET',
        path: '/client/touch',
        pathPrefix: 'v1',
        search: { redirect_url: redirectUrl.toString() },
      })
      .toString();
  }

  public __internal_sendCaptchaToken(params: unknown): Promise<ClientResource> {
    return this._basePostBypass({ body: params, path: this.path() + '/verify' });
  }

  fromJSON(data: ClientJSON | ClientJSONSnapshot | null): this {
    if (data) {
      Client.revision++;
      this.id = data.id;
      const previousSignedInIds = this.signedInSessions.map(session => session.id);
      const nextSignedInIds = new Set(
        (data.sessions || [])
          .filter(session => session.status === 'active' || session.status === 'pending')
          .map(session => session.id),
      );
      const previousTokens = new Map(this.sessions.map(session => [session.id, session.lastActiveToken]));
      if (previousSignedInIds.some(id => !nextSignedInIds.has(id))) {
        SessionTokenCache.clear();
      }
      this.sessions = (data.sessions || []).map(s => {
        const previousToken = previousTokens.get(s.id);
        const incomingToken = s.last_active_token ? new Token(s.last_active_token) : null;
        if (previousToken && incomingToken && shouldKeepExistingLastActiveToken(previousToken, incomingToken)) {
          const session = new Session({
            ...s,
            last_active_token: previousToken.__internal_toSnapshot(),
          });
          session.lastActiveToken = previousToken;
          return session;
        }
        return new Session(s);
      });

      if (data.sign_up && this.signUp instanceof SignUp && this.signUp.id === data.sign_up.id) {
        this.signUp.__internal_updateFromJSON(data.sign_up);
      } else {
        this.signUp = new SignUp(data.sign_up);
      }

      if (data.sign_in && this.signIn instanceof SignIn && this.signIn.id === data.sign_in.id) {
        this.signIn.__internal_updateFromJSON(data.sign_in);
      } else {
        this.signIn = new SignIn(data.sign_in);
      }

      this.lastActiveSessionId = data.last_active_session_id;
      this.captchaBypass = data.captcha_bypass || false;
      this.cookieExpiresAt = data.cookie_expires_at ? unixEpochToDate(data.cookie_expires_at) : null;
      const db = data.device_binding;
      this.deviceBinding =
        db &&
        (db.key === 'enrolled' || db.key === 'unknown' || db.key === 'none') &&
        typeof db.frontend_api_key === 'boolean'
          ? { key: db.key, frontend_api_key: db.frontend_api_key }
          : null;
      this.lastAuthenticationStrategy = data.last_authentication_strategy || null;
      this.createdAt = unixEpochToDate(data.created_at || undefined);
      this.updatedAt = unixEpochToDate(data.updated_at || undefined);
    }

    return this;
  }

  public __internal_toSnapshot(): ClientJSONSnapshot {
    return {
      object: 'client',
      id: this.id || '',
      sessions: this.sessions.map(s => s.__internal_toSnapshot()),
      sign_up: this.signUp.__internal_toSnapshot(),
      sign_in: this.signIn.__internal_toSnapshot(),
      last_active_session_id: this.lastActiveSessionId,
      captcha_bypass: this.captchaBypass,
      cookie_expires_at: this.cookieExpiresAt ? this.cookieExpiresAt.getTime() : null,
      ...(this.deviceBinding ? { device_binding: this.deviceBinding } : {}),
      last_authentication_strategy: this.lastAuthenticationStrategy ?? null,
      created_at: this.createdAt?.getTime() ?? null,
      updated_at: this.updatedAt?.getTime() ?? null,
    };
  }

  protected path(): string {
    return this.pathRoot;
  }
}
