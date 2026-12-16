import { createHash } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

declare const jsdom: { reconfigure: (options: { url: string }) => void };

const APPROVE_PATH = '/v1/client/device_binding/approve';
const HOSTED = 'https://clerk.example.com';
const PROXY = 'https://app.example.com/__clerk';
const SESSION_ID = 'sess_1';

type Setup = { page: string; holder: string; proxyUrl?: string };
type Call = { name: string; base: string; body: URLSearchParams; init: RequestInit; url: URL };

const realSetTimeout = globalThis.setTimeout;
const settle = async () => {
  for (let i = 0; i < 40; i++) {
    await new Promise(resolve => realSetTimeout(resolve, 1));
  }
};

const reply = (body: unknown, status = 200) =>
  ({
    ok: status < 300,
    status,
    statusText: '',
    headers: new Headers({ 'content-type': 'application/json' }),
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  }) as unknown as Response;
const refuse = (code: string, status = 401) => reply({ errors: [{ message: code, long_message: code, code }] }, status);

const jktOf = (proof: string) => {
  const { crv, kty, x, y } = JSON.parse(Buffer.from(proof.split('.')[0], 'base64url').toString()).jwk;
  return createHash('sha256').update(JSON.stringify({ crv, kty, x, y })).digest('base64url');
};

class Origin {
  calls: Call[] = [];
  enrolled = new Set<string>();
  codes = new Map<string, { jkt: string; origin: string }>();
  clientId = 'client_1';
  signedIn = true;
  refusesKey = false;
  showsEnrolled = false;
  losesRedemption = false;
  discoveryFailures = 0;
  answer: Record<string, unknown>;

  constructor(readonly holder: string) {
    this.answer = this.approve(`${holder}${APPROVE_PATH}`);
  }

  approve = (approveUrl: unknown) => ({
    object: 'device_binding_discovery',
    action: 'approve',
    approve_url: approveUrl,
  });
  count = (name: string) => this.calls.filter(call => call.name === name).length;

  client(jkt?: string) {
    const now = Date.now();
    return {
      object: 'client',
      id: this.clientId,
      sign_in: null,
      sign_up: null,
      last_active_session_id: this.signedIn ? SESSION_ID : null,
      created_at: 1,
      updated_at: now,
      sessions: this.signedIn
        ? [
            {
              object: 'session',
              id: SESSION_ID,
              status: 'active',
              expire_at: now + 86_400_000,
              abandon_at: now + 864_000_000,
              last_active_at: now,
              last_active_organization_id: null,
              last_active_token: null,
              user: { object: 'user', id: 'user_1', email_addresses: [], organization_memberships: [], passkeys: [] },
              public_user_data: { user_id: 'user_1', identifier: 'user@example.com' },
              created_at: 1,
              updated_at: now,
            },
          ]
        : [],
      ...(this.signedIn
        ? {
            device_binding: {
              key: !jkt ? 'none' : this.showsEnrolled || this.enrolled.has(jkt) ? 'enrolled' : 'unknown',
              frontend_api_key: true,
            },
          }
        : {}),
    };
  }

  fetch = (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const [prefix, path] = url.pathname.split('/v1');
    const body = typeof init.body === 'string' || init.body instanceof URLSearchParams ? init.body : undefined;
    const call: Call = {
      name: `${init.method ?? 'GET'} ${path}`,
      base: `${url.origin}${prefix}`,
      body: new URLSearchParams(body),
      init,
      url,
    };
    this.calls.push(call);
    const proof = url.searchParams.get('__clerk_dpop');
    return Promise.resolve().then(() => this.route(call, proof ? jktOf(proof) : undefined));
  };

