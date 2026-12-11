import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { eventBus, events } from '../../events';
import { Environment } from '../../resources/Environment';

const mocks = vi.hoisted(() => ({
  sessionCookie: { set: vi.fn(), remove: vi.fn(), get: vi.fn() },
  clientUatCookie: { set: vi.fn(), remove: vi.fn(), get: vi.fn(() => 0) },
  activeContextCookie: { set: vi.fn(), remove: vi.fn(), get: vi.fn<() => string | undefined>(() => undefined) },
  devBrowser: {
    clear: vi.fn(),
    setup: vi.fn(() => Promise.resolve()),
    getDevBrowser: vi.fn(() => 'deadbeef'),
    refreshCookies: vi.fn(),
  },
  inCrossOriginIframe: vi.fn(() => false),
}));

vi.mock('../cookies/session', () => ({ createSessionCookie: () => mocks.sessionCookie }));
vi.mock('../cookies/clientUat', () => ({ createClientUatCookie: () => mocks.clientUatCookie }));
vi.mock('../cookies/activeContext', () => ({ createActiveContextCookie: () => mocks.activeContextCookie }));
vi.mock('../cookieSuffix', () => ({ getCookieSuffix: vi.fn(() => Promise.resolve('suffix')) }));
vi.mock('../devBrowser', () => ({ createDevBrowser: () => mocks.devBrowser }));
vi.mock('@clerk/shared/internal/clerk-js/runtime', async importOriginal => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, inCrossOriginIframe: () => mocks.inCrossOriginIframe() };
});

import { AuthCookieService } from '../AuthCookieService';

const setFocus = (hasFocus: boolean) =>
  Object.defineProperty(document, 'hasFocus', { value: () => hasFocus, configurable: true });
const setVisibility = (state: DocumentVisibilityState) =>
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });

