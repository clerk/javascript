import type { ClientResource } from '@clerk/shared/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { attachBrowserDeviceBinding } from '../browserDeviceBinding';
import { createFapiClient } from '../fapiClient';

const HOST = 'clerk.example.com';
const PUBLISHABLE_KEY = 'pk_live_Y2xlcmsuZXhhbXBsZS5jb20k';
const DISCOVER = 'POST /client/device_binding/discover';
const RESET = 'POST /client/device_binding/reset';
const GET_CLIENT = 'GET /client';
const tokensOf = (sessionId: string) => `POST /client/sessions/${sessionId}/tokens`;

type Call = { name: string; key?: string; client?: string; status: number };
type ServerClient = { id: string; key?: string; sessions: string[]; lastActive: string | null };

const realSetTimeout = globalThis.setTimeout;
const turn = async (times = 4) => {
  for (let i = 0; i < times; i++) {
    await new Promise(resolve => realSetTimeout(resolve, 1));
  }
};
const settle = () => turn(40);
const FAKE = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] as const;
const elapse = async (ms: number) => {
  for (let t = 0; t < ms; t += 500) {
    await vi.advanceTimersByTimeAsync(500);
    await turn(3);
  }
};
const elapseAndSettle = async (ms: number) => {
  await elapse(ms);
  await settle();
};
const nowSec = () => Math.floor(Date.now() / 1000);

function reply(body: unknown, status = 200) {
  const response = {
    ok: status < 300,
    status,
    statusText: '',
    headers: new Headers({ 'content-type': 'application/json' }),
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
    clone: () => reply(body, status),
  };
  return response as unknown as Response;
}
const refuse = (code: string, status = 401) => reply({ errors: [{ message: code, long_message: code, code }] }, status);

class Origin {
  jar: { client?: string; expiresAt: number } = { expiresAt: 0 };
  clients = new Map<string, ServerClient>();
  calls: Call[] = [];
  #added = 0;
  changes: Array<{ name: string; client: string }> = [];
  discovery?: () => Response | undefined | Promise<Response | undefined>;
  intercept?: (name: string) => Response | undefined | Promise<Response | undefined>;
  pause?: (call: Call, when: 'before' | 'after') => Promise<void> | undefined;

  names = (from = 0) => this.calls.slice(from).map(call => call.name);
  count = (name: string) => this.calls.filter(call => call.name === name).length;
  age = (seconds: number) => {
    this.jar.expiresAt = nowSec() + 300 - seconds;
  };
  add(key?: string, sessionCount = 1): ServerClient {
    const id = `client_${++this.#added}`;
    const sessions = Array.from({ length: sessionCount }, (_, i) => `${id.replace('client', 'sess')}_${i + 1}`);
    const client = { id, key, sessions, lastActive: sessions[0] ?? null };
    this.clients.set(id, client);
    this.jar = { client: id, expiresAt: nowSec() + 300 };
    return client;
  }

  toJSON(client: ServerClient | undefined, key?: string) {
    if (!client) {
      return null;
    }
    return {
      object: 'client',
      id: client.id,
      sign_in: null,
      sign_up: null,
      last_active_session_id: client.lastActive,
      created_at: 1,
      updated_at: Date.now(),
      sessions: client.sessions.map(id => this.sessionJSON(id)),
      device_binding: {
        key: !key ? 'none' : client.key === key ? 'enrolled' : 'unknown',
        frontend_api_key: false,
      },
    };
  }
  sessionJSON = (id: string) => ({
    object: 'session',
    id,
    status: 'active',
    expire_at: Date.now() + 86_400_000,
    abandon_at: Date.now() + 864_000_000,
    last_active_at: Date.now(),
    last_active_organization_id: null,
    last_active_token: null,
    user: { object: 'user', id: `user_${id}`, email_addresses: [], organization_memberships: [], passkeys: [] },
    public_user_data: { user_id: `user_${id}`, identifier: 'user@example.com' },
    created_at: 1,
    updated_at: Date.now(),
  });

  fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const proof = url.searchParams.get('__clerk_dpop');
    const call: Call = {
      name: `${init.method ?? 'GET'} ${url.pathname.replace('/v1', '')}`,
      key: proof ? JSON.parse(Buffer.from(proof.split('.')[0], 'base64url').toString()).jwk.x : undefined,
      client: this.jar.client,
      status: 0,
    };
    this.calls.push(call);
    const aborted = new Promise<never>((_, reject) => {
      const abort = () => reject(new DOMException('Aborted', 'AbortError'));
      init.signal?.addEventListener('abort', abort);
      if (init.signal?.aborted) {
        abort();
      }
    });
    const answer = async () => {
      await this.pause?.(call, 'before');
      if (init.signal?.aborted) {
        return aborted;
      }
      const response = (await this.intercept?.(call.name)) ?? (await this.route(call));
      document.cookie = `__client_uat=${this.jar.client?.replace('client_', '') ?? 0}; path=/`;
      call.status = response.status;
      await this.pause?.(call, 'after');
      return response;
    };
    return Promise.race([answer(), aborted]);
  };

  async route({ name, key }: Call): Promise<Response> {
    const client = this.clients.get(this.jar.client ?? '');
    const left = this.jar.expiresAt - nowSec();
    if (name === 'GET /environment') {
      return reply(environment());
    }
    if (name === RESET) {
      this.clients.delete(this.jar.client ?? '');
      this.jar = { expiresAt: 0 };
      return reply({ object: 'device_binding_reset', reset: true });
    }
    if (name === DISCOVER) {
      const custom = await this.discovery?.();
      const action = client?.key === key ? { action: 'resume', session_id: client?.lastActive } : { action: 'reset' };
      return (
        custom ??
        (client ? reply({ object: 'device_binding_discovery', ...action }) : refuse('authentication_invalid', 401))
      );
    }
    const sessionId = /^POST \/client\/sessions\/([^/]+)\/(?:tokens|touch)$/.exec(name)?.[1];
    if (sessionId && !client) {
      return refuse('authentication_invalid');
    }
    if (sessionId && name.endsWith('tokens')) {
      if (left <= 60 && client?.key !== key) {
        return refuse('device_binding_key_mismatch');
      }
      if (!client?.sessions.includes(sessionId)) {
        return refuse('resource_not_found', 404);
      }
      if (left <= 60) {
        this.age(0);
      }
      const claims = { sid: sessionId, sub: `user_${sessionId}`, iat: nowSec(), exp: nowSec() + 60 };
      const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
      return reply({ object: 'token', jwt: `${part({ alg: 'RS256' })}.${part(claims)}.c2ln` });
    }
    if (client?.sessions.length && left <= 0) {
      return refuse('device_binding_credential_invalid');
    }
    if (name === GET_CLIENT) {
      return reply({ response: this.toJSON(client, key), client: null });
    }
    if (sessionId) {
      return client?.sessions.includes(sessionId)
        ? reply({ response: this.sessionJSON(sessionId), client: this.toJSON(client, key) })
        : refuse('resource_not_found', 404);
    }
    if (client && client.key !== key) {
      return refuse('device_binding_key_mismatch');
    }
    const signedIn = client ?? this.add(key);
    this.changes.push({ name, client: signedIn.id });
    return reply({
      response: { object: 'sign_in', id: 'sia_1', status: 'complete', created_session_id: signedIn.sessions[0] },
      client: this.toJSON(signedIn, key),
    });
  }
}

