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
  changes: Array<{ name: string; client: string }> = [];
  discovery?: () => Response | undefined | Promise<Response | undefined>;
  intercept?: (name: string) => Response | undefined;

  names = (from = 0) => this.calls.slice(from).map(call => call.name);
  count = (name: string) => this.calls.filter(call => call.name === name).length;
  age = (seconds: number) => {
    this.jar.expiresAt = nowSec() + 300 - seconds;
  };
  add(key?: string, sessionCount = 1): ServerClient {
    const id = `client_${this.clients.size + 1}`;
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
    await Promise.resolve();
    const response = this.intercept?.(call.name) ?? (await this.route(call));
    call.status = response.status;
    return response;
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
  get key(): string | undefined {
    return this.records.get(HOST)?.publicJwk.x;
  }
  #request = (run: () => unknown, done?: () => void) => {
    const request: Record<string, any> = {};
    queueMicrotask(() => {
      const event = new Event('settled', { cancelable: true });
      try {
        request.result = run();
        request.onsuccess?.(event);
      } catch (error) {
        request.error = error;
        request.onerror?.(event);
      }
      done?.();
    });
    return request;
  };
  open = () => {
    const transaction = () => {
      const tx: Record<string, any> = {};
      const request = (run: () => unknown) => this.#request(run, () => tx.oncomplete?.(new Event('complete')));
      tx.objectStore = () => ({
        get: (id: string) => request(() => this.records.get(id)),
        add: (record: unknown, id: string) =>
          request(() => {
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
    return this.#request(() => {
      if (this.state === 'blocked') {
        throw new DOMException('Blocked', 'UnknownError');
      }
      return { objectStoreNames: { contains: () => true }, close: () => {}, transaction };
    });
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

async function openTab({ poll = false } = {}) {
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
  await settle();
  return clerk;
}
type Tab = Awaited<ReturnType<typeof openTab>>;

async function signIn(tab: Tab) {
  const { createdSessionId } = await tab.client!.signIn.create({ identifier: 'user@example.com' });
  await tab.setActive({ session: createdSessionId });
  await settle();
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

const renewToken = (tab: Tab) => tab.session?.getToken({ skipCache: true }).catch(() => null);

beforeEach(() => {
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
});

afterEach(() => {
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
});

describe('a tab that missed a new sign-in', () => {
  const actions = {
    'renews its token': renewToken,
    'gets focus': async () => {
      window.dispatchEvent(new Event('focus'));
      await settle();
    },
    'loads the client': async (tab: Tab) => expect((await tab.client!.reload()).id).toBe('client_2'),
    'starts a sign-in': (tab: Tab) => tab.client!.signIn.create({ identifier: 'user@example.com' }).catch(() => null),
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
  async function openTabWithLostKey() {
    const tab = await openTab();
    await signIn(tab);
    server.clients.get('client_1')!.key = 'lost';
    server.age(301);
    return tab;
  }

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