  route({ name, body }: Call, jkt?: string): Response {
    switch (name) {
      case 'GET /environment':
        return reply(environment());
      case 'GET /client':
        return reply({ response: this.client(jkt), client: null });
      case 'POST /client/device_binding/discover':
        if (this.discoveryFailures > 0) {
          this.discoveryFailures--;
          return refuse('service_unavailable', 503);
        }
        return reply(this.answer);
      case 'POST /client/device_binding/keys': {
        const code = body.get('code') ?? '';
        const granted = this.codes.get(code);
        this.codes.delete(code);
        if (this.losesRedemption) {
          throw new TypeError(`Failed to fetch ${body.toString()}`);
        }
        if (!jkt || granted?.jkt !== jkt || granted.origin !== new URL(document.URL).origin) {
          return refuse('device_binding_enrollment_invalid', 403);
        }
        this.enrolled.add(jkt);
        return reply({ object: 'device_binding_key', jkt, origin: granted.origin, enrolled: true });
      }
      case 'POST /client/device_binding/reset':
        this.clientId = 'client_2';
        this.signedIn = false;
        document.cookie = '__client=; max-age=0; path=/';
        document.cookie = '__client_bind=; max-age=0; path=/';
        return reply({ object: 'device_binding_reset', reset: true });
      case `POST /client/sessions/${SESSION_ID}/tokens`:
        if (this.refusesKey) {
          return refuse('device_binding_key_mismatch');
        }
    }
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const iat = Math.floor(Date.now() / 1000);
    const claims = { sid: SESSION_ID, sub: 'user_1', iat, exp: iat + 60 };
    return reply({ object: 'token', jwt: `${part({ alg: 'RS256' })}.${part(claims)}.c2ln` });
  }