const environment = () => ({
  object: 'environment',
  id: 'env_1',
  auth_config: { object: 'auth_config', single_session_mode: false },
  display_config: {
    object: 'display_config',
    id: 'display_1',
    instance_environment_type: 'production',
    home_url: 'https://app.example.com',
    sign_in_url: 'https://app.example.com/sign-in',
    sign_up_url: 'https://app.example.com/sign-up',
    captcha_heartbeat: false,
  },
  user_settings: { attributes: {}, social: {}, sign_in: {}, sign_up: {}, password_settings: {}, actions: {} },
  organization_settings: { enabled: false, actions: {}, domains: {} },
  maintenance_mode: false,
  native_device_binding: 'off',
  web_device_binding: 'enforce',
});

class KeyStore {
  records = new Map<string, any>();
  state: 'ready' | 'blocked' | 'silent' = 'ready';
  reads = 0;
  holdOpen?: (resume: () => void) => boolean;
  closed = 0;
  inserts = 0;
  transactions = 0;
  get key(): string | undefined {
    return this.records.get(HOST)?.publicJwk.x;
  }
  #request = (run: () => unknown, done?: () => void, hold?: KeyStore['holdOpen']) => {
    const request: Record<string, any> = {};
    const settle = () => {
      const event = new Event('settled', { cancelable: true });
      try {
        request.result = run();
        request.onsuccess?.(event);
      } catch (error) {
        request.error = error;
        request.onerror?.(event);
      }
      done?.();
    };
    if (!hold?.(settle)) {
      queueMicrotask(settle);
    }
    return request;
  };
  open = () => {
    this.reads++;
    const transaction = () => {
      this.transactions++;
      const tx: Record<string, any> = {};
      const request = (run: () => unknown) => this.#request(run, () => tx.oncomplete?.(new Event('complete')));
      tx.objectStore = () => ({
        get: (id: string) => request(() => this.records.get(id)),
        add: (record: unknown, id: string) =>
          request(() => {
            this.inserts++;
            if (this.records.has(id)) {
              throw new DOMException('Key already exists', 'ConstraintError');
            }
            this.records.set(id, record);
          }),
      });
      return tx;
    };
    if (this.state === 'silent') {
      return {};
    }
    return this.#request(
      () => {
        if (this.state === 'blocked') {
          throw new DOMException('Blocked', 'UnknownError');
        }
        return { objectStoreNames: { contains: () => true }, close: () => this.closed++, transaction };
      },
      undefined,
      this.holdOpen,
    );
  };
}

function createStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: key => items.get(key) ?? null,
    key: index => [...items.keys()][index] ?? null,
    removeItem: key => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

function createLocks() {
  const tails = new Map<string, Promise<unknown>>();
  return {
    request: (name: string, ...rest: any[]) => {
      const run = rest.at(-1) as () => Promise<unknown>;
      const work = (tails.get(name) ?? Promise.resolve()).then(run);
      tails.set(
        name,
        work.catch(() => {}),
      );
      return work;
    },
  };
}

let server: Origin;
let store: KeyStore;
let messages: unknown[];
let cleanups: Array<() => void>;

async function openTab({ poll = false, turns = 40 } = {}) {
  vi.resetModules();
  const [{ Clerk }, { SessionCookiePoller }] = await Promise.all([
    import('../clerk'),
    import('../auth/SessionCookiePoller'),
  ]);
  const start = vi.spyOn(SessionCookiePoller.prototype, 'startPollingForSessionToken');
  const stop = SessionCookiePoller.prototype.stopPollingForSessionToken;
  if (poll) {
    cleanups.push(() => start.mock.contexts.forEach(poller => stop.call(poller as any)));
  } else {
    start.mockImplementation(() => {});
  }
  const clerk = new Clerk(PUBLISHABLE_KEY);
  await clerk.load();
  await turn(turns);
  return clerk;
}
type Tab = Awaited<ReturnType<typeof openTab>>;

async function signIn(tab: Tab, turns = 40) {
  const { createdSessionId } = await tab.client!.signIn.create({ identifier: 'user@example.com' });
  await tab.setActive({ session: createdSessionId });
  await turn(turns);
}

function clearSiteData() {
  store.records.clear();
  localStorage.clear();
  server.jar = { expiresAt: 0 };
}

async function openStaleTab() {
  const stale = await openTab();
  await signIn(stale);
  clearSiteData();
  const healthy = await openTab();
  await signIn(healthy);
  expect(stale.client?.id).toBe('client_1');
  expect(healthy.client?.id).toBe('client_2');
  return { stale, healthy };
}

async function openTabWithNewKey() {
  const tab = await openTab();
  await tab.client!.reload();
  return tab;
}