describe('AuthCookieService session cookie refresh', () => {
  const getToken = vi.fn(() => Promise.resolve('fresh-jwt'));
  const clerkStub = {
    publishableKey: 'pk_test_Y2xlcmsuYWJjZWYuMTIzNDUuZGV2LmxjbGNsZXJrLmNvbSQ',
    frontendApi: 'clerk.abcef.12345.dev.lclclerk.com',
    loaded: true,
    session: { id: 'sess_active', getToken },
    organization: null,
    user: {},
    client: {},
    handleUnauthenticated: vi.fn(),
  } as any;
  const clerkEventBusStub = { emit: vi.fn(), on: vi.fn(), prioritizedOn: vi.fn() } as any;

  const createService = () => AuthCookieService.create(clerkStub, {} as any, 'production', clerkEventBusStub);
  const emitTokenUpdate = (raw: string) =>
    eventBus.emit(events.TokenUpdate, { token: { getRawString: () => raw } as any });

  let service: Awaited<ReturnType<typeof createService>> | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.inCrossOriginIframe.mockReturnValue(false);
    mocks.activeContextCookie.get.mockReturnValue(undefined);
    getToken.mockResolvedValue('fresh-jwt');
    Environment.getInstance().partitionedCookies = false;
    setFocus(true);
    setVisibility('visible');
  });

  afterEach(() => {
    service?.stopPollingForToken();
    service = undefined;
    // The service registers listeners on the shared event bus on construction.
    eventBus.off(events.TokenUpdate);
    eventBus.off(events.UserSignOut);
    eventBus.off(events.EnvironmentUpdate);
  });

  it('registers both focus and visibilitychange listeners', async () => {
    const windowSpy = vi.spyOn(window, 'addEventListener');
    const documentSpy = vi.spyOn(document, 'addEventListener');

    service = await createService();

    expect(windowSpy).toHaveBeenCalledWith('focus', expect.any(Function));
    expect(documentSpy).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
  });

  it('writes the session cookie on token:update when the tab is focused', async () => {
    service = await createService();

    emitTokenUpdate('jwt-focused');

    expect(mocks.sessionCookie.set).toHaveBeenCalledWith('jwt-focused');
  });

  it('does not write when unfocused, outside an iframe, and the active context does not match', async () => {
    mocks.activeContextCookie.get.mockReturnValue('sess_other:');
    service = await createService();
    setFocus(false);

    emitTokenUpdate('jwt-blocked');

    expect(mocks.sessionCookie.set).not.toHaveBeenCalledWith('jwt-blocked');
  });

  it('writes when unfocused but in a visible cross-origin iframe, even if the active context does not match', async () => {
    mocks.activeContextCookie.get.mockReturnValue('sess_other:');
    mocks.inCrossOriginIframe.mockReturnValue(true);
    service = await createService();
    setFocus(false);
    setVisibility('visible');

    emitTokenUpdate('jwt-iframe');

    expect(mocks.sessionCookie.set).toHaveBeenCalledWith('jwt-iframe');
  });

  it('does not write in a cross-origin iframe while it is hidden', async () => {
    mocks.activeContextCookie.get.mockReturnValue('sess_other:');
    mocks.inCrossOriginIframe.mockReturnValue(true);
    service = await createService();
    setFocus(false);
    setVisibility('hidden');

    emitTokenUpdate('jwt-hidden');

    expect(mocks.sessionCookie.set).not.toHaveBeenCalledWith('jwt-hidden');
  });

  describe('getBlockingActiveContext', () => {
    it('returns the active context of a page that is not focused', async () => {
      mocks.activeContextCookie.get.mockReturnValue('sess_ended:org_ended');
      service = await createService();
      setFocus(false);

      expect(service.getBlockingActiveContext()).toBe('sess_ended:org_ended');
    });

    it('returns nothing when the page is focused', async () => {
      mocks.activeContextCookie.get.mockReturnValue('sess_ended:');
      service = await createService();

      expect(service.getBlockingActiveContext()).toBeUndefined();
    });

    it('returns nothing in a visible cross-origin iframe', async () => {
      mocks.activeContextCookie.get.mockReturnValue('sess_ended:');
      mocks.inCrossOriginIframe.mockReturnValue(true);
      service = await createService();
      setFocus(false);

      expect(service.getBlockingActiveContext()).toBeUndefined();
    });

    it.each([
      ['there is no active context', undefined],
      ['it names no session', ':org_other'],
    ])('returns nothing when %s', async (_, activeContext) => {
      mocks.activeContextCookie.get.mockReturnValue(activeContext);
      service = await createService();
      setFocus(false);

      expect(service.getBlockingActiveContext()).toBeUndefined();
    });
  });

  describe('writeActivationCookie', () => {
    const jwtFor = (sid: string, org?: string, oiat?: number) => {
      const now = Math.floor(Date.now() / 1000);
      const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
      const header = { alg: 'HS256', typ: 'JWT', ...(oiat === undefined ? {} : { oiat }) };
      const payload = { sid, iat: now, exp: now + 60, ...(org ? { org_id: org } : {}) };
      return `${b64(header)}.${b64(payload)}.test-signature`;
    };
    const newSessionJwt = jwtFor('sess_new');
    const activation = { sessionId: 'sess_new', organizationId: '', expectedContext: 'sess_ended:' };

    beforeEach(() => {
      mocks.activeContextCookie.get.mockReturnValue('sess_ended:');
      clerkStub.client = { signedInSessions: [{ id: 'sess_new' }] };
      setFocus(false);
    });

    afterEach(() => {
      clerkStub.client = {};
    });

    it('writes the token and records the activated session as the active context', async () => {
      service = await createService();

      service.writeActivationCookie(newSessionJwt, activation);

      expect(mocks.sessionCookie.set).toHaveBeenCalledWith(newSessionJwt);
      expect(mocks.activeContextCookie.set).toHaveBeenCalledWith('sess_new:');
      expect(mocks.activeContextCookie.remove).not.toHaveBeenCalled();
    });

    it('writes the token of the organization being activated and records it in the active context', async () => {
      service = await createService();

      service.writeActivationCookie(jwtFor('sess_new', 'org_selected'), {
        ...activation,
        organizationId: 'org_selected',
      });

      expect(mocks.sessionCookie.set).toHaveBeenCalledWith(jwtFor('sess_new', 'org_selected'));
      expect(mocks.activeContextCookie.set).toHaveBeenCalledWith('sess_new:org_selected');
    });

    it.each([
      ['another organization', 'org_selected', 'org_earlier'],
      ['no organization when one is being activated', 'org_selected', undefined],
      ['an organization when none is being activated', '', 'org_earlier'],
    ])('does not write a token of the same session for %s', async (_, organizationId, tokenOrg) => {
      service = await createService();

      service.writeActivationCookie(jwtFor('sess_new', tokenOrg), { ...activation, organizationId });

      expect(mocks.sessionCookie.set).not.toHaveBeenCalled();
      expect(mocks.activeContextCookie.set).not.toHaveBeenCalled();
    });

    it.each([
      ['the token of any other session', jwtFor('sess_unrelated')],
      ['a token it cannot decode', 'not-a-jwt'],
    ])('does not write %s', async (_, token) => {
      service = await createService();

      service.writeActivationCookie(token, activation);

      expect(mocks.sessionCookie.set).not.toHaveBeenCalled();
      expect(mocks.activeContextCookie.set).not.toHaveBeenCalled();
    });

    it('does not write once the active context has changed', async () => {
      service = await createService();
      mocks.activeContextCookie.get.mockReturnValue('sess_other:');

      service.writeActivationCookie(newSessionJwt, activation);

      expect(mocks.sessionCookie.set).not.toHaveBeenCalled();
      expect(mocks.activeContextCookie.set).not.toHaveBeenCalled();
    });

    it('does not write when the session in the active context is signed in on the client', async () => {
      clerkStub.client = { signedInSessions: [{ id: 'sess_ended' }, { id: 'sess_new' }] };
      service = await createService();

      service.writeActivationCookie(newSessionJwt, activation);

      expect(mocks.sessionCookie.set).not.toHaveBeenCalled();
      expect(mocks.activeContextCookie.set).not.toHaveBeenCalled();
    });

    it('does not write when the session being activated is not signed in on the client', async () => {
      clerkStub.client = { signedInSessions: [] };
      service = await createService();

      service.writeActivationCookie(newSessionJwt, activation);

      expect(mocks.sessionCookie.set).not.toHaveBeenCalled();
      expect(mocks.activeContextCookie.set).not.toHaveBeenCalled();
    });

    it('does not replace a fresher token of the same session', async () => {
      mocks.sessionCookie.get.mockReturnValue(jwtFor('sess_new', undefined, 200));
      service = await createService();

      service.writeActivationCookie(jwtFor('sess_new', undefined, 100), activation);

      expect(mocks.sessionCookie.set).not.toHaveBeenCalled();
      expect(mocks.activeContextCookie.set).not.toHaveBeenCalled();
      mocks.sessionCookie.get.mockReset();
    });
  });

  it('refreshes the session cookie when an unfocused iframe becomes visible (visibilitychange)', async () => {
    mocks.inCrossOriginIframe.mockReturnValue(true);
    service = await createService();
    setFocus(false);
    setVisibility('visible');
    getToken.mockResolvedValue('jwt-on-visible');
    mocks.sessionCookie.set.mockClear();

    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(mocks.sessionCookie.set).toHaveBeenCalledWith('jwt-on-visible'));

    expect(getToken).toHaveBeenCalled();
  });

  it('rewrites the session cookie after partitioned cookies resolve', async () => {
    service = await createService();
    getToken.mockResolvedValue('jwt-after-environment');
    Environment.getInstance().partitionedCookies = true;
    mocks.sessionCookie.set.mockClear();

    eventBus.emit(events.EnvironmentUpdate, null);

    await vi.waitFor(() => expect(mocks.sessionCookie.set).toHaveBeenCalledWith('jwt-after-environment'));
    expect(mocks.devBrowser.refreshCookies).toHaveBeenCalled();
  });
});
