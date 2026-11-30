import { describe, expect, it } from 'vitest';

import { decideSessionCookieToken, type SessionCookieTokenInput } from '../sessionCookieToken';

const NOW = 1_800_000_000_000;

const base64Url = (value: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(value)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const jwtWithPayload = (payload: string) => `${base64Url(JSON.stringify({ alg: 'RS256' }))}.${payload}.signature`;

const jwt = (claims: Record<string, unknown> = {}) =>
  jwtWithPayload(base64Url(JSON.stringify({ sid: 'sess_page', sub: 'user_1', v: 2, exp: NOW / 1000 + 60, ...claims })));

const decide = (overrides: Partial<SessionCookieTokenInput> = {}) =>
  decideSessionCookieToken({
    options: undefined,
    initialState: { sessionId: 'sess_page', orgId: undefined, sessionStatus: 'active' },
    cookies: { suffixed: jwt(), unsuffixed: undefined },
    now: NOW,
    ...overrides,
  });

const pageInOrg = { sessionId: 'sess_page', orgId: 'org_page', sessionStatus: 'active' } as const;

describe('decideSessionCookieToken', () => {
  it('uses the cookie token when it matches the page session and has time left', () => {
    const token = jwt();

    expect(decide({ cookies: { suffixed: token, unsuffixed: undefined } })).toEqual({ kind: 'cookie', token });
  });

  it('uses the cookie token when the caller passes options that ask for the default token', () => {
    const token = jwt();

    expect(
      decide({
        options: { template: undefined, organizationId: undefined, skipCache: false },
        cookies: { suffixed: token, unsuffixed: undefined },
      }),
    ).toEqual({ kind: 'cookie', token });
  });

  it.each([
    ['template', { template: 'supabase' }, 'template-requested'],
    ['organizationId', { organizationId: 'org_other' }, 'organization-requested'],
    ['skipCache', { skipCache: true }, 'skip-cache-requested'],
  ] as const)('waits when the caller passes %s', (_name, options, reason) => {
    expect(decide({ options })).toEqual({ kind: 'wait', reason });
  });

  it.each([
    ['there is no initial state', undefined],
    ['the initial state is signed out', { sessionId: undefined, orgId: undefined, sessionStatus: undefined }],
  ] as const)('waits when %s', (_name, initialState) => {
    expect(decide({ initialState: initialState as SessionCookieTokenInput['initialState'] })).toEqual({
      kind: 'wait',
      reason: 'no-initial-session',
    });
  });

  it('waits when the page session is pending', () => {
    expect(decide({ initialState: { sessionId: 'sess_page', orgId: undefined, sessionStatus: 'pending' } })).toEqual({
      kind: 'wait',
      reason: 'initial-session-pending',
    });
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
  ])('waits when both session cookies are %s', (_name, value) => {
    expect(decide({ cookies: { suffixed: value, unsuffixed: value } })).toEqual({ kind: 'wait', reason: 'no-cookie' });
  });

  it.each([
    ['is not a JWT', 'not-a-jwt'],
    ['has an empty signature', `${jwt().split('.').slice(0, 2).join('.')}.`],
    ['has a payload that is not base64url', jwtWithPayload('%%%')],
    ['has a payload that is not JSON', jwtWithPayload(base64Url('not json'))],
    ['has a payload that is not an object', jwtWithPayload(base64Url('null'))],
    ['has no exp claim', jwt({ exp: undefined })],
    ['has a non-numeric exp claim', jwt({ exp: 'tomorrow' })],
    ['has claims the session token parser cannot read', jwt({ o: {}, fea: 1 })],
  ])('waits when the cookie %s', (_name, cookie) => {
    expect(decide({ cookies: { suffixed: cookie, unsuffixed: undefined } })).toEqual({
      kind: 'wait',
      reason: 'undecodable-cookie',
    });
  });

  it('waits when the cookie token belongs to another session', () => {
    expect(decide({ cookies: { suffixed: jwt({ sid: 'sess_other' }), unsuffixed: undefined } })).toEqual({
      kind: 'wait',
      reason: 'session-mismatch',
    });
  });

  it('prefers the suffixed cookie over the unsuffixed cookie', () => {
    const suffixed = jwt({ sub: 'user_suffixed' });
    const unsuffixed = jwt({ sub: 'user_unsuffixed' });

    expect(decide({ cookies: { suffixed, unsuffixed } })).toEqual({ kind: 'cookie', token: suffixed });
  });

  it('does not fall back to the unsuffixed cookie when the suffixed cookie is rejected', () => {
    expect(decide({ cookies: { suffixed: jwt({ sid: 'sess_other' }), unsuffixed: jwt() } })).toEqual({
      kind: 'wait',
      reason: 'session-mismatch',
    });
  });

  it('uses the unsuffixed cookie when there is no suffixed cookie', () => {
    const unsuffixed = jwt();

    expect(decide({ cookies: { suffixed: undefined, unsuffixed } })).toEqual({ kind: 'cookie', token: unsuffixed });
  });

  it('rejects an unsuffixed cookie written by another Clerk instance', () => {
    expect(decide({ cookies: { suffixed: undefined, unsuffixed: jwt({ sid: 'sess_other_instance' }) } })).toEqual({
      kind: 'wait',
      reason: 'session-mismatch',
    });
  });

  describe('organization', () => {
    it.each([
      ['a v2 token', { v: 2, o: { id: 'org_page' } }],
      ['a v1 token', { v: undefined, org_id: 'org_page' }],
    ])('uses %s for the page organization', (_name, claims) => {
      const token = jwt(claims);

      expect(decide({ initialState: pageInOrg, cookies: { suffixed: token, unsuffixed: undefined } })).toEqual({
        kind: 'cookie',
        token,
      });
    });

    it.each([
      ['a v2 token', { v: 2, o: { id: 'org_other' } }],
      ['a v1 token', { v: undefined, org_id: 'org_other' }],
    ])('waits when %s is for another organization', (_name, claims) => {
      expect(decide({ initialState: pageInOrg, cookies: { suffixed: jwt(claims), unsuffixed: undefined } })).toEqual({
        kind: 'wait',
        reason: 'organization-mismatch',
      });
    });

    it.each([
      ['a v2 token', { v: 2, o: { id: 'org_other' } }],
      ['a v1 token', { v: undefined, org_id: 'org_other' }],
    ])('waits when %s has an organization and the page has none', (_name, claims) => {
      expect(decide({ cookies: { suffixed: jwt(claims), unsuffixed: undefined } })).toEqual({
        kind: 'wait',
        reason: 'organization-mismatch',
      });
    });

    it('waits when the page has an organization and the token has none', () => {
      expect(decide({ initialState: pageInOrg })).toEqual({ kind: 'wait', reason: 'organization-mismatch' });
    });

    it('treats a null page organization and a token without one as equal', () => {
      const token = jwt();

      expect(
        decide({
          initialState: { sessionId: 'sess_page', orgId: null, sessionStatus: 'active' },
          cookies: { suffixed: token, unsuffixed: undefined },
        }),
      ).toEqual({ kind: 'cookie', token });
    });
  });

  it('waits when the token is for a pending session', () => {
    expect(decide({ cookies: { suffixed: jwt({ sts: 'pending' }), unsuffixed: undefined } })).toEqual({
      kind: 'wait',
      reason: 'token-pending',
    });
  });

  describe('expiry', () => {
    const expiringIn = (ms: number) => ({ suffixed: jwt({ exp: (NOW + ms) / 1000 }), unsuffixed: undefined });

    it('uses a token with exactly 10 seconds left', () => {
      expect(decide({ cookies: expiringIn(10_000) })).toMatchObject({ kind: 'cookie' });
    });

    it.each([
      ['one millisecond under 10 seconds left', 9_999],
      ['no time left', 0],
      ['already expired', -60_000],
    ])('waits for a token with %s', (_name, ms) => {
      expect(decide({ cookies: expiringIn(ms) })).toEqual({ kind: 'wait', reason: 'token-expiring' });
    });
  });
});