const renewToken = (tab: Tab) => tab.session?.getToken({ skipCache: true }).catch(() => null);

function openBrowser() {
  server = new Origin();
  store = new KeyStore();
  messages = [];
  cleanups = [];
  const url = new URL('https://app.example.com/dashboard');
  vi.stubGlobal('location', {
    href: url.href,
    origin: url.origin,
    protocol: url.protocol,
    host: url.host,
    hostname: url.hostname,
    port: '',
    pathname: url.pathname,
    search: '',
    hash: '',
    assign: vi.fn(),
    replace: vi.fn(),
    reload: vi.fn(),
  });
  vi.stubGlobal('indexedDB', { open: store.open });
  vi.stubGlobal('localStorage', createStorage());
  vi.stubGlobal('sessionStorage', createStorage());
  vi.stubGlobal('fetch', server.fetch);
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      postMessage = (message: unknown) => messages.push(message);
      addEventListener = () => {};
    },
  );
  Object.defineProperty(navigator, 'locks', { value: createLocks(), configurable: true });
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  for (const target of [window, document]) {
    const add = vi.spyOn(target, 'addEventListener');
    cleanups.push(() => add.mock.calls.forEach(([type, listener]) => target.removeEventListener(type, listener)));
  }
}

function closeBrowser() {
  cleanups.forEach(cleanup => cleanup());
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (navigator as { locks?: unknown }).locks;
  delete (window as Window)['__internal_onBeforeSetActive'];
  delete (window as Window)['__internal_onAfterSetActive'];
  for (const cookie of document.cookie.split('; ')) {
    document.cookie = `${cookie.split('=')[0]}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
}

beforeEach(openBrowser);
afterEach(closeBrowser);

const startSignIn = (tab: Tab) => tab.client!.signIn.create({ identifier: 'user@example.com' }).catch(() => null);
const codeOf = (error: any): string => error?.errors?.[0]?.code ?? error?.code ?? String(error);
const outcomeOf = (work: Promise<unknown> | undefined) => {
  const result = { value: 'pending' };
  void work?.then(
    () => (result.value = 'ok'),
    error => (result.value = codeOf(error)),
  );
  return result;
};

async function openTabWithLostKey() {
  const tab = await openTab();
  await signIn(tab);
  server.clients.get(server.jar.client!)!.key = 'lost';
  server.age(301);
  return tab;
}

function holdKeyLock() {
  let release!: () => void;
  const held = new Promise<void>(resolve => (release = resolve));
  void navigator.locks.request(`__clerk_device_binding:${HOST}`, () => held);
  return release;
}

describe('a tab that missed a new sign-in', () => {
  const actions = {
    'renews its token': renewToken,
    'gets focus': async () => {
      window.dispatchEvent(new Event('focus'));
      await settle();
    },
    'loads the client': async (tab: Tab) => expect((await tab.client!.reload()).id).toBe('client_2'),
    'starts a sign-in': startSignIn,
  };

  it.each([
    ['renews its token', 245],
    ['renews its token', 301],
    ['gets focus', 301],
    ['loads the client', 301],
    ['starts a sign-in', 0],
    ['starts a sign-in', 245],
    ['starts a sign-in', 301],
  ] as const)('keeps the new client when it %s and the credential is %i s old', async (action, age) => {
    const { stale, healthy } = await openStaleTab();
    const before = server.changes.length;
    server.age(age);

    await actions[action](stale);
    await settle();

    expect(server.count(RESET)).toBe(0);
    expect(server.jar.client).toBe('client_2');
    expect(server.changes.slice(before)).toEqual([]);
    expect(stale.client?.id).toBe('client_2');
    expect(stale.session).toBeNull();
    expect(await healthy.session?.getToken({ skipCache: true })).toBeTruthy();
    expect(healthy.session?.id).toBe('sess_2_1');
  });

  it('keeps the new client when the tab already loaded it and still signs with its old key', async () => {
    const { stale, healthy } = await openStaleTab();
    await stale.client!.reload();
    expect(stale.client?.id).toBe('client_2');
    server.age(301);

    await renewToken(stale);
    await settle();

    expect(server.count(RESET)).toBe(0);
    expect(server.jar.client).toBe('client_2');
    expect(server.calls.at(-1)?.key).toBe(store.key);
    expect(await healthy.session?.getToken({ skipCache: true })).toBeTruthy();
  });

  it('does not repeat a change on the client that another tab signed in with the same key', async () => {
    const stale = await openTab();
    await signIn(stale);
    server.jar = { expiresAt: 0 };
    const healthy = await openTab();
    await signIn(healthy);
    const before = server.changes.length;
    server.age(301);

    await stale.client!.signIn.create({ identifier: 'user@example.com' }).catch(() => null);
    await settle();

    expect(server.changes.slice(before)).toEqual([]);
    expect(server.count(RESET)).toBe(0);
    expect(stale.client?.id).toBe('client_2');
  });
});

describe('a tab whose key the server no longer knows', () => {
  it.each(['blocked', 'silent'] as const)('does not reset while the key store is %s', async state => {
    const tab = await openTabWithLostKey();
    store.state = state;
    vi.useFakeTimers({ toFake: [...FAKE] });
    const settled = vi.fn();

    void renewToken(tab)?.then(settled);
    await elapse(12_000);

    expect(settled).toHaveBeenCalled();
    expect(server.count(DISCOVER)).toBe(1);

    expect(server.count(RESET)).toBe(0);
    expect(server.jar.client).toBe('client_1');
    expect(tab.session?.id).toBe('sess_1_1');
  });

  it('does not reset when another tab stores a key while discovery runs', async () => {
    const tab = await openTabWithLostKey();
    server.discovery = async () => {
      server.discovery = undefined;
      clearSiteData();
      await signIn(await openTab());
      return reply({ object: 'device_binding_discovery', action: 'reset' });
    };

    await renewToken(tab);
    await settle();

    expect(server.count(RESET)).toBe(0);
    expect(server.jar.client).toBe('client_2');
    expect(tab.client?.id).toBe('client_2');
  });

  it('stores its key again before it resets once when the store is empty', async () => {
    const tab = await openTabWithLostKey();
    const key = store.key;
    store.records.clear();

    await renewToken(tab);
    await settle();

    expect(store.key).toBe(key);
    expect(server.count(RESET)).toBe(1);
  });

  it('tells the app about the reset the same way as about a session that ended elsewhere', async () => {
    const follow = async (tab: Tab, end: () => void, act: (tab: Tab) => Promise<unknown>) => {
      const hooks: string[] = [];
      const listener = vi.fn();
      Object.assign(window, {
        __internal_onBeforeSetActive: (intent?: string) => void hooks.push(`before ${intent}`),
        __internal_onAfterSetActive: () => void hooks.push('after'),
      });
      tab.addListener(listener);
      messages.length = 0;
      end();
      await act(tab);
      await settle();
      expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ session: null, user: null }));
      expect(tab.client?.signedInSessions).toEqual([]);
      return { hooks: [...hooks], messages: [...messages] };
    };

    const ended = await openTab();
    await signIn(ended);
    const expected = await follow(ended, clearSiteData, renewToken);
    expect(expected).toEqual({ hooks: ['before sign-out', 'after'], messages: [{ type: 'signout' }] });

    for (const act of [renewToken, (tab: Tab) => tab.client!.reload()]) {
      const resets = server.count(RESET);
      const tab = await openTab();
      await signIn(tab);
      const { id } = tab.client!;
      const lose = () => {
        server.clients.get(id!)!.key = 'lost';
        server.age(301);
      };
      expect(await follow(tab, lose, act)).toEqual(expected);
      expect(server.count(RESET)).toBe(resets + 1);
      expect(window.location.assign).not.toHaveBeenCalled();
      expect(window.location.replace).not.toHaveBeenCalled();
    }
  });
});

it('does not treat the automatic first session as selected after setActive fails', async () => {
  const opened = await openTab();
  await signIn(opened);
  const client = server.add(store.key, 2);
  client.lastActive = null;
  const tab = await openTab();
  expect(tab.session?.id).toBe('sess_2_1');
  server.intercept = name => (name === 'POST /client/sessions/sess_2_2/touch' ? refuse('boom', 500) : undefined);
  await expect(tab.setActive({ session: 'sess_2_2', navigate: () => {} })).rejects.toThrow();
  server.intercept = undefined;
  server.discovery = () => reply({ object: 'device_binding_discovery', action: 'unavailable' });
  server.age(301);
  const from = server.calls.length;

  await tab.client!.reload().catch(() => null);

  expect(server.names(from)).toEqual([GET_CLIENT, DISCOVER]);
  expect(tab.session?.id).toBe('sess_2_1');

  server.age(0);
  await tab.setActive({ session: 'sess_2_1' });
  server.age(301);
  const selected = server.calls.length;
  await tab.client!.reload();
  expect(server.names(selected)).toEqual([GET_CLIENT, tokensOf('sess_2_1'), GET_CLIENT]);
});

describe('recovery that cannot succeed', () => {
  const stuck = () => reply({ object: 'device_binding_discovery', action: 'unavailable' });

  it('asks at most three times a minute in a focused tab and at once after a sleep', async () => {
    const opened = await openTab();
    await signIn(opened);
    vi.useFakeTimers({ toFake: [...FAKE] });
    const loading = openTab({ poll: true });
    await elapse(1_000);
    const tab = await loading;
    expect(tab.session?.id).toBe('sess_1_1');
    server.clients.get('client_1')!.key = 'lost';
    server.discovery = stuck;
    vi.setSystemTime(Date.now() + 600_000);
    const tokens = server.count(tokensOf('sess_1_1'));

    await elapse(60_000);

    expect(server.count(tokensOf('sess_1_1')) - tokens).toBeGreaterThan(20);
    expect(server.count(DISCOVER)).toBeGreaterThan(0);
    expect(server.count(DISCOVER)).toBeLessThanOrEqual(3);

    const asked = server.count(DISCOVER);
    vi.setSystemTime(Date.now() + 600_000);
    await elapse(2_000);
    expect(server.count(DISCOVER)).toBe(asked + 1);

    server.clients.get('client_1')!.key = store.key;
    await elapse(2_000);
    expect(server.count(DISCOVER)).toBe(asked + 1);
    expect(server.calls.filter(call => call.name === tokensOf('sess_1_1')).at(-1)?.status).toBe(200);
    expect(server.count(RESET)).toBe(0);
  });

  function attach() {
    const state = { clientId: 'client_1', sessionId: 'sess_1_1', now: Date.now() };
    const fapiClient = createFapiClient({
      frontendApi: HOST,
      instanceType: 'production',
      getSessionId: () => state.sessionId,
    });
    attachBrowserDeviceBinding(fapiClient, {
      frontendApi: HOST,
      isEnabled: () => true,
      now: () => state.now,
      getSessionId: () => state.sessionId,
      getClient: () =>
        ({
          id: state.clientId,
          lastActiveSessionId: state.sessionId,
          signedInSessions: [{ id: state.sessionId }],
          deviceBinding: { key: 'enrolled', frontend_api_key: false },
        }) as unknown as ClientResource,
      applyClient: () => {},
    });
    server.add('lost');
    server.age(301);
    server.discovery = stuck;
    const post = (path: string) => fapiClient.request({ method: 'POST', path: path as any }, { fetchMaxTries: 1 });
    const ask = () => post(`/client/sessions/${state.sessionId}/tokens`);
    return { state, post, ask };
  }

  it('waits longer each time, up to five minutes', async () => {
    const { state, ask } = attach();
    const askedAt: number[] = [];
    const start = state.now;
    for (let t = 0; t <= 1_200; t += 5) {
      state.now = start + t * 1_000;
      const before = server.count(DISCOVER);
      await ask();
      if (server.count(DISCOVER) > before) {
        askedAt.push(t);
      }
    }
    expect(askedAt).toEqual([0, 5, 20, 65, 200, 500, 800, 1_100]);
  });

  it.each<[string, (tab: ReturnType<typeof attach>) => unknown]>([
    ['the client changes', ({ state }) => (state.clientId = 'client_9')],
    ['the session changes', ({ state }) => (state.sessionId = 'sess_9')],
    ['the user signs in', ({ post }) => post('/client/sign_ins')],
    ['another tab changes the client cookie', () => (document.cookie = '__client_uat_abc=1; path=/')],
    [
      'another tab stores a new key',
      async () => {
        const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-384' }, false, ['sign', 'verify']);
        const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', pair.publicKey);
        store.records.set(HOST, { privateKey: pair.privateKey, publicJwk: { kty, crv, x, y }, createdAt: 1 });
      },
    ],
  ])('asks again at once when %s', async (_name, change) => {
    const tab = attach();
    await tab.ask();
    await tab.ask();
    expect(server.count(DISCOVER)).toBe(1);

    await change(tab);
    await tab.ask();
    await tab.ask();

    expect(server.count(DISCOVER)).toBe(2);
  });

  it('asks again at once after one request that got no answer', async () => {
    const { ask } = attach();
    server.discovery = () => refuse('internal_error', 503);
    await ask();
    await ask();
    expect(server.count(DISCOVER)).toBe(2);
    await ask();
    expect(server.count(DISCOVER)).toBe(2);
  });
});

describe('a key that is no longer stored', () => {
  async function expectSecondTabToWork(tab: Tab, clientId: string) {
    const second = await openTab();
    expect(second.client?.id).toBe(clientId);
    for (const age of [245, 301]) {
      server.age(age);
      expect(await renewToken(second)).toBeTruthy();
      server.age(age);
      expect(await renewToken(tab)).toBeTruthy();
    }
    expect(new Set(server.calls.slice(-4).map(call => call.key))).toEqual(new Set([store.key]));
    expect(server.count(RESET)).toBe(0);
    expect(server.jar.client).toBe(clientId);
  }

  it('is stored again when the user signs in after clearing site data', async () => {
    const tab = await openTab();
    await signIn(tab);
    const key = store.key;
    clearSiteData();
    await renewToken(tab);
    await settle();
    expect(tab.session).toBeFalsy();

    await signIn(tab);

    expect(store.key).toBe(key);
    await expectSecondTabToWork(tab, 'client_2');
  });

  it('is stored again by the next token request when only the key store was emptied', async () => {
    const tab = await openTab();
    await signIn(tab);
    const key = store.key;
    store.records.clear();

    expect(await renewToken(tab)).toBeTruthy();

    expect(store.key).toBe(key);
    await expectSecondTabToWork(tab, 'client_1');
  });

  it('gives way to the key of another tab when the user signs in again', async () => {
    const tab = await openTab();
    await signIn(tab);
    const oldKey = store.key;
    clearSiteData();
    const second = await openTabWithNewKey();
    const key = store.key;
    expect(key).not.toBe(oldKey);
    await renewToken(tab);
    await settle();

    await signIn(tab);

    expect(server.clients.get('client_2')?.key).toBe(key);
    expect(store.key).toBe(key);
    await second.client!.reload();
    await expectSecondTabToWork(tab, 'client_2');
  });

  it('does not bind a new client while the tab still shows the old session', async () => {
    const tab = await openTab();
    await signIn(tab);
    clearSiteData();
    await openTabWithNewKey();
    const before = server.changes.length;

    const first = outcomeOf(tab.client!.signIn.create({ identifier: 'user@example.com' }));
    await settle();

    expect(first.value).toBe('device_binding_key_mismatch');
    expect(server.changes.slice(before)).toEqual([]);
    expect(tab.session).toBeFalsy();

    await signIn(tab);
    expect(server.clients.get('client_2')?.key).toBe(store.key);
    await expectSecondTabToWork(tab, 'client_2');
  });

  it.each(['blocked', 'silent'] as const)('is stored at the next request after the store was %s', async state => {
    const tab = await openTab();
    await signIn(tab);
    const key = store.key;
    store.records.clear();
    store.state = state;
    vi.useFakeTimers({ toFake: [...FAKE] });

    const first = outcomeOf(renewToken(tab));
    await elapse(1_500);
    expect(first.value).toBe('ok');
    expect(server.calls.at(-1)?.key).toBe(key);

    store.state = 'ready';
    const second = outcomeOf(renewToken(tab));
    await elapseAndSettle(500);
    expect(second.value).toBe('ok');
    expect(store.key).toBe(key);
  });

  it.each(['Web Locks', 'fallback'])('restores the key after an insertion stalls under %s', async lock => {
    if (lock === 'fallback') {
      delete (navigator as { locks?: unknown }).locks;
    }
    const first = await openTab();
    await signIn(first);
    const key = store.key;
    store.records.clear();

    const heldOpen = store.reads + 2;
    let hold!: (resume: () => void) => void;
    const stalled = new Promise<() => void>(resolve => {
      hold = resolve;
    });
    store.holdOpen = resume => {
      if (store.reads !== heldOpen) {
        return false;
      }
      hold(resume);
      return true;
    };
    vi.useFakeTimers({ toFake: [...FAKE] });

    const initial = outcomeOf(renewToken(first));
    const resume = await stalled;
    await elapseAndSettle(5_500);
    expect(initial.value).toBe('ok');
    expect(store.key).toBeUndefined();

    const retry = outcomeOf(renewToken(first));
    await elapseAndSettle(5_500);
    expect(retry.value).toBe('ok');
    expect(store.key).toBe(key);

    const closed = store.closed;
    const transactions = store.transactions;
    resume();
    await settle();
    expect(store.closed).toBe(closed + 1);
    expect(store.transactions).toBe(transactions);
    expect(store.key).toBe(key);

    const opening = openTab();
    await elapseAndSettle(500);
    const second = await opening;
    server.age(301);
    const renewing = renewToken(second);
    await elapseAndSettle(500);
    expect(await renewing).toBeTruthy();
    expect(server.calls.at(-1)?.key).toBe(key);
    expect(server.count(RESET)).toBe(0);
  });

  it('is not added while another tab resets', async () => {
    const resetting = await openTabWithLostKey();
    server.age(0);
    const tab = await openTab();
    server.age(301);
    let answer!: () => void;
    const answered = new Promise<void>(resolve => (answer = resolve));
    server.pause = (call, when) => (call.name === RESET && when === 'before' ? answered : undefined);
    const reset = outcomeOf(renewToken(resetting));
    await settle();
    expect(server.count(RESET)).toBe(1);
    clearSiteData();
    const created = outcomeOf(tab.client!.signIn.create({ identifier: 'user@example.com' }));
    await settle();
    expect(server.jar.client).toBeUndefined();

    answer();
    await settle();

    expect(reset.value).toBe('ok');
    expect(created.value).toBe('ok');
    expect(server.jar.client).toBe('client_2');
    expect(server.clients.get('client_2')?.key).toBe(store.key);
  });
});

describe('a reset that origin did not confirm', () => {
  const failures: Record<string, () => Response | Promise<Response>> = {
    'a network error': () => Promise.reject(new TypeError('Failed to fetch')),
    'a 503': () => refuse('service_unavailable', 503),
    'a 403': () => refuse('device_binding_enrollment_invalid', 403),
    'a malformed 200': () => reply({}),
    'no answer': () => new Promise(() => {}),
  };

  it.each(Object.keys(failures))('is tried again at the next sign-in after %s', async failure => {
    const tab = await openTabWithLostKey();
    vi.useFakeTimers({ toFake: [...FAKE] });
    server.intercept = name => (name === RESET ? failures[failure]() : undefined);
    const renewal = outcomeOf(renewToken(tab));
    await elapse(6_000);
    expect(renewal.value).not.toBe('pending');
    expect(server.count(RESET)).toBe(1);
    expect(tab.session?.id).toBe('sess_1_1');

    void renewToken(tab);
    await elapseAndSettle(1_000);
    expect(server.count(RESET)).toBe(1);

    server.intercept = undefined;
    const click = outcomeOf(tab.client!.signIn.create({ identifier: 'user@example.com' }));
    await elapseAndSettle(500);
    expect(click.value).toBe('device_binding_credential_invalid');
    expect(server.count(RESET)).toBe(2);
    expect(tab.session).toBeNull();

    const again = signIn(tab);
    await elapseAndSettle(500);
    await again;
    expect(tab.client?.id).toBe('client_2');
    server.age(301);
    const renewed = outcomeOf(renewToken(tab));
    await elapseAndSettle(500);
    expect(renewed.value).toBe('ok');
    expect(server.count(RESET)).toBe(2);
  });

  it('is repeated by the poller only as often as the backoff allows', async () => {
    const opened = await openTab();
    await signIn(opened);
    vi.useFakeTimers({ toFake: [...FAKE] });
    const loading = openTab({ poll: true });
    await elapse(1_000);
    const tab = await loading;
    server.clients.get('client_1')!.key = 'lost';
    let failing = true;
    server.intercept = name => (failing && name === RESET ? refuse('service_unavailable', 503) : undefined);
    vi.setSystemTime(Date.now() + 600_000);

    await elapse(60_000);
    expect(server.count(RESET)).toBe(3);
    expect(tab.session?.id).toBe('sess_1_1');

    failing = false;
    await elapse(100_000);
    expect(server.count(RESET)).toBe(4);
    expect(tab.session).toBeNull();
  }, 20_000);
});

describe('recovery waits', () => {
  it('never for itself when the client request it sends is refused once more', async () => {
    const tab = await openTab();
    await signIn(tab);
    server.jar = { expiresAt: 0 };
    await signIn(await openTab());
    server.age(301);
    let refusals = 1;
    server.intercept = name => {
      if (name === GET_CLIENT && refusals-- > 0) {
        server.age(301);
      }
      return undefined;
    };

    const first = outcomeOf(tab.client!.signIn.create({ identifier: 'user@example.com' }));
    await settle();
    expect(first.value).toBe('device_binding_credential_invalid');

    server.age(301);
    const second = outcomeOf(tab.client!.reload());
    await settle();
    expect(second.value).toBe('ok');
    expect(tab.client?.id).toBe('client_2');
    expect(server.count(RESET)).toBe(0);
  });

  it.each([
    ['the renewal', tokensOf('sess_1_1'), 12_000],
    ['discovery', DISCOVER, 12_000],
    ['the reset', RESET, 7_000],
    ['the client request after a reset', GET_CLIENT, 12_000],
  ])('at most a fixed time for %s', async (_name, silent, limit) => {
    const tab = await openTabWithLostKey();
    const key = store.key;
    vi.useFakeTimers({ toFake: [...FAKE] });
    server.intercept = name => (name === silent ? new Promise(() => {}) : undefined);
    const loads = server.count(GET_CLIENT);

    const change = outcomeOf(tab.client!.signIn.create({ identifier: 'user@example.com' }));
    await elapse(limit);
    expect(change.value).toBe('device_binding_credential_invalid');
    expect(server.count(GET_CLIENT) - loads).toBe(silent === GET_CLIENT ? 1 : 0);

    server.intercept = undefined;
    server.clients.forEach(client => (client.key = key));
    const next = outcomeOf(tab.client!.signIn.create({ identifier: 'user@example.com' }));
    await elapseAndSettle(500);
    expect(next.value).toBe('ok');
  });

  it('at most five seconds for the key lock, and does not reset when it gets the lock later', async () => {
    const tab = await openTabWithLostKey();
    vi.useFakeTimers({ toFake: [...FAKE] });
    const release = holdKeyLock();

    const renewal = outcomeOf(renewToken(tab));
    const click = outcomeOf(tab.client!.signIn.create({ identifier: 'user@example.com' }));
    await elapse(4_000);
    expect([renewal.value, click.value]).toEqual(['pending', 'pending']);
    await elapse(2_000);
    expect(renewal.value).not.toBe('pending');
    expect(click.value).toBe('device_binding_credential_invalid');

    release();
    await elapseAndSettle(1_000);
    expect(server.count(RESET)).toBe(0);
    expect(tab.session?.id).toBe('sess_1_1');

    void startSignIn(tab);
    await elapseAndSettle(1_000);
    expect(server.count(RESET)).toBe(1);
  });

  it('not for the key lock in a healthy new tab or in a tab with an old key', async () => {
    const { stale } = await openStaleTab();
    server.age(301);
    holdKeyLock();

    const fresh = await Promise.race([openTab(), turn(400)]);

    expect(fresh?.status).toBe('ready');
    expect(fresh?.session?.id).toBe('sess_2_1');

    server.age(301);
    await Promise.race([renewToken(stale), turn(200)]);
    await settle();
    expect(stale.client?.id).toBe('client_2');
    expect(server.count(RESET)).toBe(0);
  });

  it('at most five seconds for another tab whose reset gets no answer', async () => {
    const blocked = await openTabWithLostKey();
    server.age(0);
    const tab = await openTab();
    server.age(301);
    vi.useFakeTimers({ toFake: [...FAKE] });
    let silent = true;
    server.intercept = name => {
      if (name !== RESET || !silent) {
        return undefined;
      }
      silent = false;
      return new Promise(() => {});
    };
    const first = outcomeOf(renewToken(blocked));
    await elapse(1_000);
    const second = outcomeOf(renewToken(tab));

    await elapse(6_000);

    expect([first.value, second.value]).not.toContain('pending');
    expect(server.count(RESET)).toBe(2);
    expect(server.jar.client).toBeUndefined();
    expect(tab.session).toBeNull();
  });

  it('at most five seconds for the first key', async () => {
    const tab = await openTab();
    vi.useFakeTimers({ toFake: [...FAKE] });
    const release = holdKeyLock();
    const click = outcomeOf(tab.client!.signIn.create({ identifier: 'user@example.com' }));
    await elapseAndSettle(6_000);
    expect(click.value).toBe('ok');
    expect(server.calls.at(-1)?.key).toBeUndefined();

    release();
    await elapseAndSettle(5_000);
    server.jar = { expiresAt: 0 };
    const signedIn = signIn(tab);
    await elapseAndSettle(500);
    await signedIn;
    expect(store.key).toBeTruthy();
    expect(server.clients.get('client_2')?.key).toBe(store.key);
  });
});

describe('recovery works again without a reload', () => {
  describe.each(['Web Locks', 'fallback'])('first-key storage recovery with %s', lock => {
    it.each([
      ['locked recheck', 2],
      ['insertion', 3],
    ] as const)('recovers in two tabs after a stalled open for %s', async (_stage, openNumber) => {
      if (lock === 'fallback') {
        delete (navigator as { locks?: unknown }).locks;
      }
      vi.useFakeTimers({ toFake: [...FAKE] });
      store.state = 'blocked';
      const firstOpen = openTab();
      await elapseAndSettle(500);
      const first = await firstOpen;
      const secondOpen = openTab();
      await elapseAndSettle(500);
      const second = await secondOpen;
      await elapseAndSettle(10_000);
      store.state = 'ready';
      const stalledOpen = store.reads + openNumber;
      let hold!: (resume: () => void) => void;
      const stalled = new Promise<() => void>(resolve => (hold = resolve));
      store.holdOpen = resume => {
        if (store.reads !== stalledOpen) {
          return false;
        }
        hold(resume);
        return true;
      };

      const unsigned = first.client!.reload();
      const resume = await stalled;
      await elapseAndSettle(5_000);
      await unsigned;
      expect(server.calls.at(-1)).toMatchObject({ name: GET_CLIENT, key: undefined });
      expect(store.key).toBeUndefined();

      await elapseAndSettle(10_000);
      const next = lock === 'Web Locks' ? second : first;
      const recovering = next.client!.reload();
      await elapseAndSettle(250);
      await recovering;
      const winner = store.key;
      expect(winner).toBeDefined();
      expect(server.calls.at(-1)).toMatchObject({ name: GET_CLIENT, key: winner });

      const closed = store.closed;
      const reads = store.reads;
      const transactions = store.transactions;
      resume();
      await settle();
      expect(store.closed).toBe(closed + 1);
      expect(store.reads).toBe(reads);
      expect(store.transactions).toBe(transactions);
      expect(store.inserts).toBe(1);
      expect(store.key).toBe(winner);

      await first.client!.reload();
      expect(server.calls.at(-1)).toMatchObject({ name: GET_CLIENT, key: winner });
      expect(await startSignIn(second)).not.toBeNull();
      expect(server.calls.find(call => call.name === 'POST /client/sign_ins')?.key).toBe(winner);
      expect(store.key).toBe(winner);
      expect(server.count(RESET)).toBe(0);
    });
  });

  it('after the key store failed while the tab loaded', async () => {
    await signIn(await openTab());
    vi.useFakeTimers({ toFake: [...FAKE] });
    store.state = 'blocked';
    const opening = openTab();
    await elapseAndSettle(500);
    const tab = await opening;
    expect(server.calls.at(-1)?.key).toBeUndefined();
    store.state = 'ready';
    await elapseAndSettle(10_000);
    server.age(301);

    expect(await renewToken(tab)).toBeTruthy();
    expect(server.calls.at(-1)?.key).toBe(store.key);
  });

  it('after the first store read times out while a tab is loading', async () => {
    await signIn(await openTab());
    const key = store.key;
    store.state = 'silent';
    vi.useFakeTimers({ toFake: [...FAKE] });
    const opening = openTab();
    await elapseAndSettle(11_000);
    const tab = await opening;
    expect(tab.session?.id).toBe('sess_1_1');
    expect(server.calls.at(-1)?.key).toBeUndefined();

    store.state = 'ready';
    server.age(301);
    const from = server.calls.length;
    expect((await tab.client!.reload()).id).toBe('client_1');

    expect(server.calls.slice(from).map(({ name, status, key: proofKey }) => [name, status, proofKey])).toEqual([
      [GET_CLIENT, 401, key],
      [tokensOf('sess_1_1'), 200, key],
      [GET_CLIENT, 200, key],
    ]);
    expect(store.key).toBe(key);
    expect(server.count(RESET)).toBe(0);
  });

  it('after the recovery code failed to load once', async () => {
    const tab = await openTab();
    await signIn(tab);
    server.age(301);
    let failing = true;
    vi.doMock('../browserDeviceEnrollment', importOriginal => {
      if (failing) {
        throw new Error('Loading chunk failed');
      }
      return importOriginal();
    });

    expect(await startSignIn(tab)).toBeNull();
    failing = false;
    vi.doUnmock('../browserDeviceEnrollment');

    expect(await startSignIn(tab)).not.toBeNull();
    expect(server.count(RESET)).toBe(0);
  });

  it('retries lazy browserDeviceBinding import after cooldown without looping on device_binding 401s', async () => {
    await signIn(await openTab());
    vi.useFakeTimers({ toFake: [...FAKE] });
    let importCalls = 0;
    let failImport = true;
    vi.doMock('../browserDeviceBinding', importOriginal => {
      importCalls++;
      if (failImport) {
        throw new Error('Loading binding chunk failed');
      }
      return importOriginal();
    });

    const opening = openTab();
    await elapseAndSettle(500);
    const tab = await opening;
    const callsAfterFirstFail = importCalls;
    expect(callsAfterFirstFail).toBeGreaterThanOrEqual(1);

    const unauthSpy = vi.spyOn(tab, 'handleUnauthenticated');
    server.age(301);
    expect(await renewToken(tab)).toBeNull();
    expect(importCalls).toBe(callsAfterFirstFail);
    expect(unauthSpy).not.toHaveBeenCalled();

    failImport = false;
    vi.doUnmock('../browserDeviceBinding');
    await elapseAndSettle(5_500);
    expect(await renewToken(tab)).toBeTruthy();
    expect(server.calls.at(-1)?.key).toBe(store.key);
    expect(unauthSpy).not.toHaveBeenCalled();
  });
});

describe('a change of the client cookie after discovery was asked', () => {
  it('keeps a client that another tab signed in with the same key', async () => {
    const tab = await openTabWithLostKey();
    server.age(0);
    const other = await openTab();
    server.age(301);
    let late!: () => void;
    const answered = new Promise<void>(resolve => (late = resolve));
    let first = true;
    server.pause = (call, when) => {
      if (call.name !== DISCOVER || when !== 'after' || !first) {
        return undefined;
      }
      first = false;
      return answered;
    };
    const renewal = outcomeOf(renewToken(tab));
    await settle();
    await startSignIn(other);
    await settle();
    expect(server.count(RESET)).toBe(1);
    await signIn(other);
    expect(server.jar.client).toBe('client_2');

    late();
    await settle();

    expect(renewal.value).not.toBe('pending');
    expect(server.count(RESET)).toBe(1);
    expect(server.jar.client).toBe('client_2');
  });

  it('costs one more discovery request and does not stop the reset', async () => {
    const tab = await openTabWithLostKey();
    server.discovery = () => {
      server.discovery = undefined;
      document.cookie = '__client_uat_abc=1; path=/';
      return undefined;
    };

    await renewToken(tab);
    await settle();

    expect([server.count(DISCOVER), server.count(RESET)]).toEqual([2, 1]);
    expect(tab.session).toBeNull();
  });
});

describe('another tab signs in while recovery runs', () => {
  const actions = {
    'a token request': renewToken,
    'a sign-in': startSignIn,
    'a client request': (tab: Tab) => tab.client!.reload().catch(() => null),
  };
  const worlds = {
    'signs out and keeps the key': () => (server.jar = { expiresAt: 0 }),
    'clears the site data': clearSiteData,
    'clears the site data of a lost key': clearSiteData,
    'resets a lost key itself': () => {},
  };
  type Action = keyof typeof actions;
  type World = keyof typeof worlds;

  async function signInElsewhere() {
    const tab = await openTab({ turns: 5 });
    for (let clicks = 0; clicks < 3 && !tab.session; clicks++) {
      await signIn(tab, 5).catch(() => null);
    }
    return tab;
  }

  async function race(action: Action, world: World, step: number, when: 'before' | 'after') {
    const tab = await openTab({ turns: 5 });
    await signIn(tab, 5);
    if (world.includes('lost key')) {
      server.clients.get('client_1')!.key = 'lost';
    }
    server.age(301);
    let seen = 0;
    let paused: string | undefined;
    let other: Promise<Tab> | undefined;
    server.pause = (call, at) => {
      if (other || at !== when || seen++ !== step) {
        return undefined;
      }
      paused = call.name;
      worlds[world]();
      other = signInElsewhere().then(opened => {
        server.age(301);
        return opened;
      });
      return Promise.race([other.then(() => {}), turn(60)]);
    };
    const work = outcomeOf(actions[action](tab));
    for (let i = 0; i < 100 && work.value === 'pending'; i++) {
      await turn(2);
    }
    if (!other) {
      return undefined;
    }
    const healthy = await other;
    await turn(20);
    const kept = server.jar.client === healthy.client?.id && Boolean(await renewToken(healthy));
    return { step: `${when} ${paused}`, work: work.value === 'pending' ? 'pending' : 'ended', kept };
  }

  it.each(
    (Object.keys(actions) as Action[]).flatMap(action =>
      (Object.keys(worlds) as World[]).map(world => [action, world] as const),
    ),
  )(
    'keeps that client during %s when the other tab %s',
    async (action, world) => {
      const results = [];
      for (let step = 0, last = false; !last; step++) {
        for (const when of ['before', 'after'] as const) {
          closeBrowser();
          openBrowser();
          const result = await race(action, world, step, when);
          last = !result;
          if (result) {
            results.push(result);
          }
        }
      }
      expect(results.length).toBeGreaterThan(1);
      expect(results.filter(result => !result.kept || result.work === 'pending')).toEqual([]);
    },
    30_000,
  );
});
