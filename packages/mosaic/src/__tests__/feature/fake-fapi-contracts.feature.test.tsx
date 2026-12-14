import { describe, expect, it, vi } from 'vitest';

import { deferred } from '../async';
import { fapiUrl, serveFapi } from './fake-fapi';
import { fapiClient, fapiEnvironment, fapiMembership, fapiOrganization, fapiSession, fapiUser } from './fapi';

function post(path: string, body: Record<string, string> = {}) {
  return fetch(fapiUrl(path), { method: 'POST', body: new URLSearchParams(body) });
}

function client({ passwordEnabled = false }: { passwordEnabled?: boolean } = {}) {
  const user = fapiUser({ id: 'user_alice', password_enabled: passwordEnabled });
  return fapiClient([
    fapiSession({ id: 'sess_alice', user }),
    fapiSession({ id: 'sess_other_alice', user }),
    fapiSession({ id: 'sess_bob', user: fapiUser({ id: 'user_bob', password_enabled: false }) }),
  ]);
}

describe('fake FAPI backend contracts', () => {
  it.each([
    [{}, 'form_param_missing'],
    [{ new_password: '' }, 'form_param_nil'],
  ])('rejects an absent new password without changing the user or sessions', async (body, code) => {
    const fapi = serveFapi({ client: client() });
    const before = structuredClone(fapi.client);
    const response = await post('/v1/me/change_password', body);
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ errors: [{ code, meta: { param_name: 'new_password' } }] });
    expect(fapi.client).toEqual(before);
  });

  it.each([false, true])('sets a password and honors sign_out_of_other_sessions=%s', async signOut => {
    const fapi = serveFapi({ client: client() });
    const response = await post('/v1/me/change_password?_clerk_session_id=sess_other_alice', {
      new_password: 'new-password-123',
      sign_out_of_other_sessions: String(signOut),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ response: { id: 'user_alice', password_enabled: true } });
    expect(fapi.client.sessions.map(session => session.id)).toEqual(
      signOut ? ['sess_other_alice', 'sess_bob'] : ['sess_alice', 'sess_other_alice', 'sess_bob'],
    );
    expect(fapi.client.last_active_session_id).toBe(signOut ? 'sess_other_alice' : 'sess_alice');
    expect(fapi.client.sessions.find(session => session.id === 'sess_bob')?.user.password_enabled).toBe(false);
    expect(
      fapi.client.sessions
        .filter(session => session.user.id === 'user_alice')
        .every(session => session.user.password_enabled),
    ).toBe(true);
  });

  it('returns the endpoint’s password verification error and leaves the challenge open', async () => {
    const fapi = serveFapi({
      client: client({ passwordEnabled: true }),
      verification: { secrets: { password: 'correct-password' } },
    });
    const started = await post('/v1/client/sessions/sess_alice/verify', { level: 'first_factor' });
    expect(started.status).toBe(200);
    expect(await started.json()).toMatchObject({
      response: {
        object: 'session_reverification',
        level: 'first_factor',
        status: 'needs_first_factor',
        session: { object: 'session', id: 'sess_alice', status: 'active' },
      },
    });
    const response = await post('/v1/client/sessions/sess_alice/verify/attempt_first_factor', {
      strategy: 'password',
      password: 'wrong-password',
    });
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ errors: [{ code: 'form_password_incorrect' }] });
    expect(fapi.verification.status).toBe('needs_first_factor');
  });

  it('updates and removes only the addressed member and rejects an unknown role', async () => {
    const organization = fapiOrganization({ id: 'org_acme', name: 'Acme' });
    const fapi = serveFapi({
      client: client(),
      memberships: {
        user_alice: [
          fapiMembership(organization, {
            role: 'org:admin',
            role_name: 'Admin',
            permissions: ['org:sys_memberships:manage', 'org:sys_memberships:read'],
          }),
        ],
        user_bob: [fapiMembership(organization)],
      },
      roles: [
        {
          object: 'role',
          id: 'role_admin',
          key: 'org:admin',
          name: 'Admin',
          description: '',
          permissions: [],
          created_at: 0,
          updated_at: 0,
        },
      ],
    });
    const path = '/v1/organizations/org_acme/memberships/user_bob';
    const rejected = await post(`${path}?_method=PATCH`, { role: 'unknown' });
    expect(rejected.status).toBe(404);
    expect(await rejected.json()).toMatchObject({
      errors: [{ code: 'resource_not_found', meta: { param_name: 'role' } }],
    });
    expect(fapi.memberships.map(item => item.role)).toEqual(['org:admin', 'org:member']);

    const updated = await post(`${path}?_method=PATCH`, { role: 'org:admin' });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({
      response: { object: 'organization_membership', role: 'org:admin', public_user_data: { user_id: 'user_bob' } },
    });
    expect(
      fapi.client.sessions.find(session => session.id === 'sess_bob')?.user.organization_memberships[0]?.role,
    ).toBe('org:admin');
    expect(fapi.client.sessions[0]?.user.organization_memberships[0]?.role).toBe('org:admin');

    const removed = await post(`${path}?_method=DELETE`);
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({
      response: { object: 'organization_membership', public_user_data: { user_id: 'user_bob' } },
    });
    expect(fapi.client.sessions.find(session => session.id === 'sess_bob')?.user.organization_memberships).toEqual([]);
    expect(fapi.client.sessions[0]?.user.organization_memberships).toHaveLength(1);
  });

  it('serializes absent sign-up verifications as null and OAuth verification without sign-up fields', async () => {
    serveFapi({
      environment: fapiEnvironment({
        user_settings: {
          social: {
            oauth_google: {
              enabled: true,
              required: false,
              authenticatable: true,
              strategy: 'oauth_google',
              name: 'Google',
              logo_url: null,
            },
          },
        },
      }),
    });
    const created = await post('/v1/client/sign_ups', { email_address: 'new@example.com' });
    const { response } = await created.json();
    expect(response.password_enabled).toBe(false);
    expect(response).not.toHaveProperty('has_password');
    expect(response.verifications).toEqual({
      email_address: null,
      phone_number: null,
      web3_wallet: null,
      external_account: null,
    });
    const oauth = await post(`/v1/client/sign_ups/${response.id}?_method=PATCH`, {
      strategy: 'oauth_google',
      redirect_url: 'https://example.com/return',
    });
    expect(oauth.status).toBe(200);
    const external = (await oauth.json()).response.verifications.external_account;
    expect(external).toMatchObject({ object: 'verification', strategy: 'oauth_google', status: 'unverified' });
    expect(external).not.toHaveProperty('next_action');
    expect(external).not.toHaveProperty('supported_strategies');
  });

  it('validates and persists current passwords without changing another user', async () => {
    const passwords = { user_alice: 'old-password' };
    const fapi = serveFapi({ client: client({ passwordEnabled: true }), passwords });
    for (const [body, code] of [
      [{}, 'form_param_missing'],
      [{ current_password: '' }, 'form_param_nil'],
      [{ current_password: 'wrong' }, 'form_password_validation_failed'],
    ] as const) {
      const response = await post('/v1/me/change_password', { ...body, new_password: 'new-password' });
      expect(response.status).toBe(422);
      expect(await response.json()).toMatchObject({ errors: [{ code, meta: { param_name: 'current_password' } }] });
      expect(fapi.passwordUpdates).toEqual([]);
      expect(fapi.passwords.user_alice).toBe('old-password');
    }
    expect(
      (await post('/v1/me/change_password', { current_password: 'old-password', new_password: 'new-password' })).status,
    ).toBe(200);
    expect(fapi.passwords).toEqual({ user_alice: 'new-password' });
    expect(passwords).toEqual({ user_alice: 'old-password' });
    expect(
      (await post('/v1/me/change_password', { current_password: 'old-password', new_password: 'third-password' }))
        .status,
    ).toBe(422);
    expect(fapi.client.sessions.find(session => session.user.id === 'user_bob')?.user.password_enabled).toBe(false);
  });

  it.each([
    [undefined, 200, undefined],
    ['', 422, 'form_param_nil'],
    ['wrong-password', 422, 'form_password_validation_failed'],
    ['old-password', 200, undefined],
  ] as const)('checks a supplied current password with browser reverification: %s', async (password, status, code) => {
    const fapi = serveFapi({
      client: client({ passwordEnabled: true }),
      environment: fapiEnvironment({ auth_config: { reverification: true } }),
      passwords: { user_alice: 'old-password' },
    });
    const before = structuredClone(fapi.client);
    const response = await post('/v1/me/change_password', {
      new_password: 'new-password',
      ...(password === undefined ? {} : { current_password: password }),
    });
    expect(response.status).toBe(status);
    if (code) {
      expect(await response.json()).toMatchObject({ errors: [{ code, meta: { param_name: 'current_password' } }] });
      expect(fapi.client).toEqual(before);
      expect(fapi.passwordUpdates).toEqual([]);
      expect(fapi.passwords.user_alice).toBe('old-password');
    } else {
      expect(fapi.passwords.user_alice).toBe('new-password');
    }
  });

  it.each([
    ['', 'form_param_nil'],
    ['old-password', 'form_param_unknown'],
  ])('rejects current_password during a reset-password task: %s', async (password, code) => {
    const seeded = client({ passwordEnabled: true });
    seeded.sessions[0].tasks = [{ key: 'reset-password' }];
    const fapi = serveFapi({ client: seeded, passwords: { user_alice: 'old-password' } });
    const before = structuredClone(fapi.client);
    const response = await post('/v1/me/change_password', { new_password: 'new-password', current_password: password });
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      errors: [{ code, meta: { param_name: 'current_password' } }],
    });
    expect(fapi.client).toEqual(before);
    expect(fapi.passwordUpdates).toEqual([]);
    expect(fapi.passwords.user_alice).toBe('old-password');
  });

  it.each(['PATCH', 'DELETE'])('denies unauthorized membership %s without mutating membership state', async method => {
    const organization = fapiOrganization({ id: 'org_acme', name: 'Acme' });
    const fapi = serveFapi({
      client: client(),
      memberships: { user_alice: [fapiMembership(organization)], user_bob: [fapiMembership(organization)] },
    });
    const before = structuredClone(fapi.memberships);
    const response = await post(`/v1/organizations/org_acme/memberships/user_bob?_method=${method}`, {
      role: 'org:admin',
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      errors: [{ code: 'missing_organization_permission', meta: { permissions: ['org:sys_memberships:manage'] } }],
    });
    expect(fapi.memberships).toEqual(before);
  });

  it('refreshes canonical membership profiles and preserves non-session members', async () => {
    const organization = fapiOrganization({ id: 'org_acme', name: 'Acme' });
    const outsider = fapiMembership(organization, {
      public_user_data: {
        user_id: 'user_outside',
        first_name: 'Seeded',
        last_name: 'Member',
        identifier: 'outside@example.com',
        image_url: '',
        has_image: false,
      },
    });
    const fapi = serveFapi({
      client: client(),
      memberships: {
        user_alice: [fapiMembership(organization)],
        user_bob: [fapiMembership(organization)],
        user_outside: [outsider],
      },
    });
    expect(
      (await post('/v1/me?_method=PATCH&_clerk_session_id=sess_bob', { first_name: 'Robert', last_name: '' })).status,
    ).toBe(200);
    expect(
      fapi.memberships.find(member => member.public_user_data.user_id === 'user_bob')?.public_user_data.first_name,
    ).toBe('Robert');
    expect(
      fapi.memberships.find(member => member.public_user_data.user_id === 'user_bob')?.public_user_data.last_name,
    ).toBeNull();
    expect(
      fapi.memberships.find(member => member.public_user_data.user_id === 'user_alice')?.public_user_data.first_name,
    ).not.toBe('Robert');
    expect(
      fapi.memberships.find(member => member.public_user_data.user_id === 'user_outside')?.public_user_data,
    ).toEqual(outsider.public_user_data);
  });

  it('preserves a concurrent profile update while another request body is pending', async () => {
    const fapi = serveFapi({ client: client() });
    const reading = deferred<void>();
    const release = deferred<void>();
    const text = Request.prototype.text;
    vi.spyOn(Request.prototype, 'text').mockImplementation(async function (this: Request) {
      const body = await text.call(this);
      if (new URL(this.url).searchParams.has('held_body')) {
        reading.resolve();
        await release.promise;
      }
      return body;
    });
    const first = post('/v1/me?_method=PATCH&held_body=true', { first_name: 'Updated' });
    await reading.promise;
    try {
      expect((await post('/v1/me?_method=PATCH', { last_name: 'Concurrent' })).status).toBe(200);
    } finally {
      release.resolve();
    }
    expect((await first).status).toBe(200);
    expect(fapi.client.sessions[0]?.user).toMatchObject({ first_name: 'Updated', last_name: 'Concurrent' });
    expect(fapi.client.sessions[1]?.user).toMatchObject({ first_name: 'Updated', last_name: 'Concurrent' });
    expect(fapi.client.sessions[2]?.user.first_name).not.toBe('Updated');
  });

  it('scopes identifier mutations to the requested user and refuses another user’s identifier', async () => {
    const fapi = serveFapi({ client: client() });
    const before = structuredClone(fapi.client.sessions[0]?.user);
    const response = await post('/v1/me/email_addresses?_clerk_session_id=sess_bob', {
      email_address: 'bob-new@example.com',
    });
    expect(response.status).toBe(200);
    const { response: email } = await response.json();
    expect(fapi.client.sessions[2]?.user.email_addresses).toContainEqual(expect.objectContaining({ id: email.id }));
    expect(fapi.client.sessions[0]?.user).toEqual(before);
    expect((await post(`/v1/me/email_addresses/${email.id}?_method=DELETE&_clerk_session_id=sess_alice`)).status).toBe(
      404,
    );
    expect((await post(`/v1/me/email_addresses/${email.id}?_method=DELETE&_clerk_session_id=sess_bob`)).status).toBe(
      200,
    );
    expect(fapi.client.sessions[2]?.user.email_addresses.some(item => item.id === email.id)).toBe(false);
    expect(fapi.client.sessions[0]?.user).toEqual(before);
  });
});