  visit(url: URL, outcome: 'code' | 'unproven'): string {
    expect(`${url.origin}${url.pathname}`).toBe(`${this.holder}${APPROVE_PATH}`);
    const { jkt, redirect_url, __clerk_key_state } = Object.fromEntries(url.searchParams);
    const back = new URL(redirect_url);
    if (outcome === 'code') {
      const code = `code-${this.codes.size}-for-${jkt}`;
      this.codes.set(code, { jkt, origin: back.origin });
      back.searchParams.set('__clerk_key_code', code);
    } else {
      back.searchParams.set('__clerk_key_error', 'unproven');
    }
    back.searchParams.set('__clerk_key_state', __clerk_key_state);
    return back.href;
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

function createKeyStore() {
  const records = new Map<string, unknown>();
  const request = (run: () => unknown, done?: () => void) => {
    const pending: Record<string, any> = {};
    queueMicrotask(() => {
      pending.result = run();
      pending.onsuccess?.(new Event('success'));
      done?.();
    });
    return pending;
  };
  const transaction = () => {
    const tx: Record<string, any> = {};
    const step = (run: () => unknown) => request(run, () => tx.oncomplete?.(new Event('complete')));
    tx.objectStore = () => ({
      get: (id: string) => step(() => records.get(id)),
      add: (record: unknown, id: string) => step(() => void records.set(id, record)),
    });
    return tx;
  };
  return {
    open: () => request(() => ({ objectStoreNames: { contains: () => true }, close: () => {}, transaction })),
    records,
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

let origin: Origin;
let navigations: URL[];
let logged: unknown[][];
let cleanups: Array<() => void>;

const publishableKeyFor = (frontendApi: string) => `pk_live_${btoa(`${frontendApi}$`)}`;

async function openPage(
  href: string,
  { proxyUrl, frontendApi = 'clerk.example.com' }: Pick<Setup, 'proxyUrl'> & { frontendApi?: string } = {},
) {
  jsdom.reconfigure({ url: href });
  vi.resetModules();
  const [{ Clerk }, { SessionCookiePoller }, { debugLogger }] = await Promise.all([
    import('../clerk'),
    import('../auth/SessionCookiePoller'),
    import('@/utils/debug'),
  ]);
  vi.spyOn(SessionCookiePoller.prototype, 'startPollingForSessionToken').mockImplementation(() => {});
  for (const level of ['error', 'warn', 'info', 'debug'] as const) {
    vi.spyOn(debugLogger, level).mockImplementation((...args: unknown[]) => void logged.push(args));
  }
  const clerk = new Clerk(publishableKeyFor(frontendApi), { proxyUrl });
  await clerk.load();
  await settle();
  return clerk;
}

async function startTrip({ page, holder, proxyUrl }: Setup) {
  origin = new Origin(holder);
  vi.stubGlobal('fetch', origin.fetch);
  await openPage(page, { proxyUrl });
  expect(navigations).toHaveLength(1);
  return navigations[0];
}

async function comeBack(setup: Setup, outcome: 'code' | 'unproven') {
  const target = await startTrip(setup);
  const back = origin.visit(target, outcome);
  return { back: new URL(back), clerk: await openPage(back, setup) };
}

beforeEach(() => {
  navigations = [];
  logged = [];
  cleanups = [];
  const location = {
    get href() {
      return document.URL;
    },
    set href(target: string) {
      navigations.push(new URL(target));
    },
    assign: (target: string) => void navigations.push(new URL(target)),
    replace: (target: string) => void navigations.push(new URL(target)),
    reload: () => void navigations.push(new URL(document.URL)),
  };
  for (const part of ['origin', 'protocol', 'host', 'hostname', 'port', 'pathname', 'search', 'hash'] as const) {
    Object.defineProperty(location, part, { get: () => new URL(document.URL)[part] });
  }
  vi.stubGlobal('location', location);
  vi.stubGlobal('indexedDB', createKeyStore());
  vi.stubGlobal('localStorage', createStorage());
  vi.stubGlobal('sessionStorage', createStorage());
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      postMessage = () => {};
      addEventListener = () => {};
    },
  );
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  for (const level of ['error', 'warn', 'info', 'log', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logged.push(args));
  }
  for (const target of [window, document]) {
    const add = vi.spyOn(target, 'addEventListener');
    cleanups.push(() => add.mock.calls.forEach(([type, listener]) => target.removeEventListener(type, listener)));
  }
});

afterEach(() => {
  cleanups.forEach(cleanup => cleanup());
  for (const cookie of document.cookie.split('; ')) {
    document.cookie = `${cookie.split('=')[0]}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
  history.replaceState(null, '');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (window as Window)['__internal_onBeforeSetActive'];
  delete (window as Window)['__internal_onAfterSetActive'];
  jsdom.reconfigure({ url: 'http://localhost:3000/' });
});

const DISCOVER = 'POST /client/device_binding/discover';
const KEYS = 'POST /client/device_binding/keys';
const RESET = 'POST /client/device_binding/reset';

const setups: Array<[string, Setup]> = [
  [
    'an app on the hosted FAPI that holds the key',
    { page: `https://app.example.com/inbox?page=2#new`, holder: HOSTED },
  ],
  [
    'a proxied app whose key is on the hosted FAPI',
    { page: 'https://app.example.com/inbox?page=2#new', holder: HOSTED, proxyUrl: PROXY },
  ],
  [
    'a hosted app whose key is at a proxy with a path',
    { page: 'https://admin.example.com/inbox?page=2#new', holder: PROXY },
  ],
];
const [, [, proxied]] = setups;

const openWith = async (answer: Record<string, unknown>) => {
  origin = new Origin(HOSTED);
  origin.answer = answer;
  vi.stubGlobal('fetch', origin.fetch);
  return openPage(proxied.page, proxied);
};

describe('the approval trip', () => {
  it.each(setups)('goes to the URL in the discovery answer for %s', async (_, setup) => {
    const target = await startTrip(setup);
    const { jkt, redirect_url, __clerk_key_state } = Object.fromEntries(target.searchParams);

    expect(target.href.split('?')[0]).toBe(`${setup.holder}${APPROVE_PATH}`);
    expect([...target.searchParams.keys()]).toEqual(['jkt', 'redirect_url', '__clerk_key_state']);
    expect(jkt).toBe(jktOf(origin.calls.find(call => call.name === DISCOVER)!.url.searchParams.get('__clerk_dpop')!));
    expect(redirect_url).toBe(setup.page.split('?')[0]);
    expect(__clerk_key_state).toMatch(/^[\w-]{32}$/);
    expect(target.hash).toBe('');
    expect(origin.count(RESET)).toBe(0);
  });

  it.each(setups)('goes there when a request is refused because of the key for %s', async (_, setup) => {
    origin = new Origin(setup.holder);
    origin.showsEnrolled = true;
    vi.stubGlobal('fetch', origin.fetch);
    const clerk = await openPage(setup.page, setup);
    expect(origin.count(DISCOVER)).toBe(0);

    origin.refusesKey = true;
    await clerk.session!.getToken({ skipCache: true }).catch(() => null);
    await settle();

    expect(navigations.map(target => target.href.split('?')[0])).toEqual([`${setup.holder}${APPROVE_PATH}`]);
    expect([...navigations[0].searchParams.keys()]).toEqual(['jkt', 'redirect_url', '__clerk_key_state']);
    expect(origin.count(RESET)).toBe(0);
  });

  it.each(setups)('redeems the code at the FAPI of the app for %s', async (_, setup) => {
    const { back, clerk } = await comeBack(setup, 'code');
    const redemptions = origin.calls.filter(call => call.name === KEYS);

    expect(redemptions.map(call => call.base)).toEqual([setup.proxyUrl ?? HOSTED]);
    expect([...redemptions[0].body]).toEqual([['code', back.searchParams.get('__clerk_key_code')]]);
    expect(clerk.client?.id).toBe('client_1');
    expect(clerk.client?.deviceBinding?.key).toBe('enrolled');
    expect(document.URL).toBe(setup.page);
    expect(navigations).toHaveLength(1);
    expect(origin.count(RESET)).toBe(0);
  });

  it.each(setups)('keeps the client and stops repeat approval after an unproven return for %s', async (_, setup) => {
    const { clerk } = await comeBack(setup, 'unproven');

    expect(document.URL).toBe(setup.page);
    expect(origin.count(KEYS)).toBe(0);
    expect(origin.count(RESET)).toBe(0);
    expect(clerk.client?.id).toBe('client_1');

    origin.refusesKey = true;
    await clerk.session!.getToken({ skipCache: true }).catch(() => null);
    await settle();

    expect(origin.count(RESET)).toBe(0);
    expect(clerk.client?.id).toBe('client_1');
    expect(navigations.map(url => url.href.split('?')[0])).toEqual([`${setup.holder}${APPROVE_PATH}`]);

    await openPage(setup.page, setup);
    expect(navigations).toHaveLength(1);
    expect(origin.count(RESET)).toBe(0);
  });

  it.each(['matching', 'expired', 'invalid'])(
    'preserves the signed-in client when a proof-page read times out and the callback state is %s',
    async state => {
      const target = await startTrip(proxied);
      document.cookie = '__client=original-client; path=/';
      document.cookie = '__client_bind=original-credential; path=/';
      const cookies = document.cookie;
      const appStore = indexedDB;
      const proofStore = createKeyStore();
      vi.stubGlobal('indexedDB', proofStore);
      const [{ loadOrCreateKey, readExistingKeyRecord }, { runProofPage }] = await Promise.all([
        import('../browserDeviceKey'),
        import('../browserDeviceProofPage'),
      ]);
      const frontendApi = target.hostname;
      const holder = await loadOrCreateKey(frontendApi, Date.now);
      expect(holder.status).toBe('ready');
      const actualOpen = proofStore.open;
      const held: Record<string, any> = {};
      const open = vi.spyOn(proofStore, 'open').mockReturnValueOnce(held);
      const replace = vi.fn();
      const timedOut = await runProofPage({
        frontendApi,
        serverTime: Math.floor(Date.now() / 1000),
        timeoutMs: 10,
        url: target.href,
        replace,
      });
      expect(timedOut).toContain('__clerk_dpop_none=1');
      const result = actualOpen();
      result.onsuccess = () => {
        held.result = result.result;
        held.onsuccess();
      };
      await settle();
      expect(replace).toHaveBeenCalledExactlyOnceWith(timedOut);
      expect(open).toHaveBeenCalledTimes(1);
      expect(proofStore.records.size).toBe(1);
      expect(holder.status === 'ready' && (await readExistingKeyRecord(frontendApi))?.publicJwk).toEqual(
        holder.status === 'ready' && holder.key.publicJwk,
      );
      vi.stubGlobal('indexedDB', appStore);

      const back = new URL(origin.visit(new URL(timedOut!), 'unproven'));
      if (state === 'invalid') {
        back.searchParams.set('__clerk_key_state', 'x'.repeat(32));
      } else if (state === 'expired') {
        const storageKey = sessionStorage.key(0)!;
        const stored = JSON.parse(sessionStorage.getItem(storageKey)!);
        sessionStorage.setItem(storageKey, JSON.stringify({ ...stored, expiresAt: Date.now() - 1 }));
      }
      const clerk = await openPage(back.href, proxied);
      origin.refusesKey = true;
      const before = origin.count(DISCOVER);
      await expect(clerk.session!.getToken({ skipCache: true })).rejects.toMatchObject({ status: 401 });
      expect(origin.count(DISCOVER)).toBe(before + 1);
      expect(document.cookie).toBe(cookies);
      expect(clerk.client?.id).toBe('client_1');
      expect(origin.count(KEYS)).toBe(0);
      expect(origin.count(RESET)).toBe(0);
      expect(navigations).toHaveLength(1);

      await openPage(proxied.page, proxied);
      expect(origin.count(RESET)).toBe(0);
      expect(navigations).toHaveLength(1);
    },
  );

  it('starts approval after discovery recovers and the normal backoff elapses', async () => {
    let now = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    origin = new Origin(HOSTED);
    origin.discoveryFailures = 2;
    vi.stubGlobal('fetch', origin.fetch);
    const clerk = await openPage(proxied.page, proxied);
    expect(origin.count(DISCOVER)).toBe(1);
    expect(navigations).toHaveLength(0);
    expect(sessionStorage.length).toBe(0);

    origin.refusesKey = true;
    const token = () => clerk.session!.getToken({ skipCache: true }).catch(() => null);
    await token();
    expect(origin.count(DISCOVER)).toBe(2);
    now += 7_000;
    await token();
    expect(origin.count(DISCOVER)).toBe(2);
    expect(navigations).toHaveLength(0);

    now += 8_001;
    await token();
    expect(origin.count(DISCOVER)).toBe(3);
    expect(navigations.map(url => url.href.split('?')[0])).toEqual([`${HOSTED}${APPROVE_PATH}`]);
    expect(origin.count(RESET)).toBe(0);
    expect(clerk.client?.id).toBe('client_1');
  });

  it('refuses a code that comes back with another state', async () => {
    const target = await startTrip(proxied);
    const back = new URL(origin.visit(target, 'code'));
    back.searchParams.set('__clerk_key_state', 'x'.repeat(32));
    const clerk = await openPage(back.href, proxied);

    expect(origin.count(KEYS)).toBe(0);
    expect(clerk.client?.deviceBinding?.key).not.toBe('enrolled');
    expect(navigations).toHaveLength(1);
  });

  it.each([
    ['answered', false],
    ['lost', true],
  ])('sends only simple CORS requests and logs no URL, code or state when the redemption is %s', async (_, lost) => {
    const target = await startTrip(proxied);
    const back = new URL(origin.visit(target, 'code'));
    origin.losesRedemption = lost;
    await openPage(back.href, proxied);

    expect(origin.count(KEYS)).toBe(1);
    for (const { init, base } of origin.calls) {
      const headers = [...new Headers(init.headers)];
      expect(base).toBe(PROXY);
      expect(init.method ?? 'GET').toMatch(/^(?:GET|POST)$/);
      expect(headers).toEqual(init.method === 'POST' ? [['content-type', 'application/x-www-form-urlencoded']] : []);
    }
    const code = back.searchParams.get('__clerk_key_code')!;
    const state = back.searchParams.get('__clerk_key_state')!;
    const output = logged
      .flat()
      .map(entry => (entry instanceof Error ? `${entry.message} ${entry.stack}` : JSON.stringify(entry)))
      .join('\n');
    const urls = origin.calls.map(call => call.url.href).join('\n');
    for (const secret of [code, state, HOSTED]) {
      expect(output).not.toContain(secret);
      expect(urls).not.toContain(secret);
    }
    if (lost) {
      expect(output).toContain('network error');
    }
  });
});

describe('an approve answer', () => {
  const valid = `${HOSTED}${APPROVE_PATH}`;

  it.each([
    ['bare', (answer: object) => ({ ...answer })],
    ['wrapped in response', (answer: object) => ({ response: answer, client: null })],
  ])('is accepted %s', async (_, wrap) => {
    await openWith(wrap(new Origin(HOSTED).answer));
    expect(navigations.map(target => target.href.split('?')[0])).toEqual([valid]);
  });

  it('waits for a successful resolver load before starting an approval', async () => {
    vi.doMock('tldts', () => {
      throw new Error('Could not load the domain resolver');
    });
    let clerk;
    try {
      clerk = await openWith(new Origin(HOSTED).answer);
      expect(navigations).toHaveLength(0);
      expect(sessionStorage.length).toBe(0);
    } finally {
      vi.doUnmock('tldts');
    }

    origin.refusesKey = true;
    await clerk.session!.getToken({ skipCache: true }).catch(() => null);
    expect(navigations.map(url => url.href.split('?')[0])).toEqual([valid]);
    expect(origin.count(RESET)).toBe(0);
  });

  it.each([
    valid,
    'https://example.com/v1/client/device_binding/approve',
    'https://example.com/__clerk/v1/client/device_binding/approve',
    'https://api.example.com/a/b/v1/client/device_binding/approve',
    'https://app.example.com:8443/__clerk/v1/client/device_binding/approve',
  ])('leads to %s', async url => {
    await openWith(new Origin(HOSTED).approve(url));
    expect(navigations.map(target => target.href.split('?')[0])).toEqual([url]);
  });

  const unknownAnswers: Array<[string, Record<string, unknown>]> = [
    ['has no approve_url', { object: 'device_binding_discovery', action: 'approve' }],
    ['has an empty approve_url', new Origin(HOSTED).approve('')],
    ['has a null approve_url', new Origin(HOSTED).approve(null)],
    ['has a list as approve_url', new Origin(HOSTED).approve([valid])],
    ['also has session_id', { ...new Origin(HOSTED).approve(valid), session_id: SESSION_ID }],
    ['also has sponsor_origin', { ...new Origin(HOSTED).approve(valid), sponsor_origin: 'https://app.example.com' }],
    ['also has an empty ticket', { ...new Origin(HOSTED).approve(valid), ticket: '' }],
    ['also has a null redirect_url', { ...new Origin(HOSTED).approve(valid), redirect_url: null }],
    ['also has an unknown field', { ...new Origin(HOSTED).approve(valid), expires_at: 1 }],
    ['is wrapped without approve_url', { response: { object: 'device_binding_discovery', action: 'approve' } }],
    [
      'has approve_url outside the wrapped answer',
      { response: { object: 'device_binding_discovery', action: 'approve' }, approve_url: valid },
    ],
    ['is another object', { ...new Origin(HOSTED).approve(valid), object: 'device_binding_key' }],
  ];
  const badUrls = [
    'http://clerk.example.com/v1/client/device_binding/approve',
    '/v1/client/device_binding/approve',
    '//clerk.example.com/v1/client/device_binding/approve',
    'clerk.example.com/v1/client/device_binding/approve',
    'https:clerk.example.com/v1/client/device_binding/approve',
    'https:///clerk.example.com/v1/client/device_binding/approve',
    'https:\\\\clerk.example.com/v1/client/device_binding/approve',
    'https://clerk.example.com\\v1/client/device_binding/approve',
    ' https://clerk.example.com/v1/client/device_binding/approve',
    'https://clerk.example.com/v1/client/device_binding/approve\n',
    'https://clerk.example.com/v1/client/device_\nbinding/approve',
    'javascript:alert(1)//v1/client/device_binding/approve',
    'https://user@clerk.example.com/v1/client/device_binding/approve',
    'https://user:secret@clerk.example.com/v1/client/device_binding/approve',
    'https://:secret@clerk.example.com/v1/client/device_binding/approve',
    'https://@clerk.example.com/v1/client/device_binding/approve',
    'https://clerk.example.com/v1/client/device_binding/approve?',
    'https://clerk.example.com/v1/client/device_binding/approve?jkt=1',
    'https://clerk.example.com/v1/client/device_binding/approve#',
    'https://clerk.example.com/v1/client/device_binding/approve#top',
    'https://clerk.example.com/?/v1/client/device_binding/approve',
    'https://clerk.example.com/#/v1/client/device_binding/approve',
    'https://clerk.example.com/',
    'https://clerk.example.com/client/device_binding/approve',
    'https://clerk.example.com/xv1/client/device_binding/approve',
    'https://clerk.example.com/x%2Fv1/client/device_binding/approve',
    'https://clerk.example.com/v1/client/device_binding/approve/',
    'https://clerk.example.com/v1/client/device_binding/approve/extra',
    'https://clerk.example.com/v1/client/device_binding/approved',
    'https://clerk.example.com/v1/client/device_binding/approve/..',
    'https://clerk.example.com/proxy/../v1/client/device_binding/approve',
    'https://clerk.example.com/proxy/%2e%2e/v1/client/device_binding/approve',
    'https://clerk.example.com/v1/client/device_binding/discover',
    'https://clerk.example.net/v1/client/device_binding/approve',
    'https://com/v1/client/device_binding/approve',
    'https://evilexample.com/v1/client/device_binding/approve',
    'https://clerk.example.com.evil.net/v1/client/device_binding/approve',
    'https://clerk.example.com%2eevil.net/v1/client/device_binding/approve',
    'https://evil.net/clerk.example.com/v1/client/device_binding/approve',
    'https://evil.net\\.example.com/v1/client/device_binding/approve',
    'https://clerk.example.com./v1/client/device_binding/approve',
    'https://127.0.0.1/v1/client/device_binding/approve',
    'https://[::1]/v1/client/device_binding/approve',
    'https://localhost/v1/client/device_binding/approve',
    'https://clerk.example.com:99999/v1/client/device_binding/approve',
  ].map((url): [string, Record<string, unknown>] => [
    `points to ${JSON.stringify(url)}`,
    new Origin(HOSTED).approve(url),
  ]);

  it.each([...unknownAnswers, ...badUrls])('stops when it %s', async (_, answer) => {
    const clerk = await openWith(answer);

    expect(origin.count(DISCOVER)).toBe(1);
    expect(navigations).toEqual([]);
    expect(sessionStorage.length).toBe(0);
    expect(origin.count(RESET)).toBe(0);
    expect(clerk.client?.id).toBe('client_1');
  });

  it.each([...unknownAnswers, ...badUrls])('does not reset after an unproven return when it %s', async (_, answer) => {
    const { clerk } = await comeBack(proxied, 'unproven');
    const asked = origin.count(DISCOVER);
    origin.refusesKey = true;
    origin.answer = answer;
    await clerk.session!.getToken({ skipCache: true }).catch(() => null);
    await settle();

    expect(origin.count(DISCOVER)).toBe(asked + 1);
    expect(origin.count(RESET)).toBe(0);
    expect(navigations).toHaveLength(1);
    expect(clerk.client?.id).toBe('client_1');
  });

  it.each([
    ['example.co.uk', 'https://clerk.example.co.uk', 1],
    ['example.co.uk', 'https://clerk.other.co.uk', 0],
    ['example.co.uk', 'https://co.uk', 0],
    ['example.github.io', 'https://clerk.example.github.io', 1],
    ['example.github.io', 'https://clerk.other.github.io', 0],
    ['example.github.io', 'https://github.io', 0],
    ['amazonaws.com', 'https://clerk.amazonaws.com', 1],
    ['amazonaws.com', 'https://clerk.example.s3.amazonaws.com', 0],
    ['example.s3.amazonaws.com', 'https://clerk.example.s3.amazonaws.com', 1],
    ['example.s3.amazonaws.com', 'https://clerk.other.s3.amazonaws.com', 0],
    ['example.unknown-suffix', 'https://clerk.example.unknown-suffix', 0],
  ])('from %s to %s starts %i approval trips', async (site, base, expected) => {
    origin = new Origin(base);
    vi.stubGlobal('fetch', origin.fetch);
    await openPage(`https://app.${site}/inbox`, {
      frontendApi: `clerk.${site}`,
      proxyUrl: `https://app.${site}/__clerk`,
    });

    expect(origin.count(DISCOVER)).toBe(1);
    expect(navigations).toHaveLength(expected);
    expect(origin.count(RESET)).toBe(0);
  });
});
